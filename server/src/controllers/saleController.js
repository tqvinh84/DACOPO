'use strict';
const crypto = require('node:crypto');
const { int, now, parseJSON, str, vnToday } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError, RAW, readBody } = require('../utils/http');
const { cacheEntry } = require('../services/cacheService');
const { rateLimit } = require('../middlewares/rateLimit');
const { aiKey, callClaude } = require('../services/aiService');
const { ownPost, postInput, renderSpecs, saleRooms, saleShared, toPost } = require('../models/sale');
const {
  COMPOSE_SCHEMA, POST_PLATFORMS, POST_TONES, aiComposePrompt, contactBlock, noEmoji, roomFacts, stripSpecs,
  templateCompose,
} = require('../services/composeService');

const getBootstrap = ({ req, user }) => {
  const shared = cacheEntry('sale:shared:' + vnToday(), 60e3, saleShared);
  const since = new Date(Date.now() - 864e5).toISOString();
  const groups = db.prepare(`SELECT g.id, g.name, g.url, g.area, g.members, g.note,
    (SELECT MAX(created_at) FROM sale_shares WHERE group_id = g.id AND user_id = ?) my_last,
    (SELECT COUNT(*) FROM sale_shares WHERE group_id = g.id AND created_at >= ?) today
    FROM fb_groups g WHERE g.active = 1 ORDER BY g.sort, g.name`).all(user.id, since);
  const me = db.prepare(`SELECT COUNT(*) total, COALESCE(SUM(created_at >= ?),0) today FROM sale_shares WHERE user_id = ?`).get(since, user.id);
  const own = JSON.stringify({ user, stats: me, groups });
  const etag = '"b' + crypto.createHash('sha1').update(own).update(shared.etag).digest('base64url').slice(0, 20) + '"';
  if (req.headers['if-none-match'] === etag) return { [RAW]: { etag, priv: true } };
  return { [RAW]: { body: Buffer.concat([Buffer.from(own.slice(0, -1) + ','), shared.body.subarray(1)]), etag, priv: true } };
};

const getSpecs = async ({ req }) => {
  const b = await readBody(req, 1e4);
  return { specs: renderSpecs(saleRooms(b.listing_ids), b.emoji !== false) };
};

const getPosts = ({ user }) => db.prepare('SELECT * FROM sale_posts WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100').all(user.id).map(toPost);

const createPost = async ({ req, user }) => {
  const { rows, ...d } = postInput(await readBody(req, 5e4));
  const r = db.prepare('INSERT INTO sale_posts (user_id, listing_ids, intro, body, outro, images, emoji, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(user.id, d.listing_ids, d.intro, d.body, d.outro, d.images, d.emoji, now(), now());
  return toPost(db.prepare('SELECT * FROM sale_posts WHERE id = ?').get(Number(r.lastInsertRowid)));
};

const updatePost = async ({ req, params, user }) => {
  const p = ownPost(params.id, user);
  const { rows, ...d } = postInput(await readBody(req, 5e4));
  db.prepare('UPDATE sale_posts SET listing_ids = ?, intro = ?, body = ?, outro = ?, images = ?, emoji = ?, updated_at = ? WHERE id = ?')
    .run(d.listing_ids, d.intro, d.body, d.outro, d.images, d.emoji, now(), p.id);
  return toPost(db.prepare('SELECT * FROM sale_posts WHERE id = ?').get(p.id));
};

const deletePost = ({ params, user }) => {
  const p = ownPost(params.id, user);
  db.prepare('DELETE FROM sale_posts WHERE id = ?').run(p.id);
  return { ok: true };
};

const sharePost = async ({ req, params, user }) => {
  rateLimit('share:' + user.id, 120, 36e5);
  const p = ownPost(params.id, user);
  const b = await readBody(req, 1e4);
  const g = db.prepare('SELECT id, name FROM fb_groups WHERE id = ? AND active = 1').get(int(b.group_id));
  if (!g) throw new HttpError(400, 'Hội nhóm không tồn tại');
  const url = str(b.post_url, 300);
  if (url && !/^https:\/\/([a-z]+\.)?(facebook\.com|fb\.com)\//i.test(url)) throw new HttpError(400, 'Link bài đăng phải là link Facebook');
  const codes = saleRooms(parseJSON(p.listing_ids, [])).map((r) => r.code).join(', ');
  db.prepare('INSERT INTO sale_shares (post_id, user_id, group_id, group_name, listing_codes, post_url, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(p.id, user.id, g.id, g.name, codes, url, now());
  return toPost(p);
};

const updateShare = async ({ req, params, user }) => {
  const b = await readBody(req, 1e4);
  const url = str(b.post_url, 300);
  if (url && !/^https:\/\/([a-z]+\.)?(facebook\.com|fb\.com)\//i.test(url)) throw new HttpError(400, 'Link bài đăng phải là link Facebook');
  const r = db.prepare('UPDATE sale_shares SET post_url = ? WHERE id = ? AND user_id = ?').run(url, int(params.id), user.id);
  if (!r.changes) throw new HttpError(404, 'Không tìm thấy');
  return { ok: true };
};

const composePost = async ({ req, user }) => {
  const b = await readBody(req, 3e4);
  const rows = saleRooms(b.listing_ids);
  if (!rows.length) throw new HttpError(400, 'Hãy chọn ít nhất 1 phòng còn trống');
  const tone = POST_TONES[b.tone] ? b.tone : 'friendly';
  const platform = POST_PLATFORMS[b.platform] ? b.platform : 'facebook';
  const emoji = b.emoji !== false;
  const wantAi = b.mode === 'ai';
  let out, mode = 'template', note = '';
  if (wantAi) {
    if (!aiKey()) throw new HttpError(400, 'Quản trị viên chưa cài khoá AI (Cài đặt → Trợ lý AI). Bạn vẫn dùng được “Soạn nhanh theo mẫu”.');
    rateLimit('compose:' + user.id, 60, 36e5);
    const F = roomFacts(rows);
    const plat = b.platform === 'facebook' ? ['Facebook'] : b.platform === 'zalo' ? ['Zalo'] : b.platform === 'tiktok' ? ['TikTok'] : ['Chợ Tốt', 'Khác'];
    const samples = db.prepare(`SELECT content, platform FROM post_samples WHERE active = 1 ORDER BY (platform IN (${plat.map(() => '?').join(',')})) DESC, id DESC LIMIT 8`).all(...plat);
    const prev = b.previous && typeof b.previous === 'object' ? ['intro', 'body', 'outro'].map((k) => str(b.previous[k], 1500)).filter(Boolean).join('\n') : '';
    const text = [
      `Nơi đăng: ${POST_PLATFORMS[platform]}.`, `Giọng văn: ${POST_TONES[tone]}.`, `Biểu tượng cảm xúc: ${emoji ? 'có, vừa phải' : 'KHÔNG dùng'}.`,
      `Số phòng trong bài: ${rows.length}.`, `Dữ liệu phòng (đã lược bỏ con số):\n${JSON.stringify(F.rooms, null, 1)}`,
      str(b.instruction, 500) ? `Yêu cầu thêm của sale: ${str(b.instruction, 500)}` : '',
      prev ? `Bản trước (hãy viết khác hẳn):\n${prev}` : '',
      samples.length ? `Bài mẫu:\n${samples.map((x, i) => `<bai_mau so="${i + 1}" noi_dang="${x.platform}">\n${str(x.content, 1500)}\n</bai_mau>`).join('\n')}` : '',
    ].filter(Boolean).join('\n\n');
    const r = await callClaude(aiComposePrompt(), text, [], {
      schema: COMPOSE_SCHEMA, effort: 'low', maxTokens: 4000, check: (o) => typeof o.intro === 'string' && typeof o.body === 'string' && typeof o.outro === 'string',
      refusal: 'AI từ chối soạn bài này. Hãy thử lại hoặc dùng “Soạn nhanh theo mẫu”.', tooLong: 'Bài quá dài, hãy bớt số phòng trong bài rồi thử lại.',
    });
    out = { intro: r.intro, body: r.body, outro: r.outro }; note = str(r.note, 300); mode = 'ai';
  } else out = templateCompose(rows, tone, platform, b.previous && typeof b.previous === 'object' ? b.previous : {});
  let removed = 0;
  for (const k of ['intro', 'body', 'outro']) {
    let t = String(out[k] || '');
    if (!emoji) t = noEmoji(t);
    const c = stripSpecs(t); removed += c.removed; out[k] = c.text.slice(0, 3000);
  }
  out.outro = [out.outro, emoji ? contactBlock(user, platform) : noEmoji(contactBlock(user, platform))].filter(Boolean).join('\n');
  return { ...out, note, mode, removed, samples: wantAi ? db.prepare('SELECT COUNT(*) n FROM post_samples WHERE active = 1').get().n : 0 };
};

module.exports = { getBootstrap, getSpecs, getPosts, createPost, updatePost, deletePost, sharePost, updateShare, composePost };
