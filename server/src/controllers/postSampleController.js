'use strict';
const { int, now } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError, readBody } = require('../utils/http');
const { sampleInput, toSample } = require('../models/tip');

const getSamples = () => db.prepare('SELECT * FROM post_samples ORDER BY id DESC').all().map(toSample);

const createSample = async ({ req }) => {
  const b = await readBody(req, 3e5);
  const list = Array.isArray(b.items) ? b.items.slice(0, 50) : [b];
  const rows = list.map((x) => sampleInput({ ...b, ...x }));
  const ins = db.prepare('INSERT INTO post_samples (content, platform, source, note, active, created_at) VALUES (?,?,?,?,?,?)');
  for (const d of rows) ins.run(d.content, d.platform, d.source, d.note, d.active, now());
  return { added: rows.length };
};

const updateSample = async ({ req, params }) => {
  const d = sampleInput(await readBody(req, 2e4));
  const r = db.prepare('UPDATE post_samples SET content = ?, platform = ?, source = ?, note = ?, active = ? WHERE id = ?').run(d.content, d.platform, d.source, d.note, d.active, int(params.id));
  if (!r.changes) throw new HttpError(404, 'Không tìm thấy bài mẫu');
  return toSample(db.prepare('SELECT * FROM post_samples WHERE id = ?').get(int(params.id)));
};

const deleteSample = ({ params }) => {
  db.prepare('DELETE FROM post_samples WHERE id = ?').run(int(params.id));
  return { ok: true };
};

module.exports = { getSamples, createSample, updateSample, deleteSample };
