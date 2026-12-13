'use strict';
const { OSRM_DELAY, OSRM_URL } = require('../config');
const { fold, sleep } = require('../utils/text');
const { db } = require('../config/database');
const { bumpData } = require('./cacheService');

const DISTRICT_CENTER = { 'quan 1': [10.7756, 106.7004], 'quan 3': [10.7843, 106.6844], 'quan 4': [10.7579, 106.7013], 'quan 5': [10.7540, 106.6634],
  'quan 6': [10.7480, 106.6352], 'quan 7': [10.7340, 106.7218], 'quan 8': [10.7240, 106.6286], 'quan 10': [10.7746, 106.6670], 'quan 11': [10.7629, 106.6501],
  'quan 12': [10.8672, 106.6413], 'binh thanh': [10.8106, 106.7091], 'phu nhuan': [10.7992, 106.6803], 'go vap': [10.8387, 106.6653], 'tan binh': [10.8015, 106.6527],
  'tan phu': [10.7900, 106.6282], 'binh tan': [10.7653, 106.6036], 'thu duc': [10.8494, 106.7537], 'quan 2': [10.7872, 106.7498], 'quan 9': [10.8428, 106.8287],
  'nha be': [10.6953, 106.7048], 'binh chanh': [10.6872, 106.5938], 'hoc mon': [10.8863, 106.5923], 'cu chi': [10.9733, 106.4930] };
const districtCenter = (d) => { const f = fold(d).replace(/^q\.?\s*(\d)/, 'quan $1'); return DISTRICT_CENTER[f] || null; };
const validGeo = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
const geoKey = (r) => (validGeo(r.lat, r.lng) ? r.lat.toFixed(7) + ',' + r.lng.toFixed(7) : '');
const geoDist = (a1, o1, a2, o2) => {
  const R = 6371e3, t = Math.PI / 180, dA = (a2 - a1) * t, dO = (o2 - o1) * t;
  const h = Math.sin(dA / 2) ** 2 + Math.cos(a1 * t) * Math.cos(a2 * t) * Math.sin(dO / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const geoMove = (lat, lng, bearing, m) => [lat + (m * Math.cos(bearing)) / 111320, lng + (m * Math.sin(bearing)) / (111320 * Math.cos((lat * Math.PI) / 180))];
function fillOffset(r) {
  const [lat, lng] = geoMove(r.lat, r.lng, Math.random() * 2 * Math.PI, 60 + Math.random() * 35);
  db.prepare("UPDATE listings SET pub_lat = ?, pub_lng = ?, pub_src = 'offset', pub_for = ? WHERE id = ?").run(lat, lng, geoKey(r), r.id); bumpData();
  Object.assign(r, { pub_lat: lat, pub_lng: lng, pub_src: 'offset', pub_for: geoKey(r) });
}
function geoOf(r) {
  if (validGeo(r.lat, r.lng)) {
    if (r.pub_for !== geoKey(r) || !validGeo(r.pub_lat, r.pub_lng)) { fillOffset(r); scheduleGeo(); }
    return { lat: r.pub_lat, lng: r.pub_lng, geo_approx: false, geo_fuzzy: true };
  }
  const c = districtCenter(r.district || '');
  return c ? { lat: c[0] + ((r.id * 37) % 21 - 10) * 0.0009, lng: c[1] + ((r.id * 53) % 21 - 10) * 0.0009, geo_approx: true } : { lat: null, lng: null, geo_approx: true };
}

var geoBusy = false, geoAgain = false, geoTimer = null, osrmDownUntil = 0;
const geoRetryAt = new Map();
async function snapToRoad(lat, lng) {
  for (let i = 0; i < 5; i++) {
    const [clat, clng] = geoMove(lat, lng, Math.random() * 2 * Math.PI, 55 + Math.random() * 40);
    const res = await fetch(`${OSRM_URL}/nearest/v1/driving/${clng.toFixed(6)},${clat.toFixed(6)}?number=5`,
      { headers: { 'User-Agent': 'DACOPO/1.0', Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (res.status >= 500 || res.status === 429) throw new Error('OSRM ' + res.status);
    const j = res.ok ? await res.json().catch(() => ({})) : {};
    const ok = (j.code === 'Ok' ? j.waypoints || [] : [])
      .map((w) => ({ lat: +w.location?.[1], lng: +w.location?.[0], snap: +w.distance || 0 }))
      .filter((w) => validGeo(w.lat, w.lng) && w.snap <= 80)
      .map((w) => ({ ...w, d: geoDist(lat, lng, w.lat, w.lng) })).filter((w) => w.d >= 45 && w.d <= 110);
    if (ok.length) return ok[0];
    if (OSRM_DELAY) await sleep(OSRM_DELAY);
  }
  return null;
}
async function geoSweep() {
  if (geoBusy) { geoAgain = true; return; }
  geoBusy = true;
  try {
    const rows = db.prepare('SELECT id, lat, lng, pub_lat, pub_lng, pub_src, pub_for FROM listings WHERE lat IS NOT NULL AND lng IS NOT NULL ORDER BY id DESC').all()
      .filter((r) => validGeo(r.lat, r.lng));
    for (const r of rows) if (r.pub_for !== geoKey(r) || !validGeo(r.pub_lat, r.pub_lng)) fillOffset(r);
    if (!OSRM_URL || Date.now() < osrmDownUntil) return;
    const todo = rows.filter((r) => r.pub_src !== 'road' && (geoRetryAt.get(r.id) || 0) <= Date.now()).slice(0, 40);
    for (const r of todo) {
      let p;
      try { p = await snapToRoad(r.lat, r.lng); } catch (e) {
        osrmDownUntil = Date.now() + 30 * 6e4; console.warn('Không tra được đường (OSRM), thử lại sau 30 phút:', e.message); break;
      }
      const cur = db.prepare('SELECT lat, lng FROM listings WHERE id = ?').get(r.id);
      if (!cur || geoKey(cur) !== geoKey(r)) continue;
      if (p) { db.prepare("UPDATE listings SET pub_lat = ?, pub_lng = ?, pub_src = 'road', pub_for = ? WHERE id = ?").run(p.lat, p.lng, geoKey(r), r.id); bumpData(); }
      else geoRetryAt.set(r.id, Date.now() + 7 * 864e5);
      if (OSRM_DELAY) await sleep(OSRM_DELAY);
    }
  } catch (e) { console.error('geo', e.message); } finally {
    geoBusy = false;
    if (geoAgain) { geoAgain = false; scheduleGeo(); }
  }
}
function scheduleGeo(ms = 400) { clearTimeout(geoTimer); geoTimer = setTimeout(geoSweep, ms); geoTimer.unref?.(); }
scheduleGeo(3000);
setInterval(geoSweep, 36e5).unref();

module.exports = { validGeo, geoDist, geoOf };
