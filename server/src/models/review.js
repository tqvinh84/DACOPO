'use strict';
const { int, now } = require('../utils/text');
const { db } = require('../config/database');
const { getSettings } = require('./settings');

const rentedTotal = () => Math.max(0, int(getSettings().stat_rented_base)) + db.prepare('SELECT COUNT(*) c FROM rent_events').get().c;
function reviewSummary() {
  const r = db.prepare("SELECT COUNT(*) count, AVG(rating) avg FROM reviews WHERE status = 'approved'").get();
  return { count: r.count, avg: r.count ? Math.round(r.avg * 10) / 10 : 0 };
}
function noteRent(id, from, to) {
  if (to === 'rented' && from !== 'rented') db.prepare('INSERT INTO rent_events (listing_id, created_at) VALUES (?, ?)').run(id, now());
}

const toReview = (r, admin = false) => ({
  id: r.id, name: r.name, rating: r.rating, comment: r.comment, verified: !!r.verified, reply: r.reply || '', created_at: r.created_at,
  listing_id: r.listing_id, listing_title: r.listing_title || '', listing_slug: r.listing_slug || '', listing_code: r.listing_code || '',
  ...(admin ? { phone: r.phone, status: r.status } : {}),
});

module.exports = { rentedTotal, reviewSummary, noteRent, toReview };
