'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SALES = +process.env.SALES || 50, GUESTS = +process.env.GUESTS || 100, SECONDS = +process.env.SECONDS || 20;
const STRESS = /^(1|true)$/.test(process.env.STRESS || ''), ROOMS = +process.env.ROOMS || 800;
const PORT = 4100 + Math.floor(Math.random() * 400), BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'dacopo-load-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const think = (a, b) => (STRESS ? Promise.resolve() : sleep(a + Math.random() * (b - a)));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const stats = new Map(); let errors = 0; const errSample = new Map();
async function hit(name, url, { cookie, method = 'GET', body } = {}) {
  const t = performance.now();
  try {
    const r = await fetch(BASE + url, { method, headers: { 'Accept-Encoding': 'gzip', ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const buf = await r.arrayBuffer();
    if (r.status >= 400) { errors++; errSample.set(name + ' ' + r.status, (errSample.get(name + ' ' + r.status) || 0) + 1); }
    const s = stats.get(name) || { n: 0, t: [], bytes: 0 }; s.n++; s.t.push(performance.now() - t); s.bytes += buf.byteLength; stats.set(name, s);
    return r;
  } catch (e) { errors++; errSample.set(name + ' ' + e.message, (errSample.get(name + ' ' + e.message) || 0) + 1); return null; }
}
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0; };

(async () => {
  const srv = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, HOST: '127.0.0.1', DACOPO_DATA: DATA, OSRM_URL: 'off', BACKUP_KEEP: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((res, rej) => { srv.stdout.on('data', (d) => String(d).includes('khởi động') && res()); setTimeout(() => rej(new Error('Máy chủ không khởi động')), 10000); });
  try {
    const login = async (username, password) => {
      const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
      if (r.status !== 200) throw new Error(`Đăng nhập ${username} lỗi ${r.status}: ${await r.text()}`);
      return r.headers.get('set-cookie').split(';')[0];
    };
    const admin = await login('admin', 'admin123');
    const D = ['Bình Thạnh', 'Phú Nhuận', 'Gò Vấp', 'Tân Bình', 'Quận 1', 'Quận 3', 'Quận 7', 'Thủ Đức'];
    const rooms = Array.from({ length: ROOMS }, (_, i) => ({ code: 'LT-' + String(i + 1).padStart(4, '0'), project: 'Dự án ' + (i % 40), price: 2e6 + (i % 30) * 3e5, area: 15 + (i % 40),
      address: (i + 1) + ' Đường Số ' + (i % 50), district: D[i % D.length], amenities: [1, 2, 3].slice(0, (i % 3) + 1), owner_name: 'Chủ ' + i, owner_phone: '0909' + String(100000 + i),
      description: 'Phòng sạch đẹp, thoáng mát, gần chợ và trường học. '.repeat(4), status: i % 5 === 0 ? 'soon' : 'available' }));
    const imp = await fetch(BASE + '/api/admin/import', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: admin }, body: JSON.stringify({ rooms }) });
    if (imp.status !== 200) throw new Error('Nhập phòng lỗi ' + imp.status);
    const sales = [];
    for (let i = 0; i < SALES; i++) {
      await fetch(BASE + '/api/admin/staff', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: admin }, body: JSON.stringify({ username: 'load.sale' + i, password: 'sale123', display_name: 'Sale ' + i }) });
      sales.push(await login('load.sale' + i, 'sale123'));
    }
    const list = await (await fetch(BASE + '/api/listings?limit=60')).json();
    const ids = list.items.map((x) => x.slug || x.id);
    const img = list.items.find((x) => x.cover)?.cover?.thumb;
    console.log(`\n  Dữ liệu: ${ROOMS + 8} phòng · ${SALES} sale · ${GUESTS} khách · ${SECONDS}s ${STRESS ? '(STRESS – không nghỉ)' : '(có thời gian đọc như người thật)'}`);

    for (const k of [0, 1, 2]) { const t = performance.now(); const r = await fetch(BASE + '/api/sale/bootstrap', { headers: { Cookie: sales[0], 'Accept-Encoding': 'gzip' } }); await r.arrayBuffer(); if (k === 2) console.log(`  Kho phòng sale khi rảnh: ${(performance.now() - t).toFixed(0)}ms`); }
    let running = true; const t0 = Date.now();
    const RAMP = STRESS ? 0 : 5000;
    const guest = async () => {
      await sleep(Math.random() * RAMP);
      while (running) {
        await hit('Trang chủ (HTML)', '/'); await hit('/api/site', '/api/site');
        await hit('Tìm phòng', `/api/listings?page=${1 + Math.floor(Math.random() * 5)}&district=${encodeURIComponent(pick(D))}&sort=${pick(['newest', 'price_asc', 'popular'])}`);
        await think(800, 2500);
        const id = pick(ids); await hit('Chi tiết phòng', '/api/listings/' + encodeURIComponent(id));
        if (img) await hit('Ảnh phòng', img);
        await hit('CSS/JS', pick(['/shared/css/style.css', '/shared/js/core.js', '/web/src/app.js']));
        if (Math.random() < 0.15) await hit('Bản đồ', '/api/map');
        await think(1500, 4000);
      }
    };
    const sale = async (cookie) => {
      let n = 0; await sleep(Math.random() * RAMP);
      while (running) {
        if (n++ % 6 === 0) await hit('Sale: tải kho phòng', '/api/sale/bootstrap', { cookie });
        await hit('Sale: bài của tôi', '/api/sale/posts', { cookie });
        const two = [pick(list.items).id, pick(list.items).id];
        await hit('Sale: khung thông số', '/api/sale/specs', { cookie, method: 'POST', body: { listing_ids: two } });
        if (Math.random() < 0.2) await hit('Sale: soạn nhanh', '/api/sale/compose', { cookie, method: 'POST', body: { listing_ids: two, mode: 'template' } });
        await think(2000, 6000);
      }
    };
    const vus = [...Array.from({ length: GUESTS }, guest), ...sales.map(sale)];
    const mem = []; const memT = setInterval(() => mem.push(0), 1000);
    await sleep(SECONDS * 1000); running = false; clearInterval(memT);
    await Promise.all(vus);
    const dur = (Date.now() - t0) / 1000;
    const all = [...stats.values()].flatMap((s) => s.t); const total = all.length;
    console.log(`\n  Tổng: ${total} yêu cầu trong ${dur.toFixed(1)}s → ${(total / dur).toFixed(0)} yêu cầu/giây · lỗi: ${errors}`);
    console.log(`  Độ trễ chung: p50 ${pct(all, 0.5).toFixed(0)}ms · p95 ${pct(all, 0.95).toFixed(0)}ms · p99 ${pct(all, 0.99).toFixed(0)}ms\n`);
    console.log('  ' + 'Loại yêu cầu'.padEnd(26) + 'số lượng'.padStart(9) + 'p50'.padStart(8) + 'p95'.padStart(8) + 'p99'.padStart(8) + '  KB/lần');
    for (const [k, s] of stats) console.log('  ' + k.padEnd(26) + String(s.n).padStart(9) + (pct(s.t, 0.5).toFixed(0) + 'ms').padStart(8) + (pct(s.t, 0.95).toFixed(0) + 'ms').padStart(8) + (pct(s.t, 0.99).toFixed(0) + 'ms').padStart(8) + '  ' + (s.bytes / s.n / 1024).toFixed(1));
    if (errSample.size) console.log('\n  Lỗi:', Object.fromEntries(errSample));
    const p95 = pct(all, 0.95);
    console.log(`\n  ${errors === 0 && p95 < 500 ? '✔ ĐẠT' : '✘ CHƯA ĐẠT'}: không lỗi & 95% yêu cầu dưới 500ms\n`);
    process.exitCode = errors === 0 && p95 < 500 ? 0 : 1;
  } finally { srv.kill(); await sleep(200); fs.rmSync(DATA, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });
