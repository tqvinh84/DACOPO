'use strict';
const { db } = require('../config/database');
const { STALE_DAYS } = require('../models/listing');
const { projectInfo } = require('../models/project');
const { reminderCount } = require('../services/reminderService');

const getStats = () => {
  const staleBefore = new Date(Date.now() - STALE_DAYS * 864e5).toISOString();
  const s = db.prepare(`SELECT COUNT(*) total, COALESCE(SUM(status='available'),0) available, COALESCE(SUM(status='rented'),0) rented,
    COALESCE(SUM(status='soon'),0) soon, COALESCE(SUM(status IN ('available','soon') AND COALESCE(NULLIF(checked_at,''), updated_at) < '${staleBefore}'),0) stale,
    COALESCE(SUM(status='hidden'),0) hidden, COALESCE(SUM(views),0) views, COALESCE(SUM(CASE WHEN status='rented' THEN price END),0) revenue,
    COALESCE(SUM(CASE WHEN status='available' THEN price END),0) vacant_value FROM listings`).get();
  const leads = db.prepare(`SELECT COUNT(*) total, COALESCE(SUM(status='new'),0) new FROM leads`).get();
  const byCategory = db.prepare(`SELECT c.name, COUNT(l.id) count, COALESCE(SUM(l.status='rented'),0) rented FROM categories c
    LEFT JOIN listings l ON l.category_id = c.id GROUP BY c.id ORDER BY c.sort, c.id`).all();
  const days = [];
  for (let i = 13; i >= 0; i--) days.push(new Date(Date.now() - i * 864e5).toISOString().slice(0, 10));
  const leadRows = db.prepare(`SELECT substr(created_at,1,10) d, COUNT(*) c FROM leads WHERE created_at >= ? GROUP BY d`).all(days[0]);
  const lm = Object.fromEntries(leadRows.map((r) => [r.d, r.c]));
  const topViewed = db.prepare(`SELECT id, code, title, address, views, status FROM listings ORDER BY views DESC LIMIT 5`).all();
  const recentLeads = db.prepare(`SELECT ld.*, l.title listing_title, l.code listing_code FROM leads ld LEFT JOIN listings l ON l.id = ld.listing_id
    ORDER BY ld.id DESC LIMIT 6`).all();
  const reviews = db.prepare(`SELECT COUNT(*) total, COALESCE(SUM(status='pending'),0) pending FROM reviews`).get();
  const exclusive = projectInfo(true).filter((p) => p.set_tier === 'exclusive' && (p.ending || p.expired))
    .map(({ name, days_left, expired, expired_days, exclusive_until, available, soon }) => ({ name, days_left, expired, expired_days, exclusive_until, available, soon }));
  const complaints = db.prepare(`SELECT COUNT(*) total, COALESCE(SUM(status='new'),0) new, COALESCE(SUM(status IN ('new','processing')),0) open FROM complaints`).get();
  const online = db.prepare('SELECT COUNT(DISTINCT user_id) n FROM sessions WHERE last_seen > ?').get(Date.now() - 5 * 6e4).n;
  return { listings: s, leads, reviews, complaints, online, exclusive, reminders: reminderCount(), byCategory, leadsByDay: days.map((d) => ({ date: d, count: lm[d] || 0 })), topViewed, recentLeads };
};

module.exports = { getStats };
