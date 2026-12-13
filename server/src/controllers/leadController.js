'use strict';
const { int, now, str } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError, clientIp, readBody, send } = require('../utils/http');
const { rateLimit } = require('../middlewares/rateLimit');

const createLead = async ({ req }) => {
  const b = await readBody(req, 2e4);
  if (b.website) return { ok: true };
  rateLimit('lead:' + clientIp(req), 8, 6e5);
  const name = str(b.name, 80), phone = str(b.phone, 20);
  if (name.length < 2) throw new HttpError(400, 'Vui lòng nhập họ tên');
  if (!/^[0-9+().\s-]{8,20}$/.test(phone) || phone.replace(/\D/g, '').length < 9) throw new HttpError(400, 'Số điện thoại chưa đúng');
  const listingId = int(b.listing_id) || null;
  if (listingId && !db.prepare('SELECT 1 FROM listings WHERE id = ?').get(listingId)) throw new HttpError(400, 'Tin đăng không tồn tại');
  db.prepare('INSERT INTO leads (listing_id, type, name, phone, email, message, visit_date, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(listingId, b.type === 'visit' ? 'visit' : 'contact', name, phone, str(b.email, 120), str(b.message, 2000), str(b.visit_date, 30), now());
  return { ok: true };
};

const getLeads = ({ query }) => {
  const where = [], p = [];
  if (['new', 'contacted', 'done'].includes(query.status)) { where.push('ld.status = ?'); p.push(query.status); }
  if (query.q) { where.push('(ld.name LIKE ? OR ld.phone LIKE ?)'); p.push('%' + query.q + '%', '%' + query.q + '%'); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const limit = 30, page = Math.max(1, int(query.page, 1));
  const total = db.prepare(`SELECT COUNT(*) c FROM leads ld ${w}`).get(...p).c;
  const items = db.prepare(`SELECT ld.*, l.title listing_title, l.code listing_code, l.slug listing_slug FROM leads ld
    LEFT JOIN listings l ON l.id = ld.listing_id ${w} ORDER BY ld.id DESC LIMIT ? OFFSET ?`).all(...p, limit, (page - 1) * limit);
  return { total, page, pages: Math.max(1, Math.ceil(total / limit)), items };
};

const updateLead = async ({ req, params }) => {
  const b = await readBody(req, 1e4);
  const status = ['new', 'contacted', 'done'].includes(b.status) ? b.status : null;
  if (status) db.prepare('UPDATE leads SET status = ? WHERE id = ?').run(status, int(params.id));
  if (b.note !== undefined) db.prepare('UPDATE leads SET note = ? WHERE id = ?').run(str(b.note, 2000), int(params.id));
  return { ok: true };
};

const deleteLead = ({ params }) => { db.prepare('DELETE FROM leads WHERE id = ?').run(int(params.id)); return { ok: true }; };

const exportLeadsCsv = ({ req, res }) => {
  const rows = db.prepare(`SELECT ld.created_at, ld.name, ld.phone, ld.email, ld.type, ld.visit_date, l.code, l.title, ld.message, ld.status, ld.note
    FROM leads ld LEFT JOIN listings l ON l.id = ld.listing_id ORDER BY ld.id DESC`).all();
  const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const head = ['Thời gian', 'Họ tên', 'Điện thoại', 'Email', 'Loại', 'Ngày hẹn xem', 'Mã tin', 'Tin đăng', 'Lời nhắn', 'Trạng thái', 'Ghi chú'];
  const csv = String.fromCharCode(0xfeff) + [head, ...rows.map(Object.values)].map((r) => r.map(esc).join(',')).join('\r\n');
  send(req, res, 200, csv, 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="dacopo-khach-hang.csv"', 'Cache-Control': 'no-store' });
  return undefined;
};

module.exports = { createLead, getLeads, updateLead, deleteLead, exportLeadsCsv };
