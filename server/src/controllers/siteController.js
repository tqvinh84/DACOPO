'use strict';
const { int } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError, clientIp } = require('../utils/http');
const { cachedJSON } = require('../services/cacheService');
const { getSettings } = require('../models/settings');
const { searchListings, toListing } = require('../models/listing');
const { rentedTotal, reviewSummary } = require('../models/review');
const { buckets } = require('../middlewares/rateLimit');
const { heroBoard } = require('../models/board');

const getSite = () => cachedJSON('site', 60e3, () => {
  const s = Object.fromEntries(Object.entries(getSettings()).filter(([k]) => !k.startsWith('post_') && !k.startsWith('ai_') && !k.startsWith('sec_') && !k.startsWith('remind_') && !k.startsWith('page_') && k !== 'stat_rented_base' && k !== 'hero_board'));
  const categories = db.prepare(`SELECT c.id, c.name, c.slug, c.icon, c.description,
    (SELECT COUNT(*) FROM listings l WHERE l.category_id = c.id AND l.status != 'hidden') count FROM categories c ORDER BY c.sort, c.id`).all();
  const amenities = db.prepare('SELECT id, name, icon FROM amenities ORDER BY sort, id').all();
  const districts = db.prepare(`SELECT district name, COUNT(*) count FROM listings WHERE status != 'hidden' AND district != ''
    GROUP BY district ORDER BY count DESC, district`).all();
  const stats = db.prepare(`SELECT COUNT(*) total, SUM(status='available') available, MIN(CASE WHEN status='available' THEN price END) min_price
    FROM listings WHERE status != 'hidden'`).get();
  stats.rented_total = rentedTotal();
  stats.reviews = reviewSummary();
  const hb = heroBoard();
  const board = hb.on && hb.slides.length ? { interval: hb.interval, slides: hb.slides.map((x) => ({ img: '/uploads/' + x.f, title: x.title, text: x.text, tag: x.tag, link: x.link, btn: x.btn })) } : null;
  return { settings: s, categories, amenities, districts, stats, board };
});

const getListings = ({ query, req }) => cachedJSON('L' + req.url, 30e3, () => searchListings(query));

const getListing = ({ params, req }) => {
  const key = decodeURIComponent(params.key);
  const id = int(key.match(/(\d+)$/)?.[1], -1);
  const r = db.prepare(`SELECT l.*, c.name category_name FROM listings l LEFT JOIN categories c ON c.id = l.category_id
    WHERE (l.id = ? OR l.code = ?) AND l.status != 'hidden'`).get(id, key.toUpperCase());
  if (!r) throw new HttpError(404, 'Không tìm thấy tin đăng hoặc tin đã bị ẩn');
  const vk = 'v:' + r.id + ':' + clientIp(req);
  if (!buckets.has(vk)) { buckets.set(vk, { n: 1, reset: Date.now() + 18e5 }); db.prepare('UPDATE listings SET views = views + 1 WHERE id = ?').run(r.id); }
  const similar = searchListings({ category: String(r.category_id || ''), exclude: r.id, limit: 4, available: '1' }).items;
  return { listing: toListing(r, true), similar };
};

const getMapPoints = () => cachedJSON('map', 60e3, () => {
  const rows = db.prepare(`SELECT l.*, c.name category_name FROM listings l LEFT JOIN categories c ON c.id = l.category_id
    WHERE l.status != 'hidden' ORDER BY l.featured DESC, l.created_at DESC LIMIT 3000`).all();
  return {
    items: rows.map((r) => {
      const l = toListing(r);
      return { id: l.id, code: l.code, title: l.title, slug: l.slug, category_id: l.category_id, category: l.category, price: l.price, area: l.area,
        district: l.district, ward: l.ward, address: l.address, status: l.status, available_from: l.available_from, cover: l.cover?.thumb || '',
        lat: l.lat, lng: l.lng, geo_approx: l.geo_approx, geo_fuzzy: !!l.geo_fuzzy };
    }).filter((x) => x.lat != null),
  };
});

module.exports = { getSite, getListings, getListing, getMapPoints };
