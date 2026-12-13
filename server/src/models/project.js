'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { UPLOAD_DIR } = require('../config');
const { dayDiff, int, num, parseJSON, str, vnToday } = require('../utils/text');
const { db } = require('../config/database');
const { normVideos } = require('./listing');
const { validGeo } = require('../services/geoService');

const TIERS = {
  exclusive: { rank: 1, label: 'Độc quyền', hint: 'Ưu tiên số 1 – làm nổi bật mạnh nhất, đếm ngược ngày độc quyền' },
  commission: { rank: 2, label: 'Hoa hồng cao', hint: 'Nổi bật mức 2' },
  featured: { rank: 3, label: 'Nổi bật', hint: 'Nổi bật mức 3' },
  maintain: { rank: 4, label: 'Duy trì', hint: 'Bình thường' },
};

function projectInfo(admin = false) {
  const counts = db.prepare(`SELECT project name, COUNT(*) total, COALESCE(SUM(status='available'),0) available, COALESCE(SUM(status='soon'),0) soon,
    COALESCE(SUM(status='rented'),0) rented, COALESCE(SUM(status='hidden'),0) hidden FROM listings WHERE project != '' GROUP BY project`).all();
  const meta = new Map(db.prepare('SELECT * FROM projects').all().map((p) => [p.name, p]));
  const today = vnToday();
  const names = new Set([...counts.map((c) => c.name), ...meta.keys()]);
  return [...names].map((name) => {
    const c = counts.find((x) => x.name === name) || { total: 0, available: 0, soon: 0, rented: 0, hidden: 0 };
    const m = meta.get(name) || {};
    const tier = TIERS[m.tier] ? m.tier : 'maintain';
    const days_left = tier === 'exclusive' && m.exclusive_until ? dayDiff(m.exclusive_until, today) : null;
    const expired = days_left != null && days_left < 0;
    const active = expired ? 'maintain' : tier;
    const o = { name, tier: active, rank: TIERS[active].rank, label: TIERS[active].label, days_left: expired ? null : days_left,
      exclusive_until: expired ? '' : m.exclusive_until || '', note: m.note || '', available: c.available, soon: c.soon, total: c.total };
    if (admin) Object.assign(o, { set_tier: tier, exclusive_from: m.exclusive_from || '', exclusive_until: m.exclusive_until || '', expired,
      expired_days: expired ? -days_left : 0, ending: !expired && days_left != null && days_left <= 7, rented: c.rented, hidden: c.hidden, updated_at: m.updated_at || '',
      info: projectInfoOut(m.info), created_at: m.created_at || '' });
    return o;
  }).sort((a, b) => a.rank - b.rank || (a.days_left ?? 1e9) - (b.days_left ?? 1e9) || a.name.localeCompare(b.name, 'vi'));
}
const tierMap = () => new Map(projectInfo().map((p) => [p.name, p]));
const PROJECT_TEXT = { address: 200, ward: 80, district: 80, city: 80, owner_name: 80, owner_phone: 30, commission: 80, contact_name: 80, contact_phone: 30,
  electricity_price: 80, water_price: 80, internet_fee: 80, service_fee: 80, parking_fee: 80, album_url: 300, highlights: 300, description: 10000, note: 2000, video_url: 2000 };
const PROJECT_NUM = { price: 1, deposit: 1, area: 1, max_people: 1, bedrooms: 1, bathrooms: 1 };
const SHARED_APPLY = ['address', 'ward', 'district', 'city', 'owner_name', 'owner_phone', 'commission', 'contact_name', 'contact_phone',
  'electricity_price', 'water_price', 'internet_fee', 'service_fee', 'parking_fee', 'album_url'];
function projectInfoIn(b) {
  const o = {};
  for (const [k, n] of Object.entries(PROJECT_TEXT)) { const v = str(b?.[k], n); if (v) o[k] = k === 'video_url' ? normVideos(v) : v; }
  for (const k of Object.keys(PROJECT_NUM)) { const v = k === 'area' ? num(b?.[k]) : int(b?.[k]); if (v > 0) o[k] = v; }
  const cat = int(b?.category_id); if (cat > 0) o.category_id = cat;
  const am = (Array.isArray(b?.amenities) ? b.amenities : []).map((x) => int(x, -1)).filter((x) => x > 0); if (am.length) o.amenities = [...new Set(am)];
  const lat = parseFloat(b?.lat), lng = parseFloat(b?.lng); if (validGeo(lat, lng)) Object.assign(o, { lat, lng });
  const imgs = (Array.isArray(b?.images) ? b.images : []).map((i) => ({ f: path.basename(str(i?.f, 120)), t: path.basename(str(i?.t || i?.f, 120)) }))
    .filter((i) => i.f && fs.existsSync(path.join(UPLOAD_DIR, i.f))).slice(0, 12);
  if (imgs.length) o.images = imgs;
  return o;
}
function projectInfoOut(raw) {
  const o = typeof raw === 'string' ? parseJSON(raw, {}) : raw || {};
  if (Array.isArray(o.images)) o.images = o.images.map((i) => ({ ...i, thumb: '/uploads/' + (i.t || i.f), url: '/uploads/' + i.f }));
  return o;
}
function copyImages(list) {
  return (list || []).map((i) => {
    const copy = (f) => { const n = crypto.randomBytes(6).toString('hex') + path.extname(f); fs.copyFileSync(path.join(UPLOAD_DIR, f), path.join(UPLOAD_DIR, n)); return n; };
    try { const f = copy(i.f); return { f, t: i.t && i.t !== i.f ? copy(i.t) : f }; } catch { return null; }
  }).filter(Boolean);
}

module.exports = { TIERS, projectInfo, tierMap, SHARED_APPLY, projectInfoIn, projectInfoOut, copyImages };
