'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const PMBASE = `http://127.0.0.1:${PORT + 1}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'dacopo-test-'));
let cookie = '';
let SALE = '';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function req(method, url, body, headers = {}) {
  const r = await fetch(BASE + url, {
    method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data, headers: r.headers };
}

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('Trang HTML & tệp tĩnh', async () => {
  for (const p of ['/', '/tim-phong', '/yeu-thich', '/lien-he', '/huong-dan', '/admin', '/quan-ly', '/gop-y', '/admin/src/pages/accounts.js', '/admin/src/pages/hr.js', '/admin/src/pages/hub.js', '/so-sanh', '/ban-do', '/admin/src/pages/assistant.js', '/admin/src/pages/reviews.js', '/admin/src/pages/content.js', '/sale/src/app.js', '/shared/css/style.css', '/web/src/app.js']) assert.equal((await req('GET', p)).status, 200, p);
  assert.equal((await req('GET', '/khong-ton-tai')).status, 404);
  assert.ok([403, 404].includes((await req('GET', '/..%2fserver.js')).status), 'chặn truy cập tệp ngoài thư mục public');
  assert.ok([403, 404].includes((await req('GET', '/uploads/..%2f..%2fserver.js')).status));
  const home = await req('GET', '/');
  assert.ok(!home.data.includes('{{'), 'đã thay thế biến mẫu');
});
test('Dữ liệu trang & tin mẫu', async () => {
  const s = await req('GET', '/api/site');
  assert.equal(s.data.settings.site_name, 'DACOPO');
  assert.equal(s.data.categories.length, 7);
  assert.equal(s.data.amenities.length, 16);
  const l = await req('GET', '/api/listings?limit=50');
  assert.equal(l.data.total, 8);
});
test('Tìm kiếm có dấu / không dấu / theo mã', async () => {
  for (const q of ['Bình Thạnh', 'binh thanh', 'Q1-001', 'căn hộ mini']) {
    const r = await req('GET', '/api/listings?q=' + encodeURIComponent(q));
    assert.ok(r.data.total >= 1, q);
  }
});
test('Bộ lọc giá, diện tích, danh mục, tiện ích, sắp xếp', async () => {
  const r = await req('GET', '/api/listings?minPrice=3000000&maxPrice=7000000&limit=50');
  assert.ok(r.data.items.every((x) => x.price >= 3e6 && x.price <= 7e6));
  const a = await req('GET', '/api/listings?minArea=40&limit=50');
  assert.ok(a.data.items.every((x) => x.area >= 40));
  const c = await req('GET', '/api/listings?category=can-ho-mini&limit=50');
  assert.ok(c.data.total >= 1 && c.data.items.every((x) => x.category === 'Căn hộ mini'));
  const am = await req('GET', '/api/listings?amenities=11,15&limit=50');
  assert.ok(am.data.items.every((x) => x.amenities.includes(11) && x.amenities.includes(15)));
  const s = await req('GET', '/api/listings?sort=price_asc&limit=50');
  const prices = s.data.items.map((x) => x.price);
  assert.deepEqual(prices, [...prices].sort((x, y) => x - y));
  const bad = await req('GET', '/api/listings?sort=DROP%20TABLE&page=-5&limit=99999');
  assert.equal(bad.status, 200, 'tham số xấu không gây lỗi');
});
test('Chi tiết tin + đếm lượt xem', async () => {
  const a = await req('GET', '/api/listings/phong-tro-moi-xay-1');
  assert.equal(a.status, 200);
  assert.ok(Array.isArray(a.data.listing.images));
  const v1 = a.data.listing.views;
  const b = await req('GET', '/api/listings/1');
  assert.equal(b.data.listing.views, v1 + 1, 'cùng IP chỉ tính 1 lượt / 30 phút');
  assert.equal((await req('GET', '/api/listings/99999')).status, 404);
});
test('Gửi yêu cầu xem phòng (lead) & kiểm tra hợp lệ', async () => {
  assert.equal((await req('POST', '/api/leads', { name: 'A', phone: '0909' })).status, 400);
  assert.equal((await req('POST', '/api/leads', { name: 'Nguyễn Văn A', phone: 'abc' })).status, 400);
  const ok = await req('POST', '/api/leads', { name: 'Nguyễn Văn A', phone: '0909 123 456', listing_id: 1, type: 'visit', visit_date: '2030-01-01', message: '<script>alert(1)</script>' });
  assert.equal(ok.status, 200);
  const bot = await req('POST', '/api/leads', { name: 'Bot', phone: '0909123456', website: 'spam' });
  assert.equal(bot.status, 200, 'bẫy bot trả về ok nhưng không lưu');
  const csrf = await req('POST', '/api/leads', { name: 'X Y', phone: '0909123456' }, { Origin: 'http://evil.example' });
  assert.equal(csrf.status, 403, 'chặn yêu cầu từ trang web lạ');
});
test('Bảo vệ trang quản trị', async () => {
  cookie = '';
  for (const [m, u] of [['GET', '/api/admin/stats'], ['GET', '/api/admin/listings'], ['POST', '/api/admin/listings'], ['DELETE', '/api/admin/listings/1'], ['GET', '/api/admin/backup']]) {
    assert.equal((await req(m, u, m === 'POST' ? {} : undefined)).status, 401, m + ' ' + u);
  }
  assert.equal((await req('POST', '/api/auth/login', { username: 'admin', password: 'sai' })).status, 401);
});
test('Đăng nhập & thống kê', async () => {
  const r = await req('POST', '/api/auth/login', { username: 'admin', password: 'admin123' });
  assert.equal(r.status, 200); assert.ok(cookie.startsWith('dacopo_sid='));
  assert.ok(r.data.default_password);
  const st = await req('GET', '/api/admin/stats');
  assert.equal(st.data.listings.total, 8);
  assert.equal(st.data.leads.new, 1, 'chỉ 1 lead thật (bot bị loại)');
});
let newId;
test('Tải ảnh lên + chặn tệp giả mạo', async () => {
  const up = await req('POST', '/api/admin/upload', { data: PNG, thumb: PNG });
  assert.equal(up.status, 200); assert.match(up.data.f, /\.png$/);
  assert.ok(fs.existsSync(path.join(DATA, 'uploads', up.data.f)));
  const fake = await req('POST', '/api/admin/upload', { data: 'data:image/png;base64,' + Buffer.from('<?php echo 1; ?>').toString('base64') });
  assert.equal(fake.status, 400);
  const svg = await req('POST', '/api/admin/upload', { data: 'data:image/svg+xml;base64,' + Buffer.from('<svg/>').toString('base64') });
  assert.equal(svg.status, 400);
  const c = await req('POST', '/api/admin/listings', {
    title: 'Phòng test tự động Quận 3', category_id: 1, price: 4200000, area: 22, address: '1 Võ Văn Tần', district: 'Quận 3', city: 'TP. Hồ Chí Minh',
    amenities: [1, 2], images: [{ f: up.data.f, t: up.data.t }, { f: '../../server.js' }], status: 'available', featured: true,
  });
  assert.equal(c.status, 200); newId = c.data.id;
  const g = await req('GET', '/api/admin/listings/' + newId);
  assert.equal(g.data.images.length, 1, 'đường dẫn ảnh không hợp lệ bị loại bỏ');
  assert.match(g.data.code, /^Q3-\d{3}$/, 'mã phòng tự tạo theo quận');
  assert.equal((await req('POST', '/api/admin/listings', { title: 'abc' })).status, 400);
  global.__img = up.data;
});
test('Sửa, đổi trạng thái, nhân bản, xoá tin + dọn ảnh', async () => {
  const g = (await req('GET', '/api/admin/listings/' + newId)).data;
  const u = await req('PUT', '/api/admin/listings/' + newId, { ...g, title: 'Phòng test đã sửa', images: [] });
  assert.equal(u.status, 200);
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(!fs.existsSync(path.join(DATA, 'uploads', global.__img.f)), 'ảnh bị gỡ đã được xoá khỏi ổ đĩa');
  await req('PATCH', '/api/admin/listings/' + newId, { status: 'hidden' });
  assert.equal((await req('GET', '/api/listings/' + newId)).status, 404, 'tin ẩn không hiện với khách');
  const d = await req('POST', `/api/admin/listings/1/duplicate`);
  assert.equal(d.status, 200);
  const dup = (await req('GET', '/api/admin/listings/' + d.data.id)).data;
  assert.equal(dup.status, 'hidden'); assert.equal(dup.images.length, 3);
  assert.equal((await req('DELETE', '/api/admin/listings/' + newId)).status, 200);
  assert.equal((await req('DELETE', '/api/admin/listings/' + d.data.id)).status, 200);
});
test('Danh mục, tiện ích, khách liên hệ, cài đặt', async () => {
  const c = await req('POST', '/api/admin/categories', { name: 'Căn hộ Studio', icon: 'home' });
  assert.equal(c.status, 200);
  assert.equal((await req('POST', '/api/admin/categories', { name: 'Căn hộ Studio' })).status, 400, 'trùng slug');
  assert.equal((await req('DELETE', '/api/admin/categories/1')).status, 400, 'không xoá danh mục đang có tin');
  assert.equal((await req('DELETE', '/api/admin/categories/' + c.data.id)).status, 200);
  const a = await req('POST', '/api/admin/amenities', { name: 'Khoá vân tay', icon: 'key' });
  assert.equal(a.status, 200);
  const leads = await req('GET', '/api/admin/leads');
  assert.equal(leads.data.total, 1);
  assert.equal((await req('PATCH', '/api/admin/leads/' + leads.data.items[0].id, { status: 'contacted', note: 'Đã gọi' })).status, 200);
  const csv = await req('GET', '/api/admin/export-leads.csv');
  assert.ok(String(csv.data).includes('Nguyễn Văn A'));
  await req('PUT', '/api/admin/settings', { hotline: '0911 222 333', site_name: 'DACOPO' });
  assert.equal((await req('GET', '/api/site')).data.settings.hotline, '0911 222 333');
  assert.match((await req('GET', '/api/site')).data.settings.promise_items, /Không phí ẩn/);
  await req('PUT', '/api/admin/settings', { promise_title: 'Cam kết *thật*', promise_items: 'Một | Hai\nBa' });
  const ps = (await req('GET', '/api/site')).data.settings;
  assert.equal(ps.promise_title, 'Cam kết *thật*'); assert.equal(ps.promise_items, 'Một | Hai\nBa');
  const sm = (await req('GET', '/api/listings?limit=1')).data.items[0];
  assert.ok('available_from' in sm && !('contact_phone' in sm));
  const bk = await req('GET', '/api/admin/backup');
  assert.ok(bk.data.listings.length >= 8);
});
test('Giỏ hàng: mã theo quận, sắp trống, xác nhận, nhập Excel, dự án', async () => {
  const all = await req('GET', '/api/admin/listings?all=1');
  assert.equal(all.status, 200); assert.ok(all.data.items.length >= 8); assert.equal(all.data.stale_days, 14);
  const bt = all.data.items.find((x) => x.district === 'Bình Thạnh');
  assert.match(bt.code, /^BT-\d{3}$/); assert.ok('owner_phone' in bt && 'commission' in bt && 'checked_at' in bt);
  const st = (await req('GET', '/api/admin/stats')).data.listings;
  assert.ok(st.soon >= 1 && st.stale >= 1, 'có số liệu sắp trống & cần kiểm tra');
  const soon = (await req('GET', '/api/listings?limit=50')).data.items.find((x) => x.status === 'soon');
  assert.ok(soon, 'phòng sắp trống vẫn hiện với khách');
  const stale = all.data.items.find((x) => (x.status === 'available' || x.status === 'soon') && Date.now() - new Date(x.checked_at) > 14 * 864e5);
  assert.equal((await req('PATCH', '/api/admin/listings/' + stale.id, { confirm: true })).status, 200);
  assert.equal((await req('GET', '/api/admin/stats')).data.listings.stale, st.stale - 1);
  assert.equal((await req('PATCH', '/api/admin/listings/999999', { confirm: true })).status, 404);
  assert.equal((await req('PATCH', '/api/admin/listings/' + bt.id, { status: 'soon', available_from: '2030-01-01' })).status, 200);
  assert.equal((await req('GET', '/api/admin/listings/' + bt.id)).data.available_from, '2030-01-01');
  const dupCode = await req('POST', '/api/admin/listings', { title: 'Phòng trùng mã', category_id: 1, price: 1e6, area: 10, address: 'x', district: 'Bình Thạnh', code: bt.code });
  assert.equal(dupCode.status, 400);
  const imp = await req('POST', '/api/admin/import', { rooms: [
    { code: 'tb-901', project: 'Dự án Test', price: 3500000, area: 20, address: '9 Cộng Hoà', district: 'Tân Bình', amenities: [1, 2], owner_phone: '0909000111' },
    { code: bt.code, price: 3333000, commission: '50%' },
  ] });
  assert.equal(imp.status, 200); assert.equal(imp.data.created, 1); assert.equal(imp.data.updated, 1);
  const after = (await req('GET', '/api/admin/listings?all=1')).data.items;
  const created = after.find((x) => x.code === 'TB-901');
  assert.ok(created && created.title.includes('20m²') && created.project === 'Dự án Test' && created.owner_phone === '0909000111');
  const upd = after.find((x) => x.id === bt.id);
  assert.equal(upd.price, 3333000); assert.equal(upd.commission, '50%'); assert.equal(upd.image_count, bt.image_count, 'giữ nguyên ảnh');
  assert.equal(upd.title, bt.title, 'giữ các ô không nhập');
  assert.equal((await req('POST', '/api/admin/import', { rooms: [] })).status, 400);
  const rn = await req('POST', '/api/admin/projects/rename', { from: 'Dự án Test', to: 'DACOPO Tân Bình' });
  assert.equal(rn.data.changed, 1);
  assert.equal((await req('GET', '/api/admin/listings/' + created.id)).data.project, 'DACOPO Tân Bình');
  await req('PUT', '/api/admin/settings', { post_hashtags: '#test', post_name: 'Linh' });
  assert.equal((await req('GET', '/api/admin/settings')).data.post_name, 'Linh');
  assert.ok(!('post_name' in (await req('GET', '/api/site')).data.settings));
  assert.equal((await req('DELETE', '/api/admin/listings/' + created.id)).status, 200);
});
test('Trang sale: tài khoản, phân quyền, hội nhóm, soạn bài khoá thông số', async () => {
  const admin = cookie;
  const as = async (c, ...a) => { const keep = cookie; cookie = c; try { return await req(...a); } finally { if (c === keep) {   } cookie = keep; } };
  assert.equal((await req('GET', '/sale')).status, 200);
  assert.equal((await req('POST', '/api/admin/staff', { username: 'Ab', password: '123456' })).status, 400);
  assert.equal((await req('POST', '/api/admin/staff', { username: 'sale.an', password: '123' })).status, 400);
  const st = await req('POST', '/api/admin/staff', { username: 'sale.an', password: 'sale123', display_name: 'An Sale', phone: '0909000111' });
  assert.equal(st.status, 200);
  assert.equal((await req('POST', '/api/admin/staff', { username: 'sale.an', password: 'sale123' })).status, 400, 'trùng tên');
  assert.equal((await req('POST', '/api/admin/groups', { name: 'X', url: 'https://example.com/groups/1' })).status, 400);
  const g = await req('POST', '/api/admin/groups', { name: 'Phòng trọ Bình Thạnh', url: 'https://www.facebook.com/groups/phongtrobinhthanh', area: 'Bình Thạnh' });
  assert.equal(g.status, 200);
  assert.equal((await req('POST', '/api/admin/groups', { name: 'Trùng', url: 'https://www.facebook.com/groups/phongtrobinhthanh' })).status, 400);
  await req('POST', '/api/admin/groups', { name: 'Nhóm tạm ẩn', url: 'https://www.facebook.com/groups/an', active: false });
  cookie = '';
  const lg = await req('POST', '/api/auth/login', { username: 'sale.an', password: 'sale123' });
  assert.equal(lg.status, 200); assert.equal(lg.data.user.role, 'sale');
  const sale = cookie;
  for (const [m, u] of [['GET', '/api/admin/stats'], ['GET', '/api/admin/listings'], ['PUT', '/api/admin/listings/1'], ['DELETE', '/api/admin/listings/1'], ['POST', '/api/admin/listings'], ['PUT', '/api/admin/settings'], ['GET', '/api/admin/staff']])
    assert.equal((await req(m, u, m === 'GET' || m === 'DELETE' ? undefined : { price: 1 })).status, 403, m + ' ' + u);
  const B = (await req('GET', '/api/sale/bootstrap')).data;
  assert.equal(B.user.username, 'sale.an');
  assert.ok(B.rooms.length > 0 && B.rooms.every((r) => ['available', 'soon'].includes(r.status)));
  for (const k of ['contact_phone', 'contact_name']) assert.ok(B.rooms.every((r) => !(k in r)), 'ẩn ' + k);
  for (const k of ['owner_name', 'owner_phone', 'note', 'commission', 'tier', 'tier_rank']) assert.ok(B.rooms.every((r) => k in r), 'có ' + k);
  assert.ok(B.rooms.some((r) => r.lat != null && r.geo_fuzzy === false), 'sale thấy vị trí chính xác');
  assert.ok(Array.isArray(B.projects) && B.tiers.exclusive.rank === 1);
  assert.equal(B.groups.length, 1, 'chỉ nhóm đang bật');
  const r1 = B.rooms[0], r2 = B.rooms[1];
  const sp = await req('POST', '/api/sale/specs', { listing_ids: [r1.id, r2.id] });
  assert.ok(sp.data.specs.includes(r1.code) && sp.data.specs.includes(r2.code) && sp.data.specs.includes('triệu'));
  for (const bad of ['Giá chỉ 3tr5', 'Phòng 25m2 rộng', 'Ở được 3 người', 'Giá 3.500.000đ', '2pn đẹp'])
    assert.equal((await req('POST', '/api/sale/posts', { listing_ids: [r1.id], intro: bad, outro: '' })).status, 400, bad);
  assert.equal((await req('POST', '/api/sale/posts', { listing_ids: [], intro: 'Hi' })).status, 400);
  const p = await req('POST', '/api/sale/posts', { listing_ids: [r1.id, r2.id, 999999], intro: '🔥 Phòng đẹp vừa trống', outro: 'Liên hệ An 0909000111', images: ['../../server.js', 'khong-co.jpg'], emoji: true });
  assert.equal(p.status, 200, JSON.stringify(p.data));
  assert.deepEqual(p.data.listing_ids, [r1.id, r2.id]);
  assert.deepEqual(p.data.images, [], 'chỉ ảnh của phòng đã chọn');
  assert.ok(p.data.content.startsWith('🔥 Phòng đẹp vừa trống') && p.data.content.includes(r1.code));
  const full = await as(admin, 'GET', '/api/admin/listings/' + r1.id);
  assert.equal((await as(admin, 'PUT', '/api/admin/listings/' + r1.id, { ...full.data, price: 7770000 })).status, 200);
  const posts = (await req('GET', '/api/sale/posts')).data;
  assert.ok(posts[0].specs.includes('7,77 triệu'), posts[0].specs);
  assert.equal((await req('POST', `/api/sale/posts/${p.data.id}/share`, { group_id: g.data.id, post_url: 'https://evil.com/x' })).status, 400);
  const sh = await req('POST', `/api/sale/posts/${p.data.id}/share`, { group_id: g.data.id, post_url: 'https://www.facebook.com/groups/phongtrobinhthanh/posts/123' });
  assert.equal(sh.status, 200); assert.equal(sh.data.shares.length, 1);
  assert.equal((await req('PATCH', '/api/sale/shares/' + sh.data.shares[0].id, { post_url: 'https://m.facebook.com/groups/x/posts/9' })).status, 200);
  assert.equal((await req('GET', '/api/sale/bootstrap')).data.stats.today, 1);
  const act = await as(admin, 'GET', '/api/admin/sale-activity');
  assert.equal(act.data[0].username, 'sale.an');
  const staff = await as(admin, 'GET', '/api/admin/staff');
  assert.equal(staff.data.find((u) => u.username === 'sale.an').shares, 1);
  assert.equal((await as(admin, 'PUT', '/api/admin/staff/' + st.data.id, { password: '12' })).status, 400);
  assert.equal((await as(admin, 'PUT', '/api/admin/staff/' + st.data.id, { active: false })).status, 200);
  assert.equal((await req('GET', '/api/sale/bootstrap')).status, 401);
  assert.equal((await req('POST', '/api/auth/login', { username: 'sale.an', password: 'sale123' })).status, 403);
  await as(admin, 'PUT', '/api/admin/staff/' + st.data.id, { active: true });
  cookie = '';
  await req('POST', '/api/auth/login', { username: 'sale.an', password: 'sale123' });
  assert.equal((await req('POST', '/api/sale/password', { current: 'sale123', next: 'sale456' })).status, 200);
  assert.equal((await req('DELETE', '/api/sale/posts/' + p.data.id)).status, 200);
  assert.equal((await req('GET', '/api/sale/posts')).data.length, 0);
  cookie = admin;
  assert.equal((await req('DELETE', '/api/admin/staff/' + st.data.id)).status, 200);
  assert.equal((await req('DELETE', '/api/admin/groups/' + g.data.id)).status, 200);
  assert.equal((await req('GET', '/api/admin/sale-activity')).data.length, 1, 'nhật ký vẫn giữ');
  void sale;
});
test('Uy tín: đánh giá thật, số phòng đã cho thuê, thông tin pháp lý', async () => {
  assert.equal((await req('POST', '/api/reviews', { name: 'B', phone: '0909123456', rating: 5, comment: 'Phòng rất đẹp, sạch sẽ' })).status, 400);
  assert.equal((await req('POST', '/api/reviews', { name: 'Trần B', phone: '0909123456', rating: 7, comment: 'Phòng rất đẹp, sạch sẽ' })).status, 400);
  assert.equal((await req('POST', '/api/reviews', { name: 'Trần B', phone: '0909123456', rating: 5, comment: 'ngắn' })).status, 400);
  assert.equal((await req('POST', '/api/reviews', { name: 'Trần B', phone: '0909.123.456', rating: 5, comment: 'Phòng rất đẹp, sạch sẽ, chủ nhà dễ thương', listing_id: 1 })).status, 200);
  assert.equal((await req('POST', '/api/reviews', { name: 'Lê C', phone: '0988777666', rating: 4, comment: 'Ổn trong tầm giá, hơi ồn buổi tối' })).status, 200);
  assert.equal((await req('POST', '/api/reviews', { name: 'Bot', phone: '0988777666', rating: 1, comment: 'spam spam spam spam', website: 'x' })).status, 200);
  let pub = await req('GET', '/api/reviews');
  assert.equal(pub.data.count, 0, 'chưa duyệt thì chưa hiện');
  const adm = await req('GET', '/api/admin/reviews');
  assert.equal(adm.data.counts.total, 2, 'bẫy bot không lưu');
  assert.equal((await req('GET', '/api/admin/stats')).data.reviews.pending, 2);
  const tb = adm.data.items.find((x) => x.name === 'Trần B'), lc = adm.data.items.find((x) => x.name === 'Lê C');
  assert.equal(tb.verified, true, 'SĐT trùng khách đã liên hệ -> đã xác minh');
  assert.equal(lc.verified, false);
  assert.equal((await req('PATCH', '/api/admin/reviews/' + tb.id, { status: 'approved', reply: 'Cảm ơn bạn!' })).status, 200);
  assert.equal((await req('PATCH', '/api/admin/reviews/' + lc.id, { status: 'approved' })).status, 200);
  pub = await req('GET', '/api/reviews');
  assert.equal(pub.data.count, 2); assert.equal(pub.data.avg, 4.5);
  assert.ok(pub.data.items.every((x) => x.phone === undefined), 'không trả SĐT ra ngoài');
  assert.equal(pub.data.items[0].reply, 'Cảm ơn bạn!');
  assert.equal((await req('GET', '/api/reviews?listing_id=1')).data.count, 1);
  assert.equal((await req('PATCH', '/api/admin/reviews/' + lc.id, { status: 'hidden' })).status, 200);
  assert.equal((await req('GET', '/api/site')).data.stats.reviews.count, 1);
  assert.equal((await req('DELETE', '/api/admin/reviews/' + lc.id)).status, 200);
  await req('PUT', '/api/admin/settings', { stat_rented_base: '120', company_name: 'Công ty TNHH DACOPO', tax_code: '0312345678' });
  const before = (await req('GET', '/api/site')).data;
  assert.equal(before.stats.rented_total, 120);
  assert.equal(before.settings.company_name, 'Công ty TNHH DACOPO');
  assert.equal(before.settings.stat_rented_base, undefined);
  const av = (await req('GET', '/api/listings?status=available&limit=1')).data.items[0];
  await req('PATCH', '/api/admin/listings/' + av.id, { status: 'rented' });
  await req('PATCH', '/api/admin/listings/' + av.id, { status: 'rented' });
  assert.equal((await req('GET', '/api/site')).data.stats.rented_total, 121);
  await req('PATCH', '/api/admin/listings/' + av.id, { status: 'available' });
  const bk = await req('GET', '/api/admin/backup');
  assert.ok(Array.isArray(bk.data.reviews) && Array.isArray(bk.data.rent_events));
});
test('Bản đồ, toạ độ & so sánh phòng', async () => {
  for (const p of ['/so-sanh', '/ban-do', '/shared/vendor/leaflet/leaflet.js', '/shared/vendor/leaflet/leaflet.css']) assert.equal((await req('GET', p)).status, 200, p);
  const m = await req('GET', '/api/map');
  assert.ok(m.data.items.length >= 6 && m.data.items.every((x) => typeof x.lat === 'number' && typeof x.lng === 'number'));
  assert.ok(m.data.items.some((x) => !x.geo_approx), 'tin mẫu có toạ độ thật');
  assert.ok(m.data.items.every((x) => x.owner_phone === undefined && x.contact_phone === undefined));
  const id = m.data.items[0].id;
  const cur = (await req('GET', '/api/admin/listings/' + id)).data;
  await req('PUT', '/api/admin/listings/' + id, { ...cur, lat: '10.81', lng: 'abc' });
  let l = (await req('GET', '/api/admin/listings/' + id)).data;
  assert.equal(l.lat_raw, '', 'toạ độ sai bị bỏ'); assert.equal(l.geo_approx, true);
  await req('PUT', '/api/admin/listings/' + id, { ...cur, lat: '10.8123', lng: '106.7012' });
  l = (await req('GET', '/api/admin/listings/' + id)).data;
  assert.equal(l.lat, 10.8123); assert.equal(l.geo_approx, false);
  const dist = (a, b) => { const R = 6371e3, t = Math.PI / 180; const h = Math.sin((b.lat - a.lat) * t / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin((b.lng - a.lng) * t / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  for (let i = 0; i < 40 && l.pub_src !== 'road'; i++) { await new Promise((r) => setTimeout(r, 100)); l = (await req('GET', '/api/admin/listings/' + id)).data; }
  assert.equal(l.pub_src, 'road', 'đã bám đường'); assert.ok(MOCK.osrm.length > 0 && MOCK.osrm.every((u) => /^\/osrm\/nearest\/v1\/driving\/[\d.]+,[\d.]+\?number=5$/.test(u)));
  const pub = (await req('GET', '/api/map')).data.items.find((x) => x.id === id);
  const d = dist({ lat: 10.8123, lng: 106.7012 }, pub);
  assert.ok(d >= 45 && d <= 110, 'lệch ' + Math.round(d) + 'm'); assert.equal(pub.geo_fuzzy, true);
  assert.equal(l.pub_lat, pub.lat); assert.equal(l.pub_dist, Math.round(d));
  const det = (await req('GET', '/api/listings/' + id)).data.listing;
  assert.equal(det.lat, pub.lat, 'chi tiết dùng cùng vị trí tương đối'); assert.notEqual(det.lat, 10.8123);
  assert.equal((await req('GET', '/api/map')).data.items.find((x) => x.id === id).lat, pub.lat, 'không đổi mỗi lần xem');
  assert.ok((await req('GET', '/api/listings?limit=60')).data.items.every((x) => x.lat == null || x.geo_approx || x.geo_fuzzy), 'không lộ toạ độ thật');
  await req('PUT', '/api/admin/listings/' + id, { ...cur, address: '123/4 Đường Mẫu', lat: '10.8123', lng: '106.7012' });
  assert.equal((await req('GET', '/api/listings/' + id)).data.listing.address, 'Đường Mẫu');
  assert.equal((await req('GET', '/api/admin/listings/' + id)).data.address, '123/4 Đường Mẫu');
  await req('PUT', '/api/admin/listings/' + id, { ...cur, lat: '10.79', lng: '106.70' });
  const moved = (await req('GET', '/api/map')).data.items.find((x) => x.id === id);
  const d2 = dist({ lat: 10.79, lng: 106.70 }, moved); assert.ok(d2 >= 45 && d2 <= 110, 'lệch ' + Math.round(d2) + 'm');
  const ids = m.data.items.slice(0, 3).map((x) => x.id).join(',');
  const c = await req('GET', '/api/listings?full=1&limit=3&ids=' + ids);
  assert.equal(c.data.items.length, 3);
  assert.ok(c.data.items.every((x) => 'electricity_price' in x && x.owner_phone === undefined));
});
test('Trợ lý AI nhập phòng: khoá API được giữ kín, lưu phòng theo tên danh mục', async () => {
  assert.equal((await req('GET', '/api/admin/assistant/status')).data.ai, false);
  const noKey = await req('POST', '/api/admin/assistant/parse', { files: [{ path: 'a.txt', text: 'Phòng 25m2 giá 3tr' }], images: [] });
  assert.equal(noKey.status, 400); assert.match(noKey.data.error, /khoá API/);
  await req('PUT', '/api/admin/settings', { ai_api_key: 'sk-ant-api03-abcdefghijklmnop-XYZ1' });
  const s = (await req('GET', '/api/admin/settings')).data;
  assert.ok(s.ai_api_key.includes('••') && !s.ai_api_key.includes('abcdefghijklmnop'), 'khoá bị che');
  await req('PUT', '/api/admin/settings', { ai_api_key: s.ai_api_key });
  assert.equal((await req('GET', '/api/admin/assistant/status')).data.ai, true);
  const site = JSON.stringify((await req('GET', '/api/site')).data);
  assert.ok(!site.includes('sk-ant'), 'khoá không lộ ra trang công khai');
  await req('PUT', '/api/admin/settings', { ai_api_key: '' });
  assert.equal((await req('GET', '/api/admin/assistant/status')).data.ai, false);
  const up = await req('POST', '/api/admin/upload', { data: PNG, thumb: PNG });
  const r = await req('POST', '/api/admin/assistant/commit', { status: 'hidden', on_duplicate: 'skip', rooms: [
    { code: 'vl-201', title: 'Studio ban công Văn Lang', category: 'căn hộ mini', price: 5200000, area: 30, district: 'Bình Thạnh', address: '45 Nguyễn Gia Trí',
      amenities: ['Máy lạnh', 'wifi miễn phí', 'Không có'], images: [{ f: up.data.f, t: up.data.t }], electricity_price: '3.800đ/kWh', bedrooms: 0, max_people: 0 },
    { code: 'VL-202', title: '', category: 'không rõ', price: 0, area: 22, district: 'Bình Thạnh' },
  ] });
  assert.equal(r.status, 200); assert.equal(r.data.created, 2);
  const a = (await req('GET', '/api/admin/listings/' + r.data.items[0].id)).data;
  assert.equal(a.code, 'VL-201'); assert.equal(a.category, 'Căn hộ mini'); assert.equal(a.status, 'hidden');
  assert.equal(a.images.length, 1); assert.ok(a.amenities.length >= 1); assert.equal(a.bedrooms, 1); assert.equal(a.max_people, 2);
  const b = (await req('GET', '/api/admin/listings/' + r.data.items[1].id)).data;
  assert.ok(b.title.length >= 5, 'tự đặt tiêu đề khi trống');
  const again = await req('POST', '/api/admin/assistant/commit', { rooms: [{ code: 'VL-201', price: 1 }] });
  assert.equal(again.data.skipped, 1);
  const upd = await req('POST', '/api/admin/assistant/commit', { on_duplicate: 'update', rooms: [{ code: 'VL-201', price: 5500000, images: [] }] });
  assert.equal(upd.data.updated, 1);
  const a2 = (await req('GET', '/api/admin/listings/' + a.id)).data;
  assert.equal(a2.price, 5500000); assert.equal(a2.area, 30, 'giữ thông tin cũ'); assert.equal(a2.images.length, 1, 'giữ ảnh cũ');
  assert.equal((await req('POST', '/api/admin/assistant/commit', { rooms: [] })).status, 400);
});

const http = require('node:http');
const MOCK = { calls: [], mode: 'ok', osrm: [] };
const mockSrv = http.createServer((rq, rs) => {
  if (rq.url.startsWith('/osrm/')) {
    MOCK.osrm.push(rq.url);
    const [lng, lat] = rq.url.split('/')[5].split('?')[0].split(',').map(Number);
    rs.writeHead(200, { 'content-type': 'application/json' });
    return rs.end(JSON.stringify({ code: 'Ok', waypoints: [{ location: [lng + 0.00001, lat], distance: 1.1, name: 'Đường Mẫu' }] }));
  }
  let body = ''; rq.on('data', (c) => (body += c)); rq.on('end', () => {
    const b = JSON.parse(body); MOCK.calls.push({ headers: rq.headers, body: b });
    if (b.fallbacks && MOCK.mode !== 'fallback-ok') { rs.writeHead(400, { 'content-type': 'application/json' }); return rs.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'fallbacks: Extra inputs are not permitted' } })); }
    rs.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (o) => rs.write(`event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`);
    ev({ type: 'message_start', message: { id: 'm', content: [] } });
    if (MOCK.mode === 'refusal') { ev({ type: 'message_delta', delta: { stop_reason: 'refusal' } }); ev({ type: 'message_stop' }); return rs.end(); }
    const isCompose = b.output_config?.format?.schema?.required?.includes('intro');
    const out = isCompose ? JSON.stringify({ intro: '🔥 Phòng xinh Bình Thạnh vừa trống', body: 'Phòng rộng 30m2 rất thoáng. Gần chợ, tiện đi lại.\nCó ban công đón nắng.', outro: 'Nhắn mình để xem phòng nhé!', note: 'Nên đăng buổi tối.' })
      : JSON.stringify({ message: 'Tìm thấy 1 phòng.', rooms: [{ code: 'P201', title: 'Studio ban công 30m²', category: 'Căn hộ mini', price: 5200000, area: 30, district: 'Bình Thạnh',
      images: ['P201/1.jpg', 'khong-ton-tai.jpg'], amenities: ['Máy lạnh'], warnings: [] }] });
    ev({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
    for (let i = 0; i < out.length; i += 17) ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: out.slice(i, i + 17) } });
    ev({ type: 'content_block_stop', index: 0 });
    ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }); ev({ type: 'message_stop' }); rs.end();
  });
});
test('Trợ lý AI: gọi Claude (giả lập) – đọc luồng, thử lại, từ chối', async () => {
  await req('PUT', '/api/admin/settings', { ai_api_key: 'sk-ant-test-key' });
  const r = await req('POST', '/api/admin/assistant/parse', { files: [{ path: 'bang-gia.txt', text: 'P201 studio 30m2 giá 5tr2 Bình Thạnh' }], images: ['P201/1.jpg'],
    pdfs: [{ path: 'gioi-thieu.pdf', data: 'JVBERi0xLjQK' }] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.rooms[0].code, 'P201');
  assert.deepEqual(r.data.rooms[0].images, ['P201/1.jpg'], 'bỏ ảnh không có trong thư mục');
  const [first, retry] = MOCK.calls.slice(-2);
  assert.equal(first.body.fallbacks, 'default'); assert.equal(first.headers['anthropic-beta'], 'server-side-fallback-2026-07-01');
  assert.equal(retry.body.fallbacks, undefined, 'gửi lại không kèm fallbacks');
  assert.equal(retry.headers['x-api-key'], 'sk-ant-test-key'); assert.equal(retry.headers['anthropic-version'], '2026-10-21');
  assert.equal(retry.body.model, 'claude-opus-5-5'); assert.equal(retry.body.output_config.format.type, 'json_schema');
  assert.equal(retry.body.messages[0].content[1].type, 'document', 'PDF gửi dạng document');
  MOCK.mode = 'refusal';
  const rf = await req('POST', '/api/admin/assistant/parse', { files: [{ path: 'a.txt', text: 'x' }], images: [] });
  assert.equal(rf.status, 422);
  MOCK.mode = 'fallback-ok';
  const ok2 = await req('POST', '/api/admin/assistant/parse', { files: [{ path: 'a.txt', text: 'x' }], images: [], draft: [{ code: 'P201' }], instruction: 'đổi giá' });
  assert.equal(ok2.status, 200);
  assert.match(MOCK.calls.at(-1).body.messages[0].content, /YÊU CẦU CHỈNH SỬA/);
  await req('PUT', '/api/admin/settings', { ai_api_key: '' });
});
test('Soạn bài sale: mở bài · thân bài · kết bài (mẫu & AI), chặn thông số', async () => {
  const admin = cookie;
  try {
  assert.equal((await req('POST', '/api/admin/staff', { username: 'sale.binh', password: 'sale123', display_name: 'An Sale', phone: '0909000111' })).status, 200);
  cookie = ''; await req('POST', '/api/auth/login', { username: 'sale.binh', password: 'sale123' }); const sale = cookie; SALE = sale;
  const B = (await req('GET', '/api/sale/bootstrap')).data;
  assert.equal(B.ai, false); assert.ok(B.samples >= 3, 'có bài mẫu ví dụ');
  assert.ok(B.tips.total >= 5 && B.tips.pinned.length >= 1 && B.tips.latest, 'có tips mặc định');
  const ids = B.rooms.slice(0, 2).map((r) => r.id);
  const SPEC = /\d[\d.,]*\s*(tr(?![\p{L}])|tr\d|triệu|trieu|củ|k(?![\p{L}])|đ(?![\p{L}])|đồng|vnđ|vnd|m2|m²|mét|người|ng(?![\p{L}])|pn(?![\p{L}])|phòng ngủ)/iu;
  const seen = new Set();
  for (const tone of ['friendly', 'pro', 'short', 'hot', 'student', 'family']) for (const one of [true, false]) {
    const r = await req('POST', '/api/sale/compose', { listing_ids: one ? ids.slice(0, 1) : ids, tone, mode: 'template' });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.mode, 'template');
    for (const k of ['intro', 'body', 'outro']) { assert.ok(r.data[k].trim(), k + ' ' + tone); assert.ok(!SPEC.test(r.data[k]), `${k} không chứa thông số: ${r.data[k]}`); }
    assert.match(r.data.outro, /An Sale – 0909000111/, 'liên hệ của chính sale');
    seen.add(r.data.intro);
  }
  assert.ok(seen.size >= 6, 'mỗi lần soạn ra bản khác nhau');
  const ne = await req('POST', '/api/sale/compose', { listing_ids: ids, emoji: false, platform: 'chotot' });
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(ne.data.intro + ne.data.body + ne.data.outro), 'tắt biểu tượng');
  assert.ok(!ne.data.outro.includes('#'), 'rao vặt không kèm hashtag');
  assert.equal((await req('POST', '/api/sale/compose', { listing_ids: ids, mode: 'ai' })).status, 400, 'chưa có khoá AI');
  assert.equal((await req('POST', '/api/sale/posts', { listing_ids: ids, intro: 'Mở', body: 'Phòng 25m2 rộng', outro: 'Kết' })).status, 400);
  const p = await req('POST', '/api/sale/posts', { listing_ids: ids, intro: 'MỞ BÀI', body: 'THÂN BÀI mô tả', outro: 'KẾT BÀI' });
  assert.equal(p.status, 200); assert.equal(p.data.body, 'THÂN BÀI mô tả');
  const c = p.data.content;
  assert.ok(c.indexOf('MỞ BÀI') < c.indexOf('THÂN BÀI') && c.indexOf('THÂN BÀI') < c.indexOf(B.rooms[0].code) && c.indexOf(B.rooms[0].code) < c.indexOf('KẾT BÀI'));
  cookie = admin; await req('PUT', '/api/admin/settings', { ai_api_key: 'sk-ant-test-key' });
  cookie = sale;
  assert.equal((await req('GET', '/api/sale/bootstrap')).data.ai, true);
  const ai = await req('POST', '/api/sale/compose', { listing_ids: ids, mode: 'ai', tone: 'hot', platform: 'facebook', instruction: 'nhấn mạnh ban công', previous: { intro: 'Bản cũ' } });
  assert.equal(ai.status, 200, JSON.stringify(ai.data));
  assert.equal(ai.data.mode, 'ai'); assert.equal(ai.data.removed, 1);
  assert.equal(ai.data.body, 'Gần chợ, tiện đi lại.\nCó ban công đón nắng.');
  assert.match(ai.data.outro, /^Nhắn mình để xem phòng nhé!\n📞 Liên hệ xem phòng: An Sale/);
  assert.equal(ai.data.note, 'Nên đăng buổi tối.');
  const call = MOCK.calls.at(-1).body; const msg = call.messages[0].content;
  assert.equal(call.output_config.effort, 'low'); assert.deepEqual(call.output_config.format.schema.required, ['intro', 'body', 'outro', 'note']);
  assert.match(msg, /<bai_mau so="1"/); assert.match(msg, /nhấn mạnh ban công/); assert.match(msg, /Bản trước/);
  for (const r of B.rooms.slice(0, 2)) assert.ok(!msg.includes(String(r.price)) && !msg.includes(r.price.toLocaleString('vi-VN')), 'không gửi giá cho AI');
  assert.match(call.system, /TUYỆT ĐỐI không ghi con số/);
  cookie = admin; await req('PUT', '/api/admin/settings', { ai_api_key: '' }); cookie = sale;
  for (const [m, u] of [['GET', '/api/admin/tips'], ['POST', '/api/admin/tips'], ['GET', '/api/admin/post-samples'], ['POST', '/api/admin/post-samples']])
    assert.equal((await req(m, u, m === 'POST' ? { title: 'x', content: 'x'.repeat(40) } : undefined)).status, 403, m + ' ' + u);
  } finally { cookie = admin; }
});
test('Tips đăng bài: admin soạn kèm ảnh, chia sẻ cho sale; thư viện bài mẫu', async () => {
  const admin = cookie;
  const up = await req('POST', '/api/admin/upload', { data: PNG });
  assert.equal((await req('POST', '/api/admin/tips', { title: '' })).status, 400);
  const t = await req('POST', '/api/admin/tips', { title: 'Cách đăng TikTok', platform: 'TikTok', content: '- Bước 1\n- Bước 2', pinned: true,
    images: [{ f: up.data.f, t: up.data.t, caption: 'Bước 1 – mở app' }, { f: 'khong-ton-tai.webp' }, { f: '../server.js' }] });
  assert.equal(t.status, 200);
  assert.equal(t.data.images.length, 1, 'chỉ nhận ảnh đã tải lên'); assert.equal(t.data.images[0].caption, 'Bước 1 – mở app');
  const draft = await req('POST', '/api/admin/tips', { title: 'Bản nháp', content: 'x', published: false });
  cookie = ''; await req('POST', '/api/auth/login', { username: 'sale.binh', password: 'sale123' });
  const st = await req('GET', '/api/sale/tips');
  cookie = admin;
  assert.ok(st.data.some((x) => x.id === t.data.id) && !st.data.some((x) => x.id === draft.data.id), 'sale chỉ thấy tip đã chia sẻ');
  assert.equal(st.data[0].pinned, true, 'tip quan trọng lên đầu');
  assert.ok(st.data.find((x) => x.id === t.data.id).images[0].url.startsWith('/uploads/'));
  const all = await req('GET', '/api/admin/tips');
  assert.ok(all.data.items.length >= 9 && all.data.platforms.includes('Zalo'));
  const ed = await req('PUT', '/api/admin/tips/' + t.data.id, { ...t.data, title: 'Cách đăng TikTok (mới)' });
  assert.equal(ed.data.title, 'Cách đăng TikTok (mới)'); assert.equal(ed.data.images.length, 1);
  const file = path.join(DATA, 'uploads', up.data.f);
  assert.ok(fs.existsSync(file));
  assert.equal((await req('DELETE', '/api/admin/tips/' + t.data.id)).status, 200);
  assert.ok(!fs.existsSync(file), 'xoá tip thì xoá luôn ảnh');
  await req('DELETE', '/api/admin/tips/' + draft.data.id);
  assert.equal((await req('POST', '/api/admin/post-samples', { content: 'ngắn' })).status, 400);
  const n0 = (await req('GET', '/api/admin/post-samples')).data.length;
  const add = await req('POST', '/api/admin/post-samples', { platform: 'Facebook', source: 'Nhóm A', items: [{ content: '🔥 Phòng đẹp quận 3 vừa trống, ai cần nhắn mình nha mọi người' }, { content: '📢 Cập nhật phòng trống tuần này khu Phú Nhuận, hình thật' }] });
  assert.equal(add.data.added, 2);
  const list = (await req('GET', '/api/admin/post-samples')).data;
  assert.equal(list.length, n0 + 2); assert.equal(list[0].source, 'Nhóm A');
  const off = await req('PUT', '/api/admin/post-samples/' + list[0].id, { ...list[0], active: false });
  assert.equal(off.data.active, false);
  assert.equal((await req('DELETE', '/api/admin/post-samples/' + list[0].id)).status, 200);
  const bk = await req('GET', '/api/admin/backup');
  assert.ok(Array.isArray(bk.data.tips) && Array.isArray(bk.data.post_samples), 'sao lưu gồm tips & bài mẫu');
});
test('Video phòng: nhiều link TikTok / YouTube / Facebook / Drive', async () => {
  const video_url = 'https://www.tiktok.com/@dacopo/video/7301234567890123456?lang=vi\nxem thêm youtu.be/dQw4w9WgXcQ\nhttps://www.youtube.com/shorts/aBcDeFgHiJk https://youtu.be/dQw4w9WgXcQ\nhttps://www.facebook.com/reel/1234567\nhttps://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view\nhttps://example.com/7.mp4';
  const c = await req('POST', '/api/admin/listings', { title: 'Phòng có video', category_id: 1, price: 3e6, area: 20, address: '7 Video', district: 'Quận 5', status: 'available', video_url });
  assert.equal(c.status, 200);
  const d = (await req('GET', '/api/listings/' + c.data.id)).data.listing;
  assert.equal(d.videos.length, 5, 'bỏ chữ thường, bỏ trùng, tối đa 5');
  assert.deepEqual(d.videos.map((v) => v.kind), ['tiktok', 'youtube', 'youtube', 'facebook', 'drive']);
  assert.equal(d.videos[0].embed, 'https://www.tiktok.com/player/v1/7301234567890123456?description=0&music_info=0&rel=0');
  assert.equal(d.videos[1].embed, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');
  assert.ok(d.videos[2].vertical && d.videos[3].vertical && !d.videos[1].vertical);
  assert.match(d.videos[4].embed, /drive\.google\.com\/file\/d\/1AbCdEfGhIjKlMnOp\/preview/);
  const list = (await req('GET', '/api/listings?q=' + encodeURIComponent('Phòng có video'))).data.items.find((x) => x.id === c.data.id);
  assert.equal(list.video_count, 5);
  assert.match((await req('GET', '/phong/' + d.slug)).headers.get('content-security-policy'), /frame-src[^;]*www\.tiktok\.com[^;]*youtube-nocookie/);
  const sale = await fetch(BASE + '/api/sale/specs', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ listing_ids: [c.data.id] }) }).then((r) => r.json());
  assert.match(sale.specs, /🎬 Video: https:\/\/www\.tiktok\.com\/@dacopo\/video\/7301234567890123456\?lang=vi https:\/\/youtu\.be\/dQw4w9WgXcQ/);
  await req('PUT', '/api/admin/listings/' + c.data.id, { ...d, category_id: 1, video_url: '' });
  assert.equal((await req('GET', '/api/listings/' + c.data.id)).data.listing.videos.length, 0);
  await req('DELETE', '/api/admin/listings/' + c.data.id);
});
test('Dự án / toà nhà: thông tin chung, thêm nhiều phòng, áp xuống phòng, xoá', async () => {
  const up = (await req('POST', '/api/admin/upload', { data: PNG, thumb: PNG })).data;
  const info = { address: '68 Đặng Thuỳ Trâm', ward: 'Phường 13', district: 'Bình Thạnh', owner_name: 'Chị Mai', owner_phone: '0912345678', commission: '50%',
    electricity_price: '3.500đ/kWh', parking_fee: 'Miễn phí', price: 4200000, area: 28, amenities: [1, 2], category_id: 1, lat: 10.8205, lng: 106.6972, note: 'Chìa khoá ở bảo vệ',
    images: [{ f: up.f, t: up.t }, { f: 'khong-co.jpg' }], description: 'Mô tả chung' };
  const c = await req('POST', '/api/admin/projects/save', { name: 'Toà Kiểm Thử', info });
  assert.equal(c.status, 200);
  assert.equal(c.data.project.total, 0, 'dự án mới chưa có phòng');
  assert.equal(c.data.project.info.images.length, 1, 'bỏ ảnh không tồn tại');
  assert.equal((await req('POST', '/api/admin/projects/save', { name: 'Toà Kiểm Thử', info })).status, 409, 'trùng tên');
  assert.equal((await req('POST', '/api/admin/projects/save', { name: 'X' })).status, 400);
  const bad = await req('POST', '/api/admin/projects/rooms', { project: 'Toà Kiểm Thử', rooms: [{ code: 'tkt-101', price: 0, area: 0 }, { code: 'TKT-101' }] });
  assert.equal(bad.status, 400); assert.match(bad.data.error, /lặp/);
  const r = await req('POST', '/api/admin/projects/rooms', { project: 'Toà Kiểm Thử', images: true, rooms: [
    { code: 'tkt-101', floor: '1', price: 4500000, area: 25, status: 'available' }, { code: 'TKT-102', floor: '1', status: 'soon', title: 'Có ban công lớn' }, { code: '', floor: '', price: 0, area: 0 }] });
  assert.equal(r.status, 200); assert.equal(r.data.created, 2, 'bỏ dòng trống');
  const all = (await req('GET', '/api/admin/listings?all=1')).data.items.filter((x) => x.project === 'Toà Kiểm Thử');
  const a = all.find((x) => x.code === 'TKT-101'), b = all.find((x) => x.code === 'TKT-102');
  assert.ok(a && b);
  assert.equal(a.price, 4500000); assert.equal(b.price, 4200000, 'kế thừa giá mặc định'); assert.equal(b.area, 28);
  assert.equal(a.owner_phone, '0912345678'); assert.equal(a.district, 'Bình Thạnh'); assert.equal(a.floor, 'Tầng 1'); assert.equal(a.parking_fee, 'Miễn phí');
  assert.deepEqual(a.amenities, [1, 2]); assert.equal(a.lat, 10.8205); assert.equal(a.images.length, 1); assert.notEqual(a.images[0].f, up.f, 'ảnh chung được sao bản riêng');
  assert.match(a.title, /25m² tầng 1 – Toà Kiểm Thử/); assert.equal(b.title, 'Có ban công lớn'); assert.equal(b.status, 'soon'); assert.equal(a.note, 'Chìa khoá ở bảo vệ');
  assert.equal((await req('POST', '/api/admin/projects/rooms', { project: 'Toà Kiểm Thử', rooms: [{ code: 'TKT-101', price: 1e6, area: 10 }] })).status, 400, 'mã đã có');
  assert.equal((await req('POST', '/api/admin/projects/rooms', { project: 'Không Có', rooms: [{ price: 1e6, area: 10 }] })).status, 404);
  const cp = (await req('POST', '/api/admin/projects/copy-images', { name: 'Toà Kiểm Thử' })).data.images;
  assert.equal(cp.length, 1); assert.ok(fs.existsSync(path.join(DATA, 'uploads', cp[0].f)));
  const e = await req('POST', '/api/admin/projects/save', { name: 'Toà Kiểm Thử 2', original: 'Toà Kiểm Thử', apply: true, info: { ...info, owner_phone: '0988111222', commission: '60%' } });
  assert.equal(e.status, 200); assert.equal(e.data.changed, 2); assert.equal(e.data.applied, 2);
  const a2 = (await req('GET', '/api/admin/listings/' + a.id)).data;
  assert.equal(a2.project, 'Toà Kiểm Thử 2'); assert.equal(a2.owner_phone, '0988111222'); assert.equal(a2.commission, '60%'); assert.equal(a2.price, 4500000);
  assert.equal((await req('POST', '/api/admin/projects/tier', { name: 'Toà Kiểm Thử 2', tier: 'featured' })).status, 200);
  const pi = (await req('GET', '/api/admin/projects')).data.items.find((p) => p.name === 'Toà Kiểm Thử 2');
  assert.equal(pi.tier, 'featured'); assert.equal(pi.info.owner_phone, '0988111222'); assert.equal(pi.total, 2);
  const boot = await req('GET', '/api/site');
  assert.ok(!JSON.stringify(boot.data).includes('0988111222'));
  assert.equal((await req('POST', '/api/admin/projects/delete', { name: 'Toà Kiểm Thử 2' })).status, 400);
  const d = await req('POST', '/api/admin/projects/delete', { name: 'Toà Kiểm Thử 2', rooms: 'detach' });
  assert.equal(d.data.detached, 2);
  assert.equal((await req('GET', '/api/admin/listings/' + a.id)).data.project, '');
  assert.ok(!(await req('GET', '/api/admin/projects')).data.items.some((p) => p.name === 'Toà Kiểm Thử 2'));
  for (const x of [a, b]) await req('DELETE', '/api/admin/listings/' + x.id);
});
test('Nhắc hỏi chủ nhà: dự án im lặng quá 7 ngày → nhắc 1 lần', async () => {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(path.join(DATA, 'dacopo.db')); db.exec('PRAGMA busy_timeout = 5000');
  const mk = async (title, project, owner_phone) => (await req('POST', '/api/admin/listings', { title, category_id: 1, price: 3e6, area: 20, address: '9 Nhắc Nhở', district: 'Quận 3', status: 'available', project, owner_name: 'Cô Lan', owner_phone })).data.id;
  const a1 = await mk('Phòng A1', 'Nhà Nhắc A', '0911000111'), a2 = await mk('Phòng A2', 'Nhà Nhắc A', '0911000111');
  const b1 = await mk('Phòng B1', 'Nhà Nhắc B', '0911000222');
  const lone = await mk('Phòng lẻ', '', '0911 000 333');
  const age = (ids, days) => { const t = new Date(Date.now() - days * 864e5).toISOString(); for (const id of ids) db.prepare('UPDATE listings SET updated_at = ?, checked_at = ? WHERE id = ?').run(t, t, id); };
  age([a1, a2, lone], 10);
  let r = await req('GET', '/api/admin/reminders');
  assert.equal(r.status, 200);
  const mine = () => r.data.items.filter((x) => ['Nhà Nhắc A', 'Nhà Nhắc B'].includes(x.label) || x.rooms.some((y) => y.id === lone));
  assert.deepEqual(mine().map((x) => x.label).sort(), ['Chủ nhà Cô Lan', 'Nhà Nhắc A'], 'B mới cập nhật → không nhắc');
  const A = mine().find((x) => x.label === 'Nhà Nhắc A');
  assert.equal(A.rooms.length, 2); assert.equal(A.owners[0].phone, '0911000111'); assert.ok(A.quiet_days >= 10);
  assert.ok((await req('GET', '/api/admin/stats')).data.reminders >= 2);
  r = await req('GET', '/api/admin/reminders');
  assert.equal(mine().length, 2, 'không tạo trùng');
  await req('PATCH', '/api/admin/listings/' + a1, { confirm: true });
  r = await req('GET', '/api/admin/reminders');
  const A2 = mine().find((x) => x.label === 'Nhà Nhắc A');
  assert.ok(A2 && A2.rooms.find((x) => x.id === a1).fresh && !A2.rooms.find((x) => x.id === a2).fresh);
  await req('PATCH', '/api/admin/listings/' + a2, { status: 'rented' });
  r = await req('GET', '/api/admin/reminders');
  assert.ok(!mine().some((x) => x.label === 'Nhà Nhắc A'), 'đủ phòng đã xử lý → tự xong');
  assert.ok(r.data.history.some((h) => h.label === 'Nhà Nhắc A' && h.status === 'done'));
  const O = mine()[0];
  assert.equal((await req('PATCH', '/api/admin/reminders/' + O.id, { action: 'dismiss' })).status, 200);
  r = await req('GET', '/api/admin/reminders');
  assert.equal(mine().length, 0, 'chỉ nhắc 1 lần');
  age([a1], 8);
  r = await req('GET', '/api/admin/reminders');
  const A3 = mine().find((x) => x.label === 'Nhà Nhắc A');
  assert.ok(A3 && A3.id !== A.id);
  assert.equal((await req('PATCH', '/api/admin/reminders/' + A3.id, { action: 'snooze', days: 1 })).status, 200);
  r = await req('GET', '/api/admin/reminders');
  assert.equal(mine().find((x) => x.label === 'Nhà Nhắc A').status, 'snoozed');
  const cf = await req('PATCH', '/api/admin/reminders/' + A3.id, { action: 'confirm_all' });
  assert.equal(cf.data.confirmed, 1);
  r = await req('GET', '/api/admin/reminders');
  assert.equal(mine().length, 0);
  assert.equal((await req('PATCH', '/api/admin/reminders/' + A3.id, { action: 'xyz' })).status, 400);
  assert.equal((await req('PUT', '/api/admin/settings', { remind_days: '5' })).status, 200);
  assert.equal((await req('GET', '/api/admin/reminders')).data.days, 5);
  assert.ok(!Object.keys((await req('GET', '/api/site')).data.settings).some((k) => k.startsWith('remind_')));
  await req('PUT', '/api/admin/settings', { remind_days: '7' });
  db.close();
  for (const id of [a1, a2, b1, lone]) await req('DELETE', '/api/admin/listings/' + id);
});
test('Phân cấp dự án: độc quyền (đếm ngược), hoa hồng cao, nổi bật, duy trì', async () => {
  const admin = cookie;
  const all = (await req('GET', '/api/admin/listings?all=1')).data;
  const open = all.items.filter((x) => ['available', 'soon'].includes(x.status));
  const [a, b, c] = open;
  for (const [r, p] of [[a, 'Toà Độc Quyền'], [b, 'Toà Hoa Hồng'], [c, 'Toà Duy Trì']]) await req('PUT', '/api/admin/listings/' + r.id, { ...(await req('GET', '/api/admin/listings/' + r.id)).data, project: p });
  const iso = (d) => new Date(Date.now() + 7 * 36e5 + d * 864e5).toISOString().slice(0, 10);
  assert.equal((await req('POST', '/api/admin/projects/tier', { name: 'Không có', tier: 'featured' })).status, 404);
  assert.equal((await req('POST', '/api/admin/projects/tier', { name: 'Toà Độc Quyền', tier: 'exclusive' })).status, 400, 'độc quyền cần ngày hết hạn');
  assert.equal((await req('POST', '/api/admin/projects/tier', { name: 'Toà Độc Quyền', tier: 'exclusive', exclusive_from: iso(5), exclusive_until: iso(1) })).status, 400);
  const x = await req('POST', '/api/admin/projects/tier', { name: 'Toà Độc Quyền', tier: 'exclusive', exclusive_from: iso(-20), exclusive_until: iso(5), note: 'Ưu tiên khách đi làm' });
  assert.equal(x.status, 200); assert.equal(x.data.project.days_left, 5); assert.equal(x.data.project.ending, true); assert.equal(x.data.project.available + x.data.project.soon, 1);
  await req('POST', '/api/admin/projects/tier', { name: 'Toà Hoa Hồng', tier: 'commission' });
  const P = (await req('GET', '/api/admin/projects')).data;
  assert.deepEqual(P.items.slice(0, 2).map((p) => p.name), ['Toà Độc Quyền', 'Toà Hoa Hồng'], 'xếp theo cấp');
  assert.equal(P.items.find((p) => p.name === 'Toà Duy Trì').tier, 'maintain');
  assert.equal((await req('GET', '/api/admin/stats')).data.exclusive[0].name, 'Toà Độc Quyền', 'nhắc sắp hết độc quyền');
  cookie = SALE;
  const B = (await req('GET', '/api/sale/bootstrap')).data;
  assert.equal(B.rooms[0].project, 'Toà Độc Quyền'); assert.equal(B.rooms[0].tier, 'exclusive');
  assert.equal(B.rooms[1].tier, 'commission');
  const xp = B.projects.find((p) => p.name === 'Toà Độc Quyền');
  assert.equal(xp.days_left, 5); assert.equal(xp.note, 'Ưu tiên khách đi làm'); assert.ok(!('set_tier' in xp));
  const ra = B.rooms.find((r) => r.id === a.id);
  assert.ok('owner_phone' in ra && 'note' in ra && ra.address === a.address);
  assert.equal((await req('POST', '/api/admin/projects/tier', { name: 'Toà Duy Trì', tier: 'exclusive', exclusive_until: iso(9) })).status, 403);
  assert.equal((await req('PUT', '/api/admin/listings/' + a.id, { price: 1 })).status, 403, 'sale không sửa phòng');
  cookie = admin;
  await req('POST', '/api/admin/projects/tier', { name: 'Toà Độc Quyền', tier: 'exclusive', exclusive_until: iso(-2) });
  const ex = (await req('GET', '/api/admin/projects')).data.items.find((p) => p.name === 'Toà Độc Quyền');
  assert.equal(ex.expired, true); assert.equal(ex.tier, 'maintain'); assert.equal(ex.set_tier, 'exclusive'); assert.equal(ex.expired_days, 2);
  cookie = SALE; assert.equal((await req('GET', '/api/sale/bootstrap')).data.rooms.find((r) => r.id === a.id).tier, 'maintain'); cookie = admin;
  await req('POST', '/api/admin/projects/rename', { from: 'Toà Hoa Hồng', to: 'Toà HH Mới' });
  assert.equal((await req('GET', '/api/admin/projects')).data.items.find((p) => p.name === 'Toà HH Mới').tier, 'commission');
  for (const r of [a, b, c]) await req('PUT', '/api/admin/listings/' + r.id, { ...(await req('GET', '/api/admin/listings/' + r.id)).data, project: r.project });
});
test('Nhiều tài khoản admin & chốt an toàn', async () => {
  const admin = cookie;
  const list0 = (await req('GET', '/api/admin/staff')).data;
  const me = list0.find((u) => u.me); assert.equal(me.role, 'admin');
  const a2 = await req('POST', '/api/admin/staff', { username: 'quanly.binh', password: 'binh123', display_name: 'Bình QL', role: 'admin' });
  assert.equal(a2.status, 200);
  assert.equal((await req('PUT', '/api/admin/staff/' + me.id, { active: false })).status, 400);
  assert.equal((await req('PUT', '/api/admin/staff/' + me.id, { role: 'sale' })).status, 400);
  assert.equal((await req('DELETE', '/api/admin/staff/' + me.id)).status, 400);
  cookie = '';
  const lg = await req('POST', '/api/auth/login', { username: 'quanly.binh', password: 'binh123' });
  assert.equal(lg.data.user.role, 'admin');
  assert.equal((await req('GET', '/api/admin/stats')).status, 200);
  assert.equal((await req('PUT', '/api/admin/staff/' + me.id, { active: false })).status, 200, 'admin khác khoá được');
  assert.equal((await req('PUT', '/api/admin/staff/' + me.id, { active: true })).status, 200);
  const a2b = cookie; cookie = '';
  assert.equal((await req('POST', '/api/auth/login', { username: 'admin', password: 'admin123' })).status, 200, 'mở khoá -> đăng nhập lại được');
  const admin2 = cookie;
  assert.equal((await req('PUT', '/api/admin/staff/' + a2.data.id, { role: 'sale' })).status, 200);
  cookie = a2b; assert.equal((await req('GET', '/api/admin/stats')).status, 401, 'đổi quyền -> phiên cũ bị thu hồi');
  cookie = ''; assert.equal((await req('POST', '/api/auth/login', { username: 'quanly.binh', password: 'binh123' })).status, 200);
  assert.ok(cookie.startsWith('dacopo_sale='), 'tài khoản sale nhận cookie riêng của trang sale');
  assert.equal((await req('GET', '/api/admin/stats')).status, 403); assert.equal((await req('GET', '/api/sale/bootstrap')).status, 200);
  cookie = admin2; void admin;
  assert.equal((await req('DELETE', '/api/admin/staff/' + a2.data.id)).status, 200);
  assert.equal((await req('GET', '/api/admin/stats')).status, 200);
});
async function raw(method, url, body, { ck = '', app = '', base = '', redirect = 'follow' } = {}) {
  const r = await fetch((base || (app === 'pm' ? PMBASE : BASE)) + url, { method, redirect, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(ck ? { Cookie: ck } : {}), ...(app ? { 'X-Dacopo-App': app } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data, setCookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
test('Tách phiên đăng nhập theo trang (admin / quản lý dự án / sale) – tài khoản sale không chiếm trang admin', async () => {
  const admin = cookie;
  assert.equal((await req('POST', '/api/admin/staff', { username: 'sale.tach', password: 'tach123', display_name: 'Sale Tách', role: 'sale' })).status, 200);
  const wrong = await raw('POST', '/api/auth/login', { username: 'sale.tach', password: 'tach123' }, { app: 'admin' });
  assert.equal(wrong.status, 403); assert.equal(wrong.data.code, 'wrong_app'); assert.match(wrong.data.error, /\/sale/); assert.equal(wrong.setCookie, '');
  const ok = await raw('POST', '/api/auth/login', { username: 'sale.tach', password: 'tach123' }, { app: 'sale' });
  assert.equal(ok.status, 200); assert.ok(ok.setCookie.startsWith('dacopo_sale='));
  const both = admin + '; ' + ok.setCookie;
  assert.equal((await raw('GET', '/api/auth/me', null, { ck: both, app: 'admin' })).data.user.role, 'admin');
  assert.equal((await raw('GET', '/api/auth/me', null, { ck: both, app: 'sale' })).data.user.username, 'sale.tach');
  assert.equal((await raw('GET', '/api/admin/stats', null, { ck: both, app: 'admin' })).status, 200);
  assert.equal((await raw('GET', '/api/auth/me', null, { ck: ok.setCookie, app: 'admin' })).status, 401);
  const out = await raw('POST', '/api/auth/logout', null, { ck: both, app: 'sale' });
  assert.ok(out.setCookie.startsWith('dacopo_sale='));
  assert.equal((await raw('GET', '/api/auth/me', null, { ck: ok.setCookie, app: 'sale' })).status, 401);
  assert.equal((await raw('GET', '/api/auth/me', null, { ck: admin, app: 'admin' })).status, 200);
  assert.equal((await raw('POST', '/api/auth/handoff', null, { ck: admin, app: 'pm' })).status, 401);
  const code = (await raw('POST', '/api/auth/handoff-token', null, { ck: admin, app: 'admin' })).data.token;
  const ho = await raw('POST', '/api/auth/handoff', { token: code }, { app: 'pm' });
  assert.equal(ho.status, 200); assert.ok(ho.setCookie.startsWith('dacopo_pm='));
  assert.equal((await raw('GET', '/api/admin/listings', null, { ck: ho.setCookie, app: 'pm' })).status, 200);
  assert.equal((await raw('POST', '/api/auth/handoff', null, { ck: ok.setCookie.replace('dacopo_sale', 'dacopo_sid'), app: 'pm' })).status, 401);
  const adm2 = await raw('POST', '/api/auth/login', { username: 'admin', password: 'admin123' }, { app: 'sale' });
  assert.equal(adm2.status, 200); assert.ok(adm2.setCookie.startsWith('dacopo_sale='));
});
test('Quyền Quản lý dự án, tài khoản chi tiết (buộc đổi mật khẩu, thu hồi phiên, lịch sử, tạm ngừng trang)', async () => {
  const c = await req('POST', '/api/admin/staff', { username: 'ql.duan', password: 'quanly123', display_name: 'QL Dự Án', role: 'manager', email: 'ql@vd.vn', must_change_pw: true });
  assert.equal(c.status, 200); assert.equal(c.data.login_url, PMBASE + '/');
  assert.equal((await req('POST', '/api/admin/staff', { username: 'x.y', password: 'x.y', role: 'sale' })).status, 400, 'mật khẩu trùng tên đăng nhập');
  assert.equal((await req('POST', '/api/admin/staff', { username: 'Bad Name', password: 'abc12345' })).status, 400);
  assert.equal((await raw('POST', '/api/auth/login', { username: 'ql.duan', password: 'quanly123' }, { app: 'admin' })).data.code, 'wrong_app');
  const lg = await raw('POST', '/api/auth/login', { username: 'ql.duan', password: 'quanly123' }, { app: 'pm' });
  assert.equal(lg.status, 200); assert.ok(lg.setCookie.startsWith('dacopo_pm=')); assert.equal(lg.data.user.must_change_pw, true);
  const pm = { ck: lg.setCookie, app: 'pm' };
  assert.equal((await raw('GET', '/api/admin/listings', null, pm)).data.code, 'must_change_pw');
  assert.equal((await raw('GET', '/api/auth/me', null, pm)).status, 200);
  assert.equal((await raw('POST', '/api/auth/password', { current: 'quanly123', next: 'quanly123' }, pm)).status, 400, 'mật khẩu mới phải khác');
  assert.equal((await raw('POST', '/api/auth/password', { current: 'quanly123', next: 'QuanLy@2026' }, pm)).status, 200);
  for (const u of ['/api/admin/listings', '/api/admin/stats', '/api/admin/projects', '/api/admin/groups', '/api/admin/reminders', '/api/admin/categories', '/api/admin/tips', '/api/admin/settings']) assert.equal((await raw('GET', u, null, pm)).status, 200, u);
  assert.equal((await raw('POST', '/api/admin/security/2fa/setup', null, pm)).status, 200, 'tự bật 2 lớp cho mình');
  for (const u of ['/api/admin/leads', '/api/admin/staff', '/api/admin/hr', '/api/admin/security', '/api/admin/complaints', '/api/admin/reviews', '/api/admin/pages', '/api/admin/backup', '/api/admin/export-leads.csv']) assert.equal((await raw('GET', u, null, pm)).status, 404, u);
  assert.equal((await raw('POST', '/api/admin/categories', { name: 'Thử' }, pm)).status, 404);
  await raw('PUT', '/api/admin/settings', { site_name: 'Bị đổi', post_name: 'Ms. QL' }, pm);
  const st = (await req('GET', '/api/admin/settings')).data;
  assert.equal(st.site_name, 'DACOPO'); assert.equal(st.post_name, 'Ms. QL');
  const list = (await req('GET', '/api/admin/staff')).data, me = list.find((u) => u.username === 'ql.duan');
  assert.equal(me.role, 'manager'); assert.ok(me.last_login); assert.equal(me.sessions, 1); assert.equal(me.must_change_pw, 0); assert.ok(me.hr_id);
  const hist = (await req('GET', `/api/admin/staff/${me.id}/history`)).data;
  assert.ok(hist.log.some((l) => l.kind === 'login_ok')); assert.ok(hist.log.some((l) => l.kind === 'password_change'));
  assert.equal(hist.sessions[0].app, 'pm');
  assert.equal((await req('POST', `/api/admin/staff/${me.id}/revoke`)).data.removed, 1);
  assert.equal((await raw('GET', '/api/admin/listings', null, pm)).status, 401);
  assert.equal((await req('PUT', '/api/admin/staff/' + me.id, { password: 'tam12345', must_change_pw: true, username: 'quanly.duan' })).status, 200);
  const lg2 = await raw('POST', '/api/auth/login', { username: 'quanly.duan', password: 'tam12345' }, { app: 'pm' });
  assert.equal(lg2.status, 200); assert.equal(lg2.data.user.must_change_pw, true);
  assert.equal((await req('PUT', '/api/admin/pages', { page_pm_off: true })).status, 200);
  assert.equal((await raw('POST', '/api/auth/login', { username: 'quanly.duan', password: 'tam12345' }, { app: 'pm' })).data.code, 'page_off');
  assert.equal((await raw('GET', '/api/auth/me', null, { ck: lg2.setCookie, app: 'pm' })).status, 200);
  assert.equal((await raw('GET', '/api/admin/stats', null, { ck: lg2.setCookie, app: 'pm' })).data.code, 'page_off');
  const pg = (await req('GET', '/api/admin/pages')).data; assert.equal(pg.pm.off, true); assert.equal(pg.pm.accounts, 1);
  await req('PUT', '/api/admin/pages', { page_pm_off: false });
  assert.equal((await req('DELETE', '/api/admin/staff/' + me.id)).status, 200);
});
test('Nhân sự: thời gian dùng web, hồ sơ, nghỉ việc khoá tài khoản, bảng chấm công', async () => {
  assert.equal((await req('POST', '/api/admin/staff', { username: 'sale.hr', password: 'salehr123', display_name: 'Trần Thị HR', role: 'sale' })).status, 200);
  const lg = await raw('POST', '/api/auth/login', { username: 'sale.hr', password: 'salehr123' }, { app: 'sale' });
  const sale = { ck: lg.setCookie, app: 'sale' };
  assert.equal((await raw('POST', '/api/auth/ping', null, sale)).status, 200);
  await raw('POST', '/api/auth/ping', null, sale);
  assert.equal((await raw('POST', '/api/auth/ping', null, {})).status, 401);
  const hr = (await req('GET', '/api/admin/hr')).data;
  const x = hr.staff.find((s) => s.username === 'sale.hr');
  assert.ok(x, 'tạo tài khoản → có hồ sơ nhân sự'); assert.equal(x.status, 'probation'); assert.equal(x.min_today, 1); assert.equal(x.online, true); assert.equal(x.logins30, 1);
  assert.equal((await req('POST', '/api/admin/hr', { full_name: 'A' })).status, 400);
  const free = await req('POST', '/api/admin/hr', { full_name: 'Lê Văn Cộng Tác', position: 'Cộng tác viên', status: 'parttime', birthday: '1995-05-20' });
  assert.equal(free.status, 200);
  assert.equal((await req('POST', '/api/admin/hr', { full_name: 'Trùng', user_id: x.user_id })).status, 400, 'một tài khoản chỉ 1 hồ sơ');
  const det = (await req('GET', `/api/admin/hr/${x.id}/detail?days=7`)).data;
  assert.equal(det.series.length, 7); assert.equal(det.series[6].sale, 1);
  const ts = await req('GET', '/api/admin/hr/timesheet.csv');
  assert.equal(ts.status, 200); assert.match(ts.data, /Trần Thị HR/); assert.match(ts.data, /Lê Văn Cộng Tác/);
  const up = await req('PUT', '/api/admin/hr/' + x.id, { ...x, status: 'quit' });
  assert.equal(up.data.locked, true);
  assert.equal((await raw('GET', '/api/sale/bootstrap', null, sale)).status, 401);
  assert.equal((await raw('POST', '/api/auth/login', { username: 'sale.hr', password: 'salehr123' }, { app: 'sale' })).status, 403);
  assert.equal((await req('DELETE', '/api/admin/hr/' + free.data.id)).status, 200);
});
test('Khiếu nại của khách: gửi, tra cứu bằng mã + SĐT, admin xử lý; chế độ bảo trì', async () => {
  assert.equal((await req('GET', '/gop-y')).status, 200);
  const old = await raw('GET', '/khieu-nai?code=GY-1', null, { redirect: 'manual' }); assert.equal(old.status, 301, 'link cũ /khieu-nai chuyển sang /gop-y');
  assert.equal((await raw('POST', '/api/complaints', { name: 'Khách', phone: '123', content: 'Phòng không đúng như ảnh đăng' })).status, 400);
  assert.equal((await raw('POST', '/api/complaints', { name: 'Khách', phone: '0909 111 222', content: 'ngắn' })).status, 400);
  const r = await raw('POST', '/api/complaints', { name: 'Phạm Khách', phone: '0909 111 222', kind: 'deposit', listing_code: 'q1-001', content: 'Đã trả phòng 2 tuần nhưng chưa được hoàn cọc <b>xin hỗ trợ</b>' });
  assert.equal(r.status, 200); assert.match(r.data.code, /^GY-[A-Z0-9]{6}$/);
  assert.equal((await raw('GET', `/api/complaints/lookup?code=${r.data.code}&phone=0999999999`)).status, 404, 'sai SĐT không xem được');
  const lk = await raw('GET', `/api/complaints/lookup?code=${r.data.code.toLowerCase()}&phone=0909111222`);
  assert.equal(lk.status, 200); assert.equal(lk.data.status, 'new'); assert.equal(lk.data.kind_name, 'Tiền cọc / hoàn cọc'); assert.equal(lk.data.phone, undefined);
  const list = (await req('GET', '/api/admin/complaints')).data;
  const c = list.items.find((x) => x.code === r.data.code); assert.equal(c.listing_code, 'Q1-001'); assert.equal(list.counts.new, 1);
  assert.equal((await req('GET', '/api/admin/stats')).data.complaints.new, 1);
  assert.equal((await req('PATCH', '/api/admin/complaints/' + c.id, { status: 'resolved', response: 'Đã hoàn cọc ngày 05/12.', note: 'Chủ nhà chậm', priority: 'high' })).status, 200);
  const lk2 = (await raw('GET', `/api/complaints/lookup?code=${r.data.code}&phone=0909111222`)).data;
  assert.equal(lk2.status, 'resolved'); assert.equal(lk2.response, 'Đã hoàn cọc ngày 05/12.'); assert.equal(lk2.note, undefined);
  await req('PUT', '/api/admin/pages', { complaint_on: false });
  assert.equal((await raw('POST', '/api/complaints', { name: 'Phạm Khách', phone: '0909 111 222', content: 'Nội dung đủ dài để gửi đi nhé' })).status, 403);
  await req('PUT', '/api/admin/pages', { complaint_on: true });
  await req('PUT', '/api/admin/pages', { site_maintenance: true, maintenance_msg: 'Nâng cấp hệ thống' });
  const g = await raw('GET', '/'); assert.equal(g.status, 503); assert.match(g.data, /Nâng cấp hệ thống/);
  assert.equal((await raw('GET', '/phong/abc-1')).status, 503);
  assert.equal((await req('GET', '/')).status, 200, 'admin xem được');
  assert.equal((await raw('GET', '/admin')).status, 200); assert.equal((await raw('GET', '/quan-ly')).status, 200); assert.equal((await raw('GET', '/sale')).status, 200);
  await req('PUT', '/api/admin/pages', { site_maintenance: false });
  assert.equal((await raw('GET', '/')).status, 200);
  assert.equal((await req('DELETE', '/api/admin/complaints/' + c.id)).status, 200);
});
test('Web Quản lý dự án chạy riêng (cổng riêng): không có trang Admin, không có API Admin / Sale', async () => {
  const home = await raw('GET', '/', null, { base: PMBASE }); assert.equal(home.status, 200); assert.match(home.data, /name="dacopo-app" content="pm"/);
  assert.doesNotMatch(home.data, /accounts\.js|hr\.js|reviews\.js/, 'không nạp mã của Tài khoản / Nhân sự / Đánh giá');
  for (const p of ['/admin', '/sale', '/tim-phong', '/lien-he', '/phong/abc-1', '/huong-dan']) assert.equal((await raw('GET', p, null, { base: PMBASE })).status, 404, p);
  assert.equal((await raw('GET', '/admin/src/app.js', null, { base: PMBASE })).status, 200, 'tệp giao diện vẫn tải được');
  const mv = await raw('GET', '/quan-ly', null, { redirect: 'manual' }); assert.equal(mv.status, 302, 'web chính /quan-ly chuyển sang web riêng');
  assert.equal((await req('POST', '/api/admin/staff', { username: 'ql.rieng', password: 'rieng1234', display_name: 'QL Riêng', role: 'manager' })).status, 200);
  const w = await raw('POST', '/api/auth/login', { username: 'ql.rieng', password: 'rieng1234' }, { app: 'admin' });
  assert.equal(w.data.code, 'wrong_app'); assert.ok(w.data.error.includes(PMBASE), w.data.error);
  const moved = await raw('POST', '/api/auth/login', { username: 'ql.rieng', password: 'rieng1234' }, { app: 'pm', base: BASE });
  assert.equal(moved.status, 403); assert.equal(moved.data.code, 'pm_moved', 'web chính không nhận đăng nhập quản lý dự án');
  const lg = await raw('POST', '/api/auth/login', { username: 'ql.rieng', password: 'rieng1234' }, { base: PMBASE });
  assert.equal(lg.status, 200); assert.ok(lg.setCookie.startsWith('dacopo_pm='));
  assert.equal((await raw('GET', '/api/admin/listings', null, { ck: lg.setCookie, base: PMBASE })).status, 200);
  assert.equal((await raw('GET', '/api/admin/stats', null, { ck: lg.setCookie, base: BASE })).status, 401);
  assert.equal((await raw('GET', '/api/admin/stats', null, { ck: lg.setCookie, base: BASE, app: 'admin' })).status, 401);
  const adminCk = cookie.replace(/^[^=]+=/, 'dacopo_sid=');
  assert.equal((await raw('POST', '/api/auth/handoff', null, { ck: adminCk, base: PMBASE })).status, 401, 'không đọc cookie Admin');
  assert.equal((await raw('GET', '/api/auth/me', null, { ck: adminCk, base: PMBASE })).status, 401);
  assert.equal((await raw('GET', '/api/admin/listings', null, { ck: adminCk, base: PMBASE })).status, 401);
  const ho = await raw('POST', '/api/auth/login', { username: 'admin', password: 'admin123' }, { base: PMBASE });
  assert.equal(ho.status, 200); assert.ok(ho.setCookie.startsWith('dacopo_pm='));
  for (const u of ['/api/admin/staff', '/api/admin/leads', '/api/admin/hr', '/api/admin/complaints', '/api/admin/security', '/api/admin/backup', '/api/sale/bootstrap']) {
    assert.equal((await raw('GET', u, null, { ck: ho.setCookie, base: PMBASE })).status, 404, u);
  }
  const lo = await raw('POST', '/api/auth/logout', null, { ck: ho.setCookie, base: PMBASE });
  assert.equal(lo.status, 200);
  assert.equal((await raw('GET', '/api/auth/me', null, { ck: ho.setCookie, base: PMBASE })).status, 401);
  assert.equal((await req('GET', '/api/admin/stats')).status, 200, 'trang Admin vẫn đăng nhập');
  assert.equal((await raw('GET', '/api/auth/me', null, { ck: lg.setCookie, base: PMBASE })).status, 200, 'phiên quản lý dự án khác không bị ảnh hưởng');
  const tk = await raw('POST', '/api/auth/handoff-token', null, { ck: cookie, app: 'admin' });
  assert.equal(tk.status, 200); assert.match(tk.data.token, /^[a-f0-9]{48}$/); assert.ok(tk.data.url.startsWith(PMBASE + '/#handoff='));
  const ht = await raw('POST', '/api/auth/handoff', { token: tk.data.token }, { base: PMBASE });
  assert.equal(ht.status, 200, 'mã chuyển hợp lệ → có phiên web dự án'); assert.ok(ht.setCookie.startsWith('dacopo_pm='));
  const meP = (await raw('GET', '/api/auth/me', null, { ck: ht.setCookie, base: PMBASE })).data;
  assert.equal(meP.user.role, 'admin'); assert.equal(meP.admin_url, undefined, 'web dự án tách hẳn: không trả địa chỉ trang Admin');
  assert.equal((await raw('POST', '/api/auth/handoff', { token: tk.data.token }, { base: PMBASE })).status, 401, 'mã chỉ dùng được 1 lần');
  assert.equal((await raw('POST', '/api/auth/handoff', { token: 'a'.repeat(48) }, { base: PMBASE })).status, 401, 'mã đoán bừa');
  assert.equal((await raw('POST', '/api/auth/handoff-token', null, { ck: lg.setCookie, base: PMBASE })).status, 403, 'quản lý dự án không xin được mã');
  assert.equal((await req('POST', '/api/admin/staff', { username: 'sale.rieng', password: 'rieng1234', display_name: 'Sale R', role: 'sale' })).status, 200);
  const sw = await raw('POST', '/api/auth/login', { username: 'sale.rieng', password: 'rieng1234' }, { base: PMBASE });
  assert.equal(sw.data.code, 'wrong_app'); assert.match(sw.data.error, /\/sale/);
  const ad = await raw('GET', '/admin'); assert.ok(ad.data.includes('&quot;pm&quot;:&quot;' + PMBASE + '/&quot;'));
});
test('Bảng tin ảnh trang chủ: Admin tuỳ chỉnh, web khách hiển thị, chặn link / ảnh không hợp lệ', async () => {
  assert.equal((await req('GET', '/api/site')).data.board, null);
  const up = [];
  for (let i = 0; i < 3; i++) up.push((await req('POST', '/api/admin/upload', { data: PNG, thumb: PNG })).data);
  const slides = [
    { f: up[0].f, t: up[0].t, title: 'Ưu đãi tháng 12', text: 'Giảm 50% phí môi giới', tag: 'Ưu đãi', link: '/tim-phong?district=Bình Thạnh', btn: 'Xem phòng' },
    { f: up[1].f, t: up[1].t, title: 'Dự án mới Gò Vấp', link: 'https://example.com/du-an' },
    { f: up[2].f, t: up[2].t, title: 'Gọi tư vấn', link: '0909 000 000' },
  ];
  assert.equal((await req('PUT', '/api/admin/hero-board', { on: true, interval: 5, slides })).status, 200, JSON.stringify(up));
  let site = (await req('GET', '/api/site')).data;
  assert.equal(site.board.slides.length, 3); assert.equal(site.board.interval, 5);
  assert.equal(site.board.slides[0].img, '/uploads/' + up[0].f); assert.equal(site.board.slides[0].tag, 'Ưu đãi');
  assert.equal(site.board.slides[2].link, 'tel:0909000000', 'số điện thoại thành link gọi');
  assert.equal(site.settings.hero_board, undefined, 'không lộ dữ liệu thô');
  for (const link of ['javascript:alert(1)', '//evil.com', 'data:text/html,x']) assert.equal((await req('PUT', '/api/admin/hero-board', { slides: [{ ...slides[0], link }] })).status, 400, link);
  for (const f of ['../dacopo.db', 'x.svg', 'abc.jpg']) assert.equal((await req('PUT', '/api/admin/hero-board', { slides: [{ f, title: 'x' }] })).status, 400, f);
  assert.equal((await req('PUT', '/api/admin/hero-board', { slides: Array(11).fill(slides[0]) })).status, 400, 'tối đa 10 ảnh');
  assert.equal((await req('GET', '/api/site')).data.board.slides.length, 3);
  assert.equal((await req('PUT', '/api/admin/hero-board', { on: true, interval: 99, slides: [slides[2], slides[0]] })).status, 200, 'sap xep');
  site = (await req('GET', '/api/site')).data;
  assert.deepEqual(site.board.slides.map((x) => x.title), ['Gọi tư vấn', 'Ưu đãi tháng 12']); assert.equal(site.board.interval, 20, 'thời gian bị giới hạn 3–20 giây');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal((await fetch(BASE + '/uploads/' + up[1].f)).status, 404, 'ảnh đã bỏ bị xoá');
  assert.equal((await fetch(BASE + '/uploads/' + up[0].f)).status, 200);
  assert.equal((await req('PUT', '/api/admin/hero-board', { on: false, interval: 6, slides: [slides[0]] })).status, 200, 'tat');
  assert.equal((await req('GET', '/api/site')).data.board, null);
  assert.equal((await req('GET', '/api/admin/hero-board')).data.slides.length, 1, 'tắt nhưng vẫn giữ ảnh');
  assert.equal((await req('PUT', '/api/admin/hero-board', { on: true, interval: 6, slides: [slides[0]] })).status, 200, 'bat lai');
  assert.equal((await req('PUT', '/api/admin/hero-board', { on: true, slides: [slides[2]] })).status, 400, 'ảnh đã xoá không dùng lại được');
  const ql = await raw('POST', '/api/auth/login', { username: 'ql.rieng', password: 'rieng1234' }, { base: PMBASE });
  assert.equal((await raw('PUT', '/api/admin/hero-board', { slides: [] }, { ck: ql.setCookie, base: PMBASE })).status, 404);
  assert.equal((await fetch(BASE + '/api/admin/hero-board')).status, 401);
});
test('Đổi mật khẩu & đăng xuất', async () => {
  assert.equal((await req('POST', '/api/admin/password', { current: 'sai', next: 'matkhau-moi' })).status, 400);
  assert.equal((await req('POST', '/api/admin/password', { current: 'admin123', next: '123' })).status, 400);
  assert.equal((await req('POST', '/api/admin/password', { current: 'admin123', next: 'matkhau-moi' })).status, 200);
  await req('POST', '/api/auth/logout');
  assert.equal((await req('GET', '/api/admin/stats')).status, 401);
  cookie = '';
  assert.equal((await req('POST', '/api/auth/login', { username: 'admin', password: 'matkhau-moi' })).status, 200);
});
test('Chạy trên web: cookie Secure, IP thật sau proxy, sao lưu tự động', async () => {
  const plain = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https' }, body: JSON.stringify({ username: 'x', password: 'y' }) });
  assert.ok([401, 429].includes(plain.status));
  assert.ok(!/Secure/.test(plain.headers.get('set-cookie') || ''));
  const P2 = PORT + 100, B2 = `http://127.0.0.1:${P2}`;
  const D2 = fs.mkdtempSync(path.join(os.tmpdir(), 'dacopo-proxy-'));
  const { ANTHROPIC_API_KEY, ...env } = process.env;
  const s2 = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server.js')], { env: { ...env, PORT: P2, HOST: '127.0.0.1', DACOPO_DATA: D2, TRUST_PROXY: '1', OSRM_URL: 'off' }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise((res, rej) => { s2.stdout.on('data', (d) => String(d).includes('khởi động') && res()); setTimeout(() => rej(new Error('Máy chủ 2 không khởi động')), 8000); });
    const login = (ip, password, proto = 'https') => fetch(B2 + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip + ', 10.0.0.1', 'X-Forwarded-Proto': proto }, body: JSON.stringify({ username: 'admin', password }) });
    const ok = await login('1.1.1.1', 'admin123');
    assert.equal(ok.status, 200);
    assert.match(ok.headers.get('set-cookie'), /; Secure/, 'cookie Secure khi chạy HTTPS sau proxy');
    const http1 = await login('1.1.1.2', 'admin123', 'http');
    assert.doesNotMatch(http1.headers.get('set-cookie'), /Secure/);
    const codes = []; for (let i = 0; i < 12; i++) codes.push((await login('2.2.2.2', 'sai-mat-khau')).status);
    assert.deepEqual(codes.slice(0, 5), [401, 401, 401, 401, 401]);
    assert.equal(codes[5], 429, 'sai 5 lần → tạm khoá 15 phút');
    assert.equal(codes[11], 403, 'cố dò tiếp dồn dập khi đang khoá → chặn hẳn IP');
    assert.equal((await login('3.3.3.3', 'admin123')).status, 200);
    const bdir = path.join(D2, 'backups'); let files = [];
    for (let i = 0; i < 40 && !files.length; i++) { await new Promise((r) => setTimeout(r, 250)); files = fs.existsSync(bdir) ? fs.readdirSync(bdir) : []; }
    assert.equal(files.length, 1);
    assert.match(files[0], /^dacopo-\d{4}-\d{2}-\d{2}\.db$/);
    assert.ok(fs.statSync(path.join(bdir, files[0])).size > 10000);
    await securityTests(B2, ok.headers.get('set-cookie').split(';')[0]);
  } finally { s2.kill(); await new Promise((r) => setTimeout(r, 200)); fs.rmSync(D2, { recursive: true, force: true }); }
});
const crypto = require('node:crypto');
function totpNow(secret, offset = 0) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = 0, val = 0; const key = [];
  for (const c of secret) { val = ((val << 5) | A.indexOf(c)) & 0xffff; bits += 5; if (bits >= 8) { key.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 3e4) + offset));
  const h = crypto.createHmac('sha1', Buffer.from(key)).update(b).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
async function securityTests(B2, adminCookie) {
  const call = async (ip, method, url, body, ck, extra = {}) => {
    const r = await fetch(B2 + url, { method, headers: { 'X-Forwarded-For': ip, 'X-Forwarded-Proto': 'https', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(ck ? { Cookie: ck } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: r.status, data, headers: r.headers, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
  };
  const A = '1.1.1.1';
  assert.equal((await call('2.2.2.2', 'GET', '/')).status, 403);
  const home = await call(A, 'GET', '/');
  assert.match(home.headers.get('content-security-policy'), /script-src 'self' 'sha256-/);
  assert.match(home.headers.get('strict-transport-security'), /max-age/);
  assert.equal((await call(A, 'GET', '/admin')).headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal((await call('4.4.4.4', 'GET', '/.env')).status, 403);
  assert.equal((await call('4.4.4.4', 'GET', '/wp-login.php')).status, 403);
  assert.equal((await call('4.4.4.4', 'GET', "/api/listings?q=1' OR 1=1--")).status, 403);
  const b4 = await call('4.4.4.4', 'GET', '/api/site');
  assert.equal(b4.status, 403); assert.equal(b4.data.code, 'ip_banned');
  assert.equal((await call('6.6.6.6', 'GET', '/api/listings?q=<script>alert(1)</script>')).status, 403);
  assert.equal((await call('7.7.7.7', 'GET', '/', null, null, { 'User-Agent': 'sqlmap/1.7' })).status, 403);
  assert.equal((await call('7.7.7.7', 'GET', '/api/site')).status, 403, 'công cụ dò quét bị chặn ngay');
  assert.equal((await call('5.5.5.5', 'GET', '/api/listings?q=' + encodeURIComponent('phòng trọ quận 1 có gác, giá 3-4 triệu (gần chợ)'))).status, 200);
  assert.equal((await call('5.5.5.5', 'GET', '/trang-khong-co')).status, 404);
  let sec = await call(A, 'GET', '/api/admin/security', null, adminCookie);
  assert.equal(sec.status, 200);
  assert.equal(sec.data.ip, A);
  assert.deepEqual(sec.data.bans.map((b) => b.ip).sort(), ['2.2.2.2', '4.4.4.4', '7.7.7.7']);
  assert.ok(sec.data.log.some((l) => l.kind === 'waf_block' && l.ip === '4.4.4.4'));
  assert.ok(sec.data.log.some((l) => l.kind === 'login_fail' && l.ip === '2.2.2.2'));
  assert.ok(sec.data.sessions.some((x) => x.current && x.ip === A));
  assert.equal((await call(A, 'DELETE', '/api/admin/security/bans/2.2.2.2', null, adminCookie)).status, 200);
  assert.equal((await call('2.2.2.2', 'GET', '/')).status, 200);
  assert.equal((await call(A, 'POST', '/api/admin/security/bans', { ip: A }, adminCookie)).status, 400, 'không tự chặn mình');
  assert.equal((await call(A, 'POST', '/api/admin/security/bans', { ip: '8.8.4.4', hours: 2, reason: 'Spam' }, adminCookie)).status, 200);
  assert.equal((await call('8.8.4.4', 'GET', '/')).status, 403);
  const tok = adminCookie.split('=')[1];
  assert.ok(!JSON.stringify(sec.data).includes(tok));
  const sale = await call(A, 'POST', '/api/admin/staff', { username: 'sale.xa', password: 'sale123' }, adminCookie);
  assert.equal(sale.status, 200);
  const away = (await call('3.3.3.3', 'POST', '/api/auth/login', { username: 'admin', password: 'admin123' })).cookie;
  assert.equal((await call(A, 'PUT', '/api/admin/security/settings', { admin_ips: '9.9.9.9' }, adminCookie)).status, 400, 'phải có IP hiện tại');
  assert.equal((await call(A, 'PUT', '/api/admin/security/settings', { admin_ips: 'abc' }, adminCookie)).status, 400);
  assert.equal((await call(A, 'PUT', '/api/admin/security/settings', { admin_ips: '1.1.1.0/24 # văn phòng\n2001:db8::/32' }, adminCookie)).status, 200);
  const blocked = await call('3.3.3.3', 'GET', '/api/admin/stats', null, away);
  assert.equal(blocked.status, 403); assert.equal(blocked.data.code, 'ip_not_allowed');
  assert.equal((await call('3.3.3.3', 'GET', '/admin')).status, 403);
  assert.equal((await call('3.3.3.3', 'POST', '/api/auth/login', { username: 'admin', password: 'admin123' })).status, 403);
  assert.equal((await call('2001:db8::5', 'GET', '/api/admin/stats', null, away)).status, 200, 'IPv6 trong dải được phép');
  assert.equal((await call('1.1.1.77', 'GET', '/api/admin/stats', null, adminCookie)).status, 200);
  assert.equal((await call('3.3.3.3', 'POST', '/api/auth/login', { username: 'sale.xa', password: 'sale123' })).status, 200, 'sale vẫn đăng nhập ở mọi nơi');
  const setup = await call(A, 'POST', '/api/admin/security/2fa/setup', null, adminCookie);
  assert.match(setup.data.uri, /^otpauth:\/\/totp\/.+secret=[A-Z2-7]{32}/);
  assert.equal((await call(A, 'POST', '/api/admin/security/2fa/enable', { code: '000000' }, adminCookie)).status, 400);
  const en = await call(A, 'POST', '/api/admin/security/2fa/enable', { code: totpNow(setup.data.secret) }, adminCookie);
  assert.equal(en.status, 200); assert.equal(en.data.backup_codes.length, 8);
  const step1 = await call(A, 'POST', '/api/auth/login', { username: 'admin', password: 'admin123' });
  assert.equal(step1.data.need_otp, true); assert.equal(step1.cookie, '', 'chưa cấp phiên khi chưa nhập mã');
  assert.equal((await call(A, 'POST', '/api/auth/otp', { ticket: step1.data.ticket, code: totpNow(setup.data.secret) })).status, 400, 'mã vừa dùng không dùng lại được');
  assert.equal((await call('1.1.1.9', 'POST', '/api/auth/otp', { ticket: step1.data.ticket, code: totpNow(setup.data.secret, 1) })).status, 401, 'vé gắn với IP');
  const step2 = await call(A, 'POST', '/api/auth/otp', { ticket: step1.data.ticket, code: totpNow(setup.data.secret, 1) });
  assert.equal(step2.status, 200); assert.ok(step2.cookie.startsWith('dacopo_sid='));
  const t2 = await call(A, 'POST', '/api/auth/login', { username: 'admin', password: 'admin123' });
  assert.equal((await call(A, 'POST', '/api/auth/otp', { ticket: t2.data.ticket, code: en.data.backup_codes[0].toUpperCase() })).status, 200, 'mã dự phòng');
  const t3 = await call(A, 'POST', '/api/auth/login', { username: 'admin', password: 'admin123' });
  assert.equal((await call(A, 'POST', '/api/auth/otp', { ticket: t3.data.ticket, code: en.data.backup_codes[0] })).status, 400, 'mã dự phòng chỉ dùng 1 lần');
  assert.equal((await call(A, 'POST', '/api/admin/staff', { username: 'admin.hai', password: 'admin456', role: 'admin' }, adminCookie)).status, 200);
  assert.equal((await call(A, 'PUT', '/api/admin/security/settings', { require_2fa: true }, adminCookie)).status, 200);
  const a2 = (await call(A, 'POST', '/api/auth/login', { username: 'admin.hai', password: 'admin456' })).cookie;
  const need = await call(A, 'GET', '/api/admin/stats', null, a2);
  assert.equal(need.status, 403); assert.equal(need.data.code, 'need_2fa');
  assert.equal((await call(A, 'GET', '/api/admin/security', null, a2)).status, 200);
  assert.equal((await call(A, 'POST', '/api/admin/security/2fa/disable', { password: 'admin123' }, adminCookie)).status, 400, 'đang bắt buộc thì không tự tắt');
  sec = await call(A, 'GET', '/api/admin/security', null, adminCookie);
  assert.ok(sec.data.sessions.length >= 4);
  assert.equal((await call(A, 'POST', '/api/admin/security/sessions/revoke-all', null, adminCookie)).status, 200);
  assert.equal((await call(A, 'GET', '/api/admin/stats', null, step2.cookie)).status, 401);
  assert.equal((await call(A, 'GET', '/api/admin/stats', null, adminCookie)).status, 200);
  const site = await call('5.5.5.5', 'GET', '/api/site');
  assert.ok(!Object.keys(site.data.settings).some((k) => k.startsWith('sec_')));
}
test('Xoá tin mẫu', async () => {
  const r = await req('POST', '/api/admin/clear-samples');
  assert.equal(r.data.removed, 8);
  assert.equal((await req('GET', '/api/listings')).data.total, 0);
});

(async () => {
  await new Promise((res) => mockSrv.listen(0, '127.0.0.1', res));
  const { ANTHROPIC_API_KEY, ...env } = process.env;
  const srv = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server.js')], { env: { ...env, PORT, HOST: '127.0.0.1', DACOPO_DATA: DATA, TRUST_PROXY: '', ANTHROPIC_BASE_URL: `http://127.0.0.1:${mockSrv.address().port}`, OSRM_URL: `http://127.0.0.1:${mockSrv.address().port}/osrm`, OSRM_DELAY_MS: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((res, rej) => { srv.stdout.on('data', (d) => String(d).includes('khởi động') && res()); setTimeout(() => rej(new Error('Máy chủ không khởi động')), 8000); });
  let fail = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log('  ✔', name); } catch (e) { fail++; console.log('  ✘', name, '\n     ', e.message, process.env.TEST_STACK ? e.stack.split('\n').find((l) => l.includes('api.test.js')) : ''); }
  }
  srv.kill(); mockSrv.close();
  fs.rmSync(DATA, { recursive: true, force: true });
  console.log(`\n  ${tests.length - fail}/${tests.length} nhóm kiểm thử đạt\n`);
  process.exit(fail ? 1 : 0);
})();
