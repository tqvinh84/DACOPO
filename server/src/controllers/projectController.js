'use strict';
const { int, now, num, parseJSON, str } = require('../utils/text');
const { db, tx } = require('../config/database');
const { HttpError, readBody } = require('../utils/http');
const { getSettings } = require('../models/settings');
const { STATUSES, finalizeListing, insertListing, listingInput } = require('../models/listing');
const { SHARED_APPLY, TIERS, copyImages, projectInfo, projectInfoIn, projectInfoOut } = require('../models/project');

const renameProject = async ({ req }) => {
  const b = await readBody(req, 1e4);
  const to = str(b.to, 120), from = str(b.from, 120);
  const r = db.prepare('UPDATE listings SET project = ? WHERE project = ?').run(to, from);
  if (from && from !== to) {
    if (!to || db.prepare('SELECT 1 FROM projects WHERE name = ?').get(to)) db.prepare('DELETE FROM projects WHERE name = ?').run(from);
    else db.prepare('UPDATE projects SET name = ? WHERE name = ?').run(to, from);
  }
  return { ok: true, changed: Number(r.changes) };
};

const getProjects = () => ({ tiers: TIERS, items: projectInfo(true) });

const saveProject = async ({ req }) => {
  const b = await readBody(req, 3e5);
  const name = str(b.name, 120), original = str(b.original, 120);
  if (name.length < 2) throw new HttpError(400, 'Tên dự án / toà nhà cần ít nhất 2 ký tự');
  const exists = (n) => db.prepare('SELECT 1 FROM projects WHERE name = ? UNION SELECT 1 FROM listings WHERE project = ?').get(n, n);
  if (original && !exists(original)) throw new HttpError(404, 'Không tìm thấy dự án');
  if ((!original || original !== name) && exists(name)) throw new HttpError(409, `Dự án “${name}” đã có – mở dự án đó để sửa, hoặc đặt tên khác`, 'exists');
  const info = projectInfoIn(b.info || {});
  let changed = 0, applied = 0;
  tx(() => {
    if (original && original !== name) {
      changed = Number(db.prepare('UPDATE listings SET project = ? WHERE project = ?').run(name, original).changes);
      db.prepare('UPDATE projects SET name = ? WHERE name = ?').run(name, original);
    }
    db.prepare(`INSERT INTO projects (name, info, created_at, updated_at) VALUES (?,?,?,?)
      ON CONFLICT(name) DO UPDATE SET info = excluded.info, updated_at = excluded.updated_at`).run(name, JSON.stringify(info), now(), now());
    if (b.apply && original) {
      const set = SHARED_APPLY.filter((k) => info[k]);
      const geo = info.lat != null && info.address;
      if (set.length || geo) {
        const ids = db.prepare('SELECT id FROM listings WHERE project = ?').all(name).map((r) => r.id);
        const cols = [...set, ...(geo ? ['lat', 'lng'] : [])];
        const st = db.prepare(`UPDATE listings SET ${cols.map((k) => k + ' = ?').join(', ')}, updated_at = ? WHERE id = ?`);
        for (const id of ids) { st.run(...cols.map((k) => info[k]), now(), id); finalizeListing(id); }
        applied = ids.length;
      }
    }
  });
  return { ok: true, name, changed, applied, project: projectInfo(true).find((p) => p.name === name) };
};

const copyProjectImages = async ({ req }) => {
  const b = await readBody(req, 1e4);
  const pr = db.prepare('SELECT info FROM projects WHERE name = ?').get(str(b.name, 120));
  return { images: copyImages(parseJSON(pr?.info, {}).images || []).map((i) => ({ ...i, thumb: '/uploads/' + i.t })) };
};

const deleteProject = async ({ req }) => {
  const b = await readBody(req, 1e4);
  const name = str(b.name, 120);
  const n = db.prepare('SELECT COUNT(*) n FROM listings WHERE project = ?').get(name).n;
  if (n && b.rooms !== 'detach') throw new HttpError(400, `Dự án còn ${n} phòng – chuyển phòng sang dự án khác hoặc chọn “bỏ gán dự án” trước khi xoá`, 'has_rooms');
  tx(() => {
    if (n) db.prepare("UPDATE listings SET project = '', updated_at = ? WHERE project = ?").run(now(), name);
    db.prepare('DELETE FROM projects WHERE name = ?').run(name);
  });
  return { ok: true, detached: n };
};

const addProjectRooms = async ({ req }) => {
  const b = await readBody(req, 5e5);
  const name = str(b.project, 120);
  const pr = db.prepare('SELECT info FROM projects WHERE name = ?').get(name);
  if (!name || (!pr && !db.prepare('SELECT 1 FROM listings WHERE project = ?').get(name))) throw new HttpError(404, 'Không tìm thấy dự án');
  const info = projectInfoOut(pr?.info);
  const rows = (Array.isArray(b.rooms) ? b.rooms : []).slice(0, 300).filter((r) => r && (r.code || r.price || r.area || r.floor || r.title));
  if (!rows.length) throw new HttpError(400, 'Chưa có dòng phòng nào');
  const cats = db.prepare('SELECT id, name FROM categories ORDER BY sort, id').all();
  const errs = [], seen = new Set();
  const list = rows.map((r, i) => {
    const code = str(r.code, 20).toUpperCase().replace(/\s+/g, '');
    const price = Math.max(0, int(r.price) || info.price || 0), area = Math.max(0, num(r.area) || info.area || 0);
    if (code) {
      if (seen.has(code)) errs.push(`Dòng ${i + 1}: mã ${code} bị lặp`);
      else if (db.prepare('SELECT 1 FROM listings WHERE code = ?').get(code)) errs.push(`Dòng ${i + 1}: mã ${code} đã có trong kho`);
      seen.add(code);
    }
    if (!price) errs.push(`Dòng ${i + 1}${code ? ' (' + code + ')' : ''}: thiếu giá thuê`);
    if (!area) errs.push(`Dòng ${i + 1}${code ? ' (' + code + ')' : ''}: thiếu diện tích`);
    return { ...r, code, price, area };
  });
  if (!info.district && !b.district) errs.push('Dự án chưa có Quận / Huyện – mở “Sửa thông tin dự án” để bổ sung địa chỉ');
  if (errs.length) throw new HttpError(400, errs.slice(0, 8).join(' · ') + (errs.length > 8 ? ` · và ${errs.length - 8} lỗi khác` : ''), 'rows');
  const withImgs = b.images !== false && Array.isArray(info.images) && info.images.length;
  const ids = [];
  tx(() => {
    for (const r of list) {
      const category_id = int(r.category_id) || info.category_id || cats[0]?.id || null;
      const cat = cats.find((c) => c.id === category_id)?.name || 'Phòng';
      const title = str(r.title, 200) || `${cat} ${r.area}m²${r.floor ? ' tầng ' + str(r.floor, 10).replace(/^tầng\s*/i, '') : ''} – ${name}`;
      ids.push(insertListing(listingInput({
        city: getSettings().default_city, ...info, images: withImgs ? copyImages(info.images) : [], project: name, category_id, title,
        code: r.code, floor: r.floor ? (/^\d+$/.test(String(r.floor).trim()) ? 'Tầng ' + String(r.floor).trim() : r.floor) : '', price: r.price, area: r.area,
        deposit: int(r.deposit) || info.deposit || r.price, max_people: int(r.max_people) || info.max_people || 2, bedrooms: int(r.bedrooms) || info.bedrooms || 1,
        bathrooms: int(r.bathrooms) || info.bathrooms || 1, status: STATUSES.includes(r.status) ? r.status : 'available', available_from: str(r.available_from, 20),
        note: [info.note, str(r.note, 500)].filter(Boolean).join('\n'),
      })));
    }
  });
  const made = db.prepare(`SELECT id, code FROM listings WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids);
  return { ok: true, created: ids.length, rooms: made };
};

const setProjectTier = async ({ req }) => {
  const b = await readBody(req, 1e4);
  const name = str(b.name, 120);
  if (!name || !db.prepare('SELECT 1 FROM listings WHERE project = ? UNION SELECT 1 FROM projects WHERE name = ?').get(name, name)) throw new HttpError(404, 'Không tìm thấy dự án');
  const tier = TIERS[b.tier] ? b.tier : 'maintain';
  const date = (v) => { const d = str(v, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)) ? d : ''; };
  const from = tier === 'exclusive' ? date(b.exclusive_from) : '', until = tier === 'exclusive' ? date(b.exclusive_until) : '';
  if (tier === 'exclusive' && !until) throw new HttpError(400, 'Dự án độc quyền cần có ngày hết hạn độc quyền');
  if (from && until && from > until) throw new HttpError(400, 'Ngày bắt đầu phải trước ngày hết hạn độc quyền');
  db.prepare(`INSERT INTO projects (name, tier, exclusive_from, exclusive_until, note, updated_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT(name) DO UPDATE SET tier = excluded.tier, exclusive_from = excluded.exclusive_from, exclusive_until = excluded.exclusive_until,
    note = excluded.note, updated_at = excluded.updated_at`).run(name, tier, from, until, str(b.note, 500), now());
  return { ok: true, project: projectInfo(true).find((p) => p.name === name) };
};

module.exports = { renameProject, getProjects, saveProject, copyProjectImages, deleteProject, addProjectRooms, setProjectTier };
