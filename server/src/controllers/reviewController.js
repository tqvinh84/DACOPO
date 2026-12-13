'use strict';
const { int, now, phoneKey, str } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError, clientIp, readBody } = require('../utils/http');
const { cachedJSON } = require('../services/cacheService');
const { reviewSummary, toReview } = require('../models/review');
const { rateLimit } = require('../middlewares/rateLimit');

const getPublicReviews = ({ query, req }) => cachedJSON('R' + req.url, 60e3, () => {
  const where = ["r.status = 'approved'"], p = [];
  if (query.listing_id) { where.push('r.listing_id = ?'); p.push(int(query.listing_id)); }
  const limit = Math.min(Math.max(int(query.limit, 6), 1), 50);
  const items = db.prepare(`SELECT r.*, l.title listing_title, l.slug listing_slug, l.code listing_code FROM reviews r LEFT JOIN listings l ON l.id = r.listing_id
    WHERE ${where.join(' AND ')} ORDER BY r.verified DESC, r.id DESC LIMIT ?`).all(...p, limit);
  const sum = db.prepare(`SELECT COUNT(*) count, AVG(rating) avg FROM reviews r WHERE ${where.join(' AND ')}`).get(...p);
  return { count: sum.count, avg: sum.count ? Math.round(sum.avg * 10) / 10 : 0, items: items.map((r) => toReview(r)) };
});

const createReview = async ({ req }) => {
  const b = await readBody(req, 2e4);
  if (b.website) return { ok: true };
  const name = str(b.name, 60), phone = str(b.phone, 20), comment = str(b.comment, 1500), rating = int(b.rating);
  if (name.length < 2) throw new HttpError(400, 'Vui lòng nhập họ tên');
  if (!/^[0-9+().\s-]{8,20}$/.test(phone) || phone.replace(/\D/g, '').length < 9) throw new HttpError(400, 'Số điện thoại chưa đúng (chỉ dùng để xác minh, không hiển thị công khai)');
  if (rating < 1 || rating > 5) throw new HttpError(400, 'Vui lòng chọn số sao từ 1 đến 5');
  if (comment.length < 10) throw new HttpError(400, 'Nội dung đánh giá cần ít nhất 10 ký tự');
  const listingId = int(b.listing_id) || null;
  if (listingId && !db.prepare('SELECT 1 FROM listings WHERE id = ?').get(listingId)) throw new HttpError(400, 'Tin đăng không tồn tại');
  rateLimit('review:' + clientIp(req), 5, 36e5);
  const key = phoneKey(phone);
  const verified = db.prepare('SELECT phone FROM leads').all().some((l) => phoneKey(l.phone) === key) ? 1 : 0;
  db.prepare('INSERT INTO reviews (listing_id, name, phone, rating, comment, status, verified, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(listingId, name, phone, rating, comment, 'pending', verified, now());
  return { ok: true };
};

const getReviews = ({ query }) => {
  const where = [], p = [];
  if (['pending', 'approved', 'hidden'].includes(query.status)) { where.push('r.status = ?'); p.push(query.status); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const items = db.prepare(`SELECT r.*, l.title listing_title, l.slug listing_slug, l.code listing_code FROM reviews r LEFT JOIN listings l ON l.id = r.listing_id
    ${w} ORDER BY r.id DESC LIMIT 500`).all(...p);
  const counts = db.prepare(`SELECT COUNT(*) total, COALESCE(SUM(status='pending'),0) pending, COALESCE(SUM(status='approved'),0) approved,
    COALESCE(SUM(status='hidden'),0) hidden FROM reviews`).get();
  return { counts, summary: reviewSummary(), items: items.map((r) => toReview(r, true)) };
};

const updateReview = async ({ req, params }) => {
  const b = await readBody(req, 1e4); const id = int(params.id);
  if (!db.prepare('SELECT 1 FROM reviews WHERE id = ?').get(id)) throw new HttpError(404, 'Không tìm thấy đánh giá');
  if (['pending', 'approved', 'hidden'].includes(b.status)) db.prepare('UPDATE reviews SET status = ? WHERE id = ?').run(b.status, id);
  if (b.verified !== undefined) db.prepare('UPDATE reviews SET verified = ? WHERE id = ?').run(b.verified ? 1 : 0, id);
  if (b.reply !== undefined) db.prepare('UPDATE reviews SET reply = ? WHERE id = ?').run(str(b.reply, 1500), id);
  return { ok: true };
};

const deleteReview = ({ params }) => { db.prepare('DELETE FROM reviews WHERE id = ?').run(int(params.id)); return { ok: true }; };

module.exports = { getPublicReviews, createReview, getReviews, updateReview, deleteReview };
