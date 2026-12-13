'use strict';
const { fold, int, now, parseJSON, slugify, str } = require('../utils/text');
const { db, tx } = require('../config/database');
const { HttpError, readBody } = require('../utils/http');
const { getSettings } = require('../models/settings');
const { STATUSES, finalizeListing, insertListing, listingInput, rowToInput } = require('../models/listing');
const { noteRent } = require('../models/review');
const { removeFiles } = require('../services/storageService');
const { rateLimit } = require('../middlewares/rateLimit');
const { AI_MODEL, ROOM_FIELDS, aiKey, aiSystemPrompt, callClaude } = require('../services/aiService');

const getStatus = () => ({ ai: !!aiKey(), model: AI_MODEL });

const parseRooms = async ({ req, user }) => {
  const b = await readBody(req, 24e6);
  rateLimit('ai:' + user.id, 40, 36e5);
  const pdfs = (Array.isArray(b.pdfs) ? b.pdfs : []).slice(0, 10).filter((d) => typeof d.data === 'string' && /^[A-Za-z0-9+/=]+$/.test(d.data.slice(0, 200)));
  const docs = pdfs.flatMap((d) => [{ type: 'text', text: `=== TỆP PDF: ${str(d.path, 300)} ===` }, { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: d.data } }]);
  const files = (Array.isArray(b.files) ? b.files : []).slice(0, 200);
  const images = (Array.isArray(b.images) ? b.images : []).map((x) => str(x, 300)).filter(Boolean).slice(0, 1500);
  let budget = 400000;
  const parts = [];
  for (const f of files) {
    const t = str(f.text, 120000);
    if (!t || budget <= 0) continue;
    const take = t.slice(0, budget); budget -= take.length;
    parts.push(`=== TỆP: ${str(f.path, 300)} ===\n${take}${take.length < t.length ? '\n[…đã cắt bớt…]' : ''}`);
  }
  if (!parts.length && !docs.length && !b.draft) throw new HttpError(400, 'Thư mục chưa có tệp thông tin nào đọc được (Excel, CSV, Word, PDF, TXT…).');
  let user_text = (parts.length ? 'NỘI DUNG CÁC TỆP TRONG THƯ MỤC:\n\n' + parts.join('\n\n') : '') +
    `\n\nDANH SÁCH ẢNH (${images.length}):\n${images.join('\n') || '(không có ảnh)'}`;
  if (b.draft) user_text += '\n\nBẢN NHÁP HIỆN TẠI (JSON):\n' + JSON.stringify(b.draft).slice(0, 300000);
  if (b.instruction) user_text += '\n\nYÊU CẦU CHỈNH SỬA CỦA QUẢN TRỊ VIÊN:\n' + str(b.instruction, 4000);
  const out = await callClaude(aiSystemPrompt(), user_text.trim(), docs);
  const imgSet = new Set(images);
  out.rooms = out.rooms.slice(0, 300).map((r) => ({ ...r, images: (r.images || []).filter((x) => imgSet.has(x)) }));
  return out;
};

const commitRooms = async ({ req }) => {
  const b = await readBody(req, 5e6);
  const rooms = (Array.isArray(b.rooms) ? b.rooms : []).slice(0, 500);
  if (!rooms.length) throw new HttpError(400, 'Không có phòng nào để lưu');
  const mode = b.on_duplicate === 'update' ? 'update' : 'skip';
  const forced = STATUSES.includes(b.status) ? b.status : '';
  const cats = db.prepare('SELECT id, name, slug FROM categories ORDER BY sort, id').all();
  const ams = db.prepare('SELECT id, name FROM amenities').all();
  const findCat = (v) => {
    if (int(v) && cats.some((c) => c.id === int(v))) return int(v);
    const f = fold(v); if (!f) return null;
    return (cats.find((c) => fold(c.name) === f || c.slug === slugify(v)) || cats.find((c) => f.includes(fold(c.name)) || fold(c.name).includes(f)))?.id || null;
  };
  const findAm = (v) => { if (int(v) && ams.some((a) => a.id === int(v))) return int(v); const f = fold(v); return ams.find((a) => fold(a.name) === f)?.id || null; };
  const result = { created: 0, updated: 0, skipped: 0, items: [] };
  const city = getSettings().default_city;
  tx(() => {
    for (const raw of rooms) {
      const r = { ...(raw || {}) };
      const category_id = findCat(r.category_id || r.category) || cats[0]?.id || null;
      const amenities = [...new Set((Array.isArray(r.amenities) ? r.amenities : []).map(findAm).filter(Boolean))];
      const images = (Array.isArray(r.images) ? r.images : []).filter((i) => i && i.f);
      const code = str(r.code, 20).toUpperCase().replace(/\s+/g, '');
      const status = forced || (STATUSES.includes(r.status) ? r.status : 'available');
      const old = code && db.prepare('SELECT * FROM listings WHERE code = ?').get(code);
      if (old && mode === 'skip') { result.skipped++; result.items.push({ code, id: old.id, action: 'skipped' }); removeFiles(images.flatMap((i) => [i.f, i.t])); continue; }
      const given = Object.fromEntries(Object.entries(r).filter(([k, v]) => k in ROOM_FIELDS && v !== '' && v !== 0 && v != null));
      if (old) {
        const d = listingInput({ ...rowToInput(old), ...given, code, category_id: given.category ? category_id : old.category_id,
          amenities: amenities.length ? amenities : parseJSON(old.amenities, []), images: [...parseJSON(old.images, []), ...images], status: forced || old.status });
        noteRent(old.id, old.status, d.status);
        db.prepare(`UPDATE listings SET ${Object.keys(d).map((k) => k + ' = ?').join(', ')}, updated_at = ?, checked_at = ? WHERE id = ?`).run(...Object.values(d), now(), now(), old.id);
        finalizeListing(old.id); result.updated++; result.items.push({ code, id: old.id, action: 'updated' });
      } else {
        const catName = cats.find((c) => c.id === category_id)?.name || 'Phòng';
        const title = str(r.title, 200).length >= 5 ? str(r.title, 200)
          : [catName, r.area ? r.area + 'm²' : '', r.district ? '– ' + r.district : ''].filter(Boolean).join(' ');
        const d = listingInput({ city, bedrooms: 1, bathrooms: 1, ...given, code, title, category_id, amenities, images, status });
        if (d.max_people === 0 && !r.max_people) d.max_people = 2;
        const id = insertListing(d);
        const c = db.prepare('SELECT code FROM listings WHERE id = ?').get(id).code;
        result.created++; result.items.push({ code: c, id, action: 'created' });
      }
    }
  });
  return { ok: true, ...result };
};

module.exports = { getStatus, parseRooms, commitRooms };
