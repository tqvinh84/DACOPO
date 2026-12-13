'use strict';
const { int, now } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError, readBody } = require('../utils/http');
const { groupInput } = require('../models/group');

const getGroups = () => db.prepare(`SELECT g.*, (SELECT COUNT(*) FROM sale_shares WHERE group_id = g.id) shares,
  (SELECT MAX(created_at) FROM sale_shares WHERE group_id = g.id) last_share FROM fb_groups g ORDER BY g.sort, g.name`).all();

const createGroup = async ({ req }) => {
  const d = groupInput(await readBody(req, 1e4));
  if (db.prepare('SELECT 1 FROM fb_groups WHERE url = ?').get(d.url)) throw new HttpError(400, 'Hội nhóm này đã có trong danh sách');
  const r = db.prepare('INSERT INTO fb_groups (name, url, area, members, note, active, sort, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(d.name, d.url, d.area, d.members, d.note, d.active, d.sort, now());
  return { ok: true, id: Number(r.lastInsertRowid) };
};

const updateGroup = async ({ req, params }) => {
  const d = groupInput(await readBody(req, 1e4));
  const r = db.prepare('UPDATE fb_groups SET name = ?, url = ?, area = ?, members = ?, note = ?, active = ?, sort = ? WHERE id = ?')
    .run(d.name, d.url, d.area, d.members, d.note, d.active, d.sort, int(params.id));
  if (!r.changes) throw new HttpError(404, 'Không tìm thấy hội nhóm');
  return { ok: true };
};

const deleteGroup = ({ params }) => {
  db.prepare('DELETE FROM fb_groups WHERE id = ?').run(int(params.id));
  return { ok: true };
};

const getSaleActivity = () => db.prepare(`SELECT s.id, s.created_at, s.group_name, s.listing_codes, s.post_url, u.display_name, u.username
  FROM sale_shares s LEFT JOIN users u ON u.id = s.user_id ORDER BY s.id DESC LIMIT 200`).all();

module.exports = { getGroups, createGroup, updateGroup, deleteGroup, getSaleActivity };
