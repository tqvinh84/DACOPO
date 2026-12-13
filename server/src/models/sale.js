'use strict';
const path = require('node:path');
const { int, parseJSON, shortMoney, str } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError } = require('../utils/http');
const { getSettings } = require('./settings');
const { exactGeo, toListing, videoLines } = require('./listing');
const { TIERS, tierMap } = require('./project');
const { aiKey } = require('../services/aiService');

const SALE_STATUSES = "('available','soon')";
function toSale(r, tiers) {
  const { contact_name, contact_phone, ...l } = toListing(r, true);
  const t = tiers?.get(r.project || '');
  return { ...l, ...exactGeo(r), address: r.address, commission: r.commission || '', album_url: r.album_url || '', checked_at: r.checked_at || r.updated_at,
    owner_name: r.owner_name || '', owner_phone: r.owner_phone || '', note: r.note || '',
    tier: t ? t.tier : (r.project ? 'maintain' : ''), tier_rank: t ? t.rank : 4 };
}
function saleRooms(ids) {
  ids = [...new Set((Array.isArray(ids) ? ids : []).map((x) => int(x, -1)).filter((x) => x > 0))].slice(0, 20);
  if (!ids.length) return [];
  const rows = db.prepare(`SELECT l.*, c.name category_name FROM listings l LEFT JOIN categories c ON c.id = l.category_id
    WHERE l.status IN ${SALE_STATUSES} AND l.id IN (${ids.map(() => '?').join(',')})`).all(...ids);
  return ids.map((id) => rows.find((r) => r.id === id)).filter(Boolean);
}
function renderSpecs(rows, emoji = true) {
  const E = (e) => (emoji ? e + ' ' : '');
  const amen = new Map(db.prepare('SELECT id, name FROM amenities').all().map((a) => [a.id, a.name]));
  const many = rows.length > 1;
  return rows.map((r, i) => {
    const L = [];
    L.push(`${many ? (i + 1) + ') ' : E('🏠')}${r.title} [${r.code}]`);
    const street = String(r.address || '').replace(/^\s*(số\s*)?\d[\w/\-.]*\s+/i, '').trim();
    L.push(E('📍') + [street, r.ward, r.district].filter(Boolean).join(', '));
    L.push(`${E('💰')}Giá ${shortMoney(r.price)}/tháng · ${r.area}m²${r.max_people ? ' · tối đa ' + r.max_people + ' người' : ''}${r.bedrooms > 1 ? ' · ' + r.bedrooms + 'PN' : ''}`);
    if (r.deposit) L.push(E('🔐') + 'Cọc ' + shortMoney(r.deposit));
    const costs = [r.electricity_price && 'Điện ' + r.electricity_price, r.water_price && 'Nước ' + r.water_price, r.internet_fee && 'Wifi ' + r.internet_fee,
      r.service_fee && 'Dịch vụ ' + r.service_fee, r.parking_fee && 'Xe ' + r.parking_fee].filter(Boolean);
    if (costs.length) L.push(E('⚡') + costs.join(' · '));
    const am = parseJSON(r.amenities, []).map((id) => amen.get(id)).filter(Boolean);
    if (am.length) L.push(E('✅') + am.join(', '));
    if (r.highlights) L.push(E('⭐') + r.highlights);
    if (r.status === 'soon' && r.available_from) L.push(E('🗓') + 'Trống từ ' + r.available_from.split('-').reverse().join('/'));
    const vids = videoLines(r.video_url).slice(0, 2);
    if (vids.length) L.push(E('🎬') + 'Video: ' + vids.join(' '));
    return L.join('\n');
  }).join('\n\n');
}
const SPEC_RE = /\d[\d.,]*\s*(tr(?![\p{L}])|tr\d|triệu|trieu|củ|k(?![\p{L}])|đ(?![\p{L}])|đồng|vnđ|vnd|m2|m²|mét|người|ng(?![\p{L}])|pn(?![\p{L}])|phòng ngủ)/iu;
function saleText(v, label) {
  const t = str(v, 3000);
  if (SPEC_RE.test(t)) throw new HttpError(400, `Phần ${label} không được ghi giá, diện tích, số người… Các thông số đã nằm trong khung do Admin quản lý.`);
  return t;
}
function postInput(b) {
  const rows = saleRooms(b.listing_ids);
  if (!rows.length) throw new HttpError(400, 'Hãy chọn ít nhất 1 phòng còn trống');
  const allowed = new Set(rows.flatMap((r) => parseJSON(r.images, []).map((i) => i.f)));
  const images = [...new Set((Array.isArray(b.images) ? b.images : []).map((f) => path.basename(str(f, 120))))].filter((f) => allowed.has(f)).slice(0, 30);
  return { rows, listing_ids: JSON.stringify(rows.map((r) => r.id)), intro: saleText(b.intro, 'mở bài'), body: saleText(b.body, 'thân bài'), outro: saleText(b.outro, 'kết bài'), images: JSON.stringify(images), emoji: b.emoji === false ? 0 : 1 };
}
function toPost(p) {
  const rows = saleRooms(parseJSON(p.listing_ids, []));
  const specs = renderSpecs(rows, !!p.emoji);
  const shares = db.prepare('SELECT id, group_id, group_name, post_url, created_at FROM sale_shares WHERE post_id = ? ORDER BY id DESC').all(p.id);
  return {
    id: p.id, listing_ids: rows.map((r) => r.id), codes: rows.map((r) => r.code), intro: p.intro, body: p.body || '', outro: p.outro, emoji: !!p.emoji,
    images: parseJSON(p.images, []).filter((f) => rows.some((r) => parseJSON(r.images, []).some((i) => i.f === f))),
    specs, content: [p.intro, p.body, specs, p.outro].map((x) => String(x || '').trim()).filter(Boolean).join('\n\n'),
    removed: parseJSON(p.listing_ids, []).length - rows.length, shares, created_at: p.created_at, updated_at: p.updated_at,
  };
}
const ownPost = (id, user) => {
  const p = db.prepare('SELECT * FROM sale_posts WHERE id = ?').get(int(id));
  if (!p || (p.user_id !== user.id && user.role !== 'admin')) throw new HttpError(404, 'Không tìm thấy bài viết');
  return p;
};

function saleShared() {
  const s = getSettings();
  const tiers = tierMap();
  const rooms = db.prepare(`SELECT l.*, c.name category_name FROM listings l LEFT JOIN categories c ON c.id = l.category_id
    WHERE l.status IN ${SALE_STATUSES} ORDER BY l.featured DESC, l.updated_at DESC LIMIT 3000`).all().map((r) => toSale(r, tiers))
    .sort((a, b) => a.tier_rank - b.tier_rank);
  const projects = [...tiers.values()].filter((p) => p.available + p.soon > 0 || p.tier !== 'maintain')
    .map(({ name, tier, rank, label, days_left, exclusive_until, note, available, soon }) => ({ name, tier, rank, label, days_left, exclusive_until, note, available, soon }));
  return {
    rooms, projects, tiers: TIERS,
    categories: db.prepare('SELECT id, name, slug FROM categories ORDER BY sort, id').all(),
    amenities: db.prepare('SELECT id, name, icon FROM amenities ORDER BY sort, id').all(),
    settings: { site_name: s.site_name, hotline: s.hotline, post_hashtags: s.post_hashtags, post_signature: s.post_signature },
    ai: !!aiKey(), samples: db.prepare('SELECT COUNT(*) n FROM post_samples WHERE active = 1').get().n,
    tips: { total: db.prepare('SELECT COUNT(*) n FROM tips WHERE published = 1').get().n,
      fresh: db.prepare('SELECT COUNT(*) n FROM tips WHERE published = 1 AND updated_at >= ?').get(new Date(Date.now() - 7 * 864e5).toISOString()).n,
      latest: db.prepare('SELECT MAX(updated_at) m FROM tips WHERE published = 1').get().m || '',
      pinned: db.prepare('SELECT id, title, platform FROM tips WHERE published = 1 AND pinned = 1 ORDER BY sort, id LIMIT 6').all() },
  };
}

module.exports = { saleRooms, renderSpecs, SPEC_RE, postInput, toPost, ownPost, saleShared };
