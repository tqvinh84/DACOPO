'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { UPLOAD_DIR } = require('../config');
const { int, now, parseJSON } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError, readBody } = require('../utils/http');
const { cachedJSON } = require('../services/cacheService');
const { imagesOf } = require('../services/storageService');
const { TIP_PLATFORMS, tipInput, toTip } = require('../models/tip');

const getTips = () => ({ platforms: TIP_PLATFORMS, items: db.prepare('SELECT * FROM tips ORDER BY pinned DESC, sort, id DESC').all().map(toTip) });

const createTip = async ({ req }) => {
  const d = tipInput(await readBody(req, 5e4));
  const r = db.prepare('INSERT INTO tips (title, platform, content, images, pinned, published, sort, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(d.title, d.platform, d.content, d.images, d.pinned, d.published, d.sort, now(), now());
  return toTip(db.prepare('SELECT * FROM tips WHERE id = ?').get(Number(r.lastInsertRowid)));
};

const updateTip = async ({ req, params }) => {
  const d = tipInput(await readBody(req, 5e4));
  const r = db.prepare('UPDATE tips SET title = ?, platform = ?, content = ?, images = ?, pinned = ?, published = ?, sort = ?, updated_at = ? WHERE id = ?')
    .run(d.title, d.platform, d.content, d.images, d.pinned, d.published, d.sort, now(), int(params.id));
  if (!r.changes) throw new HttpError(404, 'Không tìm thấy tip');
  return toTip(db.prepare('SELECT * FROM tips WHERE id = ?').get(int(params.id)));
};

const deleteTip = ({ params }) => {
  const t = db.prepare('SELECT images FROM tips WHERE id = ?').get(int(params.id));
  if (!t) throw new HttpError(404, 'Không tìm thấy tip');
  db.prepare('DELETE FROM tips WHERE id = ?').run(int(params.id));
  const used = new Set(db.prepare('SELECT images FROM listings').all().flatMap((r) => imagesOf(r.images)));
  for (const i of parseJSON(t.images, [])) for (const f of new Set([i.f, i.t])) if (f && !used.has(f)) fs.rmSync(path.join(UPLOAD_DIR, path.basename(f)), { force: true });
  return { ok: true };
};

const getPublishedTips = () => cachedJSON('sale:tips', 60e3, () => db.prepare('SELECT * FROM tips WHERE published = 1 ORDER BY pinned DESC, sort, updated_at DESC').all().map(toTip), true);

module.exports = { getTips, createTip, updateTip, deleteTip, getPublishedTips };
