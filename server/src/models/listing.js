'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { UPLOAD_DIR } = require('../config');
const { fold, int, now, num, parseJSON, slugify, str } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError } = require('../utils/http');
const { geoDist, geoOf, validGeo } = require('../services/geoService');

const STATUSES = ['available', 'soon', 'rented', 'hidden'];
const STALE_DAYS = 14;

const DISTRICT_ABBR = { 'binh thanh': 'BT', 'phu nhuan': 'PN', 'go vap': 'GV', 'tan binh': 'TB', 'tan phu': 'TP', 'binh tan': 'BTA', 'thu duc': 'TD', 'nha be': 'NB', 'binh chanh': 'BC', 'hoc mon': 'HM', 'cu chi': 'CC' };
function districtAbbr(d) {
  const f = fold(d);
  const m = /^(?:quan|q)\s*(\d+)$/.exec(f);
  if (m) return 'Q' + m[1];
  if (DISTRICT_ABBR[f]) return DISTRICT_ABBR[f];
  return f.split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 3).toUpperCase() || 'DC';
}
function nextCode(district) {
  const pre = districtAbbr(district);
  let max = 0;
  for (const r of db.prepare('SELECT code FROM listings WHERE code LIKE ?').all(pre + '-%')) {
    const m = new RegExp('^' + pre + '-(\\d+)$').exec(r.code || ''); if (m) max = Math.max(max, +m[1]);
  }
  return pre + '-' + String(max + 1).padStart(3, '0');
}
function finalizeListing(id) {
  const l = db.prepare('SELECT l.*, c.name cat FROM listings l LEFT JOIN categories c ON c.id = l.category_id WHERE l.id = ?').get(id);
  if (!l) return;
  const code = l.code || nextCode(l.district);
  const st = fold([code, l.title, l.address, l.ward, l.district, l.city, l.cat, l.project].join(' '));
  db.prepare('UPDATE listings SET code = ?, search_text = ?, slug = ? WHERE id = ?').run(code, st, slugify(l.title) + '-' + id, id);
}

const streetOnly = (a) => String(a || '').replace(/^\s*(số\s*)?\d[\w/\-.]*\s+/i, '').trim();
const VIDEO_MAX = 5;
function videoInfo(raw) {
  let u; try { u = new URL(String(raw).trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|vm|vt)\./, ''), url = u.href, p = u.pathname;
  let m;
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    m = p.match(/\/video\/(\d{6,25})/) || p.match(/\/(?:v|embed(?:\/v2)?|player\/v1)\/(\d{6,25})/);
    return { url, kind: 'tiktok', label: 'TikTok', vertical: true, embed: m ? `https://www.tiktok.com/player/v1/${m[1]}?description=0&music_info=0&rel=0` : '' };
  }
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
    const id = host === 'youtu.be' ? p.slice(1, 12) : (m = p.match(/\/(?:shorts|embed|live|v)\/([\w-]{11})/)) ? m[1] : u.searchParams.get('v') || '';
    const ok = /^[\w-]{11}$/.test(id);
    return { url, kind: 'youtube', label: p.startsWith('/shorts/') ? 'YouTube Shorts' : 'YouTube', vertical: p.startsWith('/shorts/'), embed: ok ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : '' };
  }
  if (host === 'facebook.com' || host === 'fb.watch' || host === 'fb.com') {
    const vid = host !== 'fb.watch' && /\/(videos|reel|watch|share\/v|share\/r)\b/.test(p + (u.search.includes('v=') ? '/watch' : ''));
    return { url, kind: 'facebook', label: /\/reel|share\/r/.test(p) ? 'Facebook Reels' : 'Facebook', vertical: /\/reel|share\/r/.test(p), embed: vid ? `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false` : '' };
  }
  if (host === 'drive.google.com') {
    m = p.match(/\/file\/d\/([\w-]{10,})/) || (u.searchParams.get('id') ? [0, u.searchParams.get('id')] : null);
    return { url, kind: 'drive', label: 'Google Drive', vertical: false, embed: m ? `https://drive.google.com/file/d/${m[1]}/preview` : '' };
  }
  if (/\.(mp4|webm|mov)$/i.test(p)) return { url, kind: 'file', label: 'Video', vertical: false, embed: '' };
  return { url, kind: 'link', label: host, vertical: false, embed: '' };
}
const videoLines = (text) => String(text || '').split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
const videosOf = (text) => videoLines(text).map(videoInfo).filter(Boolean).slice(0, VIDEO_MAX);
function normVideos(text) {
  const out = [];
  for (const t of videoLines(text)) {
    if (!/^https?:\/\//i.test(t) && !/^[\w-]+(\.[\w-]+)+\/\S/.test(t)) continue;
    const v = videoInfo(/^https?:\/\//i.test(t) ? t : 'https://' + t);
    if (v && !out.includes(v.url)) out.push(v.url);
  }
  return out.slice(0, VIDEO_MAX).join('\n');
}
function toListing(r, full = false) {
  if (!r) return null;
  const images = parseJSON(r.images, []).map((i) => ({ url: '/uploads/' + i.f, thumb: '/uploads/' + (i.t || i.f), f: i.f, t: i.t }));
  const o = {
    id: r.id, code: r.code, title: r.title, slug: r.slug, category_id: r.category_id, category: r.category_name || null,
    price: r.price, area: r.area, district: r.district, city: r.city, ward: r.ward, address: streetOnly(r.address),
    bedrooms: r.bedrooms, bathrooms: r.bathrooms, max_people: r.max_people, status: r.status, available_from: r.available_from || '', featured: !!r.featured,
    views: r.views, amenities: parseJSON(r.amenities, []), cover: images[0] || null, image_count: images.length,
    created_at: r.created_at, updated_at: r.updated_at, ...geoOf(r), video_count: videoLines(r.video_url).length,
  };
  if (full) Object.assign(o, {
    images, deposit: r.deposit, floor: r.floor, electricity_price: r.electricity_price, water_price: r.water_price,
    service_fee: r.service_fee, internet_fee: r.internet_fee, description: r.description, video_url: r.video_url, videos: videosOf(r.video_url),
    available_from: r.available_from, contact_name: r.contact_name, contact_phone: r.contact_phone,
    highlights: r.highlights || '', parking_fee: r.parking_fee || '', project: r.project || '',
  });
  return o;
}

const exactGeo = (r) => (validGeo(r.lat, r.lng) ? { lat: r.lat, lng: r.lng, geo_approx: false, geo_fuzzy: false } : {});
function toAdmin(r) {
  const pub = toListing(r);
  return {
    ...toListing(r, true), ...exactGeo(r), address: r.address, pub_lat: validGeo(r.lat, r.lng) ? pub.lat : null, pub_lng: validGeo(r.lat, r.lng) ? pub.lng : null,
    pub_src: validGeo(r.lat, r.lng) ? r.pub_src || '' : '', pub_dist: validGeo(r.lat, r.lng) ? Math.round(geoDist(r.lat, r.lng, pub.lat, pub.lng)) : null, note: r.note || '', owner_name: r.owner_name || '', owner_phone: r.owner_phone || '',
    commission: r.commission || '', album_url: r.album_url || '', lat_raw: validGeo(r.lat, r.lng) ? r.lat : '', lng_raw: validGeo(r.lat, r.lng) ? r.lng : '', checked_at: r.checked_at || r.updated_at, is_sample: !!r.is_sample,
  };
}

const SORTS = {
  newest: 'l.featured DESC, l.created_at DESC',
  latest: 'l.created_at DESC',
  price_asc: 'l.price ASC', price_desc: 'l.price DESC',
  area_desc: 'l.area DESC', popular: 'l.views DESC',
};
function searchListings(q, { admin = false } = {}) {
  const where = [], params = [];
  if (!admin) where.push("l.status != 'hidden'");
  if (q.status && STATUSES.includes(q.status)) { where.push('l.status = ?'); params.push(q.status); }
  if (q.q) {
    for (const w of fold(q.q).split(' ').filter(Boolean).slice(0, 6)) { where.push('l.search_text LIKE ?'); params.push('%' + w + '%'); }
  }
  if (q.category) {
    const c = db.prepare('SELECT id FROM categories WHERE slug = ? OR id = ?').get(String(q.category), int(q.category, -1));
    where.push('l.category_id = ?'); params.push(c ? c.id : -1);
  }
  if (q.district) { where.push('l.district = ?'); params.push(str(q.district, 80)); }
  if (q.minPrice) { where.push('l.price >= ?'); params.push(int(q.minPrice)); }
  if (q.maxPrice) { where.push('l.price <= ?'); params.push(int(q.maxPrice)); }
  if (q.minArea) { where.push('l.area >= ?'); params.push(num(q.minArea)); }
  if (q.maxArea) { where.push('l.area <= ?'); params.push(num(q.maxArea)); }
  if (q.featured === '1') where.push('l.featured = 1');
  if (q.available === '1') where.push("l.status = 'available'");
  if (q.ids) {
    const ids = String(q.ids).split(',').map((x) => int(x, -1)).filter((x) => x > 0).slice(0, 100);
    where.push(`l.id IN (${ids.map(() => '?').join(',') || 'NULL'})`); params.push(...ids);
  }
  if (q.amenities) {
    for (const a of String(q.amenities).split(',').map((x) => int(x, -1)).filter((x) => x > 0).slice(0, 10)) {
      where.push('EXISTS (SELECT 1 FROM json_each(l.amenities) j WHERE j.value = ?)'); params.push(a);
    }
  }
  if (q.exclude) { where.push('l.id != ?'); params.push(int(q.exclude)); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const limit = Math.min(Math.max(int(q.limit, 12), 1), 60);
  const page = Math.max(int(q.page, 1), 1);
  const order = SORTS[q.sort] || SORTS.newest;
  const total = db.prepare(`SELECT COUNT(*) c FROM listings l ${w}`).get(...params).c;
  const rows = db.prepare(`SELECT l.*, c.name category_name FROM listings l LEFT JOIN categories c ON c.id = l.category_id
    ${w} ORDER BY ${order}, l.id DESC LIMIT ? OFFSET ?`).all(...params, limit, (page - 1) * limit);
  return { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)), items: rows.map((r) => toListing(r, q.full === '1' && !!q.ids)) };
}

function listingInput(b) {
  const status = STATUSES.includes(b.status) ? b.status : 'available';
  const images = (Array.isArray(b.images) ? b.images : [])
    .map((i) => ({ f: path.basename(str(i.f, 120)), t: path.basename(str(i.t || i.f, 120)) }))
    .filter((i) => i.f && fs.existsSync(path.join(UPLOAD_DIR, i.f))).slice(0, 30);
  const amenities = (Array.isArray(b.amenities) ? b.amenities : []).map((x) => int(x, -1)).filter((x) => x > 0);
  return {
    title: str(b.title, 200), category_id: int(b.category_id) || null, price: Math.max(0, int(b.price)), deposit: Math.max(0, int(b.deposit)),
    area: Math.max(0, num(b.area)), address: str(b.address, 200), ward: str(b.ward, 80), district: str(b.district, 80),
    city: str(b.city, 80), bedrooms: Math.max(0, int(b.bedrooms, 1)), bathrooms: Math.max(0, int(b.bathrooms, 1)),
    max_people: Math.max(0, int(b.max_people, 2)), floor: str(b.floor, 40), electricity_price: str(b.electricity_price, 80),
    water_price: str(b.water_price, 80), service_fee: str(b.service_fee, 80), internet_fee: str(b.internet_fee, 80),
    description: str(b.description, 10000), amenities: JSON.stringify(amenities), images: JSON.stringify(images),
    video_url: normVideos(str(b.video_url, 2000)), status, featured: b.featured ? 1 : 0, available_from: str(b.available_from, 20),
    contact_name: str(b.contact_name, 80), contact_phone: str(b.contact_phone, 30), note: str(b.note, 2000),
    code: str(b.code, 20).toUpperCase().replace(/\s+/g, ''), project: str(b.project, 120), owner_name: str(b.owner_name, 80),
    owner_phone: str(b.owner_phone, 30), commission: str(b.commission, 80), album_url: str(b.album_url, 300),
    highlights: str(b.highlights, 300), parking_fee: str(b.parking_fee, 80),
    ...(() => { const lat = parseFloat(b.lat), lng = parseFloat(b.lng); return validGeo(lat, lng) ? { lat, lng } : { lat: null, lng: null }; })(),
  };
}
function assertCodeFree(code, id = 0) {
  if (code && db.prepare('SELECT 1 FROM listings WHERE code = ? AND id != ?').get(code, id)) throw new HttpError(400, `Mã phòng ${code} đã tồn tại, hãy dùng mã khác hoặc để trống để tự tạo`);
}
const rowToInput = (r) => ({ ...r, images: parseJSON(r.images, []), amenities: parseJSON(r.amenities, []) });

function insertListing(d) {
  const keys = Object.keys(d);
  const r = db.prepare(`INSERT INTO listings (${keys.join(',')}, created_at, updated_at, checked_at) VALUES (${keys.map(() => '?').join(',')}, ?, ?, ?)`)
    .run(...Object.values(d), now(), now(), now());
  const id = Number(r.lastInsertRowid);
  finalizeListing(id);
  return id;
}

module.exports = {
  STATUSES, STALE_DAYS, finalizeListing, videoLines, normVideos, toListing, exactGeo, toAdmin, searchListings,
  listingInput, assertCodeFree, rowToInput, insertListing,
};
