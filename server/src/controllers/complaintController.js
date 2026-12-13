'use strict';
const crypto = require('node:crypto');
const { digits, int, now, str } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError, clientIp, readBody } = require('../utils/http');
const { getSettings } = require('../models/settings');
const { rateLimit } = require('../middlewares/rateLimit');
const { normIp } = require('../middlewares/firewall');
const { COMPLAINT_KINDS, COMPLAINT_STATUS } = require('../models/complaint');

const createComplaint = async ({ req }) => {
  const b = await readBody(req, 2e4);
  if (getSettings().complaint_on === '0') throw new HttpError(403, 'Kênh góp ý trực tuyến đang tạm đóng, vui lòng gọi hotline');
  if (b.website) return { ok: true, code: 'GY-000000' };
  rateLimit('complaint:' + normIp(clientIp(req)), 5, 36e5);
  const name = str(b.name, 80), phone = str(b.phone, 20), content = str(b.content, 3000);
  if (name.length < 2) throw new HttpError(400, 'Vui lòng nhập họ tên');
  if (!/^[0-9+().\s-]{8,20}$/.test(phone) || digits(phone).length < 9) throw new HttpError(400, 'Số điện thoại chưa đúng');
  if (content.length < 15) throw new HttpError(400, 'Vui lòng mô tả nội dung góp ý (ít nhất 15 ký tự)');
  const email = str(b.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Email chưa đúng');
  let code;
  do { code = 'GY-' + crypto.randomBytes(4).readUInt32BE(0).toString(36).toUpperCase().padStart(6, '0').slice(-6); } while (db.prepare('SELECT 1 FROM complaints WHERE code = ?').get(code));
  db.prepare('INSERT INTO complaints (code, name, phone, email, kind, listing_code, content, ip, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(code, name, phone, email, COMPLAINT_KINDS[b.kind] ? b.kind : 'other', str(b.listing_code, 30).toUpperCase(), content, normIp(clientIp(req)), now(), now());
  return { ok: true, code };
};

const lookupComplaint = ({ req, query }) => {
  rateLimit('kn-lookup:' + normIp(clientIp(req)), 30, 6e5);
  const c = db.prepare('SELECT code, kind, status, response, created_at, updated_at, resolved_at, phone FROM complaints WHERE code = ?').get(str(query.code, 20).toUpperCase().replace(/^(KN|GY)(?!-)/, '$1-'));
  if (!c || !digits(query.phone) || digits(c.phone).slice(-9) !== digits(query.phone).slice(-9)) throw new HttpError(404, 'Không tìm thấy góp ý – kiểm tra lại mã và số điện thoại đã dùng khi gửi');
  delete c.phone;
  return { ...c, kind_name: COMPLAINT_KINDS[c.kind], status_name: COMPLAINT_STATUS[c.status] };
};

const getComplaints = ({ query }) => {
  const where = [], args = [];
  if (COMPLAINT_STATUS[query.status]) { where.push('status = ?'); args.push(query.status); }
  if (query.q) { where.push('(name LIKE ? OR phone LIKE ? OR code LIKE ? OR listing_code LIKE ? OR content LIKE ?)'); const q = '%' + str(query.q, 60) + '%'; args.push(q, q, q, q, q); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) n FROM complaints ${w}`).get(...args).n, per = 20, page = Math.max(1, int(query.page, 1));
  const items = db.prepare(`SELECT * FROM complaints ${w} ORDER BY CASE status WHEN 'new' THEN 0 WHEN 'processing' THEN 1 ELSE 2 END, CASE priority WHEN 'high' THEN 0 ELSE 1 END, id DESC LIMIT ? OFFSET ?`).all(...args, per, (page - 1) * per);
  const counts = Object.fromEntries(db.prepare('SELECT status, COUNT(*) n FROM complaints GROUP BY status').all().map((r) => [r.status, r.n]));
  return { items, total, page, pages: Math.ceil(total / per), counts, kinds: COMPLAINT_KINDS, statuses: COMPLAINT_STATUS };
};

const updateComplaint = async ({ req, params, user }) => {
  const b = await readBody(req, 2e4), id = int(params.id);
  const c = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
  if (!c) throw new HttpError(404, 'Không tìm thấy góp ý');
  const status = COMPLAINT_STATUS[b.status] ? b.status : c.status;
  const done = (status === 'resolved' || status === 'rejected');
  db.prepare('UPDATE complaints SET status = ?, priority = ?, handler = ?, response = ?, note = ?, updated_at = ?, resolved_at = ? WHERE id = ?').run(
    status, b.priority === 'high' || b.priority === 'normal' ? b.priority : c.priority,
    b.handler !== undefined ? str(b.handler, 80) : (c.handler || (b.status && b.status !== 'new' ? user.display_name || user.username : '')),
    b.response !== undefined ? str(b.response, 3000) : c.response, b.note !== undefined ? str(b.note, 3000) : c.note, now(),
    done ? (c.resolved_at || now()) : '', id);
  return { ok: true };
};

const deleteComplaint = ({ params }) => { db.prepare('DELETE FROM complaints WHERE id = ?').run(int(params.id)); return { ok: true }; };

module.exports = { createComplaint, lookupComplaint, getComplaints, updateComplaint, deleteComplaint };
