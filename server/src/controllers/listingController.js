'use strict';
const { int, now, parseJSON, str } = require('../utils/text');
const { db, tx } = require('../config/database');
const { HttpError, readBody } = require('../utils/http');
const { getSettings } = require('../models/settings');
const {
  STALE_DAYS, STATUSES, assertCodeFree, finalizeListing, insertListing, listingInput, rowToInput, searchListings,
  toAdmin,
} = require('../models/listing');
const { copyImages, projectInfo } = require('../models/project');
const { noteRent } = require('../models/review');
const { imagesOf, removeFiles } = require('../services/storageService');

const getListings = ({ query }) => {
  if (query.all === '1') {
    const rows = db.prepare(`SELECT l.*, c.name category_name FROM listings l LEFT JOIN categories c ON c.id = l.category_id
      ORDER BY l.updated_at DESC LIMIT 5000`).all();
    return { total: rows.length, items: rows.map(toAdmin), stale_days: STALE_DAYS, projects: projectInfo(true) };
  }
  return searchListings({ ...query, sort: query.sort || 'latest' }, { admin: true });
};

const getListingById = ({ params }) => {
  const r = db.prepare('SELECT * FROM listings WHERE id = ?').get(int(params.id));
  if (!r) throw new HttpError(404, 'Không tìm thấy tin');
  return toAdmin({ ...r, category_name: db.prepare('SELECT name FROM categories WHERE id = ?').get(r.category_id)?.name });
};

const createListing = async ({ req }) => {
  const d = listingInput(await readBody(req, 2e5));
  if (d.title.length < 5) throw new HttpError(400, 'Tiêu đề cần ít nhất 5 ký tự');
  assertCodeFree(d.code);
  return { ok: true, id: insertListing(d) };
};

const updateListing = async ({ req, params }) => {
  const id = int(params.id);
  const old = db.prepare('SELECT images, status FROM listings WHERE id = ?').get(id);
  if (!old) throw new HttpError(404, 'Không tìm thấy tin');
  const d = listingInput(await readBody(req, 2e5));
  if (d.title.length < 5) throw new HttpError(400, 'Tiêu đề cần ít nhất 5 ký tự');
  assertCodeFree(d.code, id);
  noteRent(id, old.status, d.status);
  db.prepare(`UPDATE listings SET ${Object.keys(d).map((k) => k + ' = ?').join(', ')}, updated_at = ?, checked_at = ? WHERE id = ?`).run(...Object.values(d), now(), now(), id);
  finalizeListing(id);
  const keep = new Set(imagesOf(d.images));
  removeFiles(imagesOf(old.images).filter((f) => !keep.has(f)));
  return { ok: true, id };
};

const patchListing = async ({ req, params }) => {
  const b = await readBody(req, 1e4); const id = int(params.id);
  const cur = db.prepare('SELECT status FROM listings WHERE id = ?').get(id);
  if (!cur) throw new HttpError(404, 'Không tìm thấy tin');
  if (b.status && STATUSES.includes(b.status)) noteRent(id, cur.status, b.status);
  if (b.status && STATUSES.includes(b.status)) db.prepare('UPDATE listings SET status = ?, updated_at = ?, checked_at = ? WHERE id = ?').run(b.status, now(), now(), id);
  if (b.available_from !== undefined) db.prepare('UPDATE listings SET available_from = ? WHERE id = ?').run(str(b.available_from, 20), id);
  if (b.confirm) db.prepare('UPDATE listings SET checked_at = ? WHERE id = ?').run(now(), id);
  if (b.featured !== undefined) db.prepare('UPDATE listings SET featured = ? WHERE id = ?').run(b.featured ? 1 : 0, id);
  return { ok: true };
};

const duplicateListing = ({ params }) => {
  const r = db.prepare('SELECT * FROM listings WHERE id = ?').get(int(params.id));
  if (!r) throw new HttpError(404, 'Không tìm thấy tin');
  const imgs = copyImages(parseJSON(r.images, []));
  const d = listingInput({ ...rowToInput(r), images: imgs, featured: 0, status: 'hidden', title: r.title + ' (bản sao)', code: '' });
  return { ok: true, id: insertListing(d) };
};

const deleteListing = ({ params }) => {
  const id = int(params.id);
  const r = db.prepare('SELECT images FROM listings WHERE id = ?').get(id);
  if (!r) throw new HttpError(404, 'Không tìm thấy tin');
  db.prepare('DELETE FROM listings WHERE id = ?').run(id);
  removeFiles(imagesOf(r.images));
  return { ok: true };
};

const importListings = async ({ req }) => {
  const b = await readBody(req, 5e6);
  const rooms = (Array.isArray(b.rooms) ? b.rooms : []).slice(0, 2000);
  if (!rooms.length) throw new HttpError(400, 'Không có phòng nào để nhập');
  const cats = db.prepare('SELECT id, name FROM categories ORDER BY sort, id').all();
  const catName = (id) => cats.find((c) => c.id === id)?.name || 'Phòng';
  let created = 0, updated = 0;
  tx(() => {
    for (const raw of rooms) {
      const given = Object.fromEntries(Object.entries(raw || {}).filter(([, v]) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
      const code = str(given.code, 20).toUpperCase().replace(/\s+/g, '');
      const old = code && db.prepare('SELECT * FROM listings WHERE code = ?').get(code);
      if (old) {
        const d = listingInput({ ...rowToInput(old), ...given, code, images: parseJSON(old.images, []) });
        noteRent(old.id, old.status, d.status);
        db.prepare(`UPDATE listings SET ${Object.keys(d).map((k) => k + ' = ?').join(', ')}, updated_at = ?, checked_at = ? WHERE id = ?`).run(...Object.values(d), now(), now(), old.id);
        finalizeListing(old.id); updated++;
      } else {
        const category_id = int(given.category_id) || cats[0]?.id || null;
        const title = str(given.title, 200) || [catName(category_id), given.area ? given.area + 'm²' : '', given.district ? '– ' + given.district : ''].filter(Boolean).join(' ');
        insertListing(listingInput({ city: getSettings().default_city, ...given, code, category_id, title, images: [] })); created++;
      }
    }
  });
  return { ok: true, created, updated };
};

module.exports = {
  getListings, getListingById, createListing, updateListing, patchListing, duplicateListing, deleteListing,
  importListings,
};
