'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { UPLOAD_DIR } = require('../config');
const { now, slugify } = require('../utils/text');
const { hashPassword } = require('../utils/password');
const { db, freshTables, tx } = require('../config/database');
const { DEFAULT_SETTINGS } = require('../models/settings');
const { finalizeListing } = require('../models/listing');

function seedTips() {
  const T = [
    ['Facebook', 1, 'Né spam: đừng đăng một nội dung giống hệt vào nhiều nhóm', `Facebook dễ đánh dấu spam khi cùng một bài (cùng chữ, cùng ảnh) xuất hiện ở nhiều nhóm trong thời gian ngắn.
- Mỗi nhóm dùng một phiên bản khác: bấm “Viết bằng AI” hoặc “Soạn nhanh theo mẫu” thêm lần nữa để đổi mở bài, thân bài, kết bài.
- Đổi thứ tự ảnh và ảnh bìa (ảnh đầu tiên) giữa các nhóm.
- Giãn cách mỗi lần đăng khoảng 15–30 phút, không dán liên tục vào hàng loạt nhóm.
- Mỗi tài khoản mỗi ngày chỉ nên đăng vào một số nhóm vừa phải (gợi ý 5–10 nhóm).`],
    ['Facebook', 1, 'Đọc kỹ nội quy nhóm trước khi đăng', `- Nhiều nhóm chỉ cho đăng vào ngày / khung giờ cố định, bắt buộc ghi giá, khu vực và ảnh thật.
- Có nhóm cấm môi giới hoặc yêu cầu ghi rõ “chính chủ” / “môi giới” – làm đúng để không bị xoá bài hay bị mời ra khỏi nhóm.
- Lưu ý riêng của từng nhóm hiện ngay trong danh sách Hội nhóm (dòng ⚑).`],
    ['Facebook', 0, 'Hạn chế link và từ khoá dễ bị lọc', `- Không chèn link trong bài; nếu cần hãy để ở bình luận đầu tiên.
- Tránh lặp lại các cụm như “inbox”, “ib ngay”, “100%”, “rẻ nhất”, “giá sốc”; không viết HOA cả bài; không dồn quá nhiều biểu tượng cảm xúc.
- Hashtag vừa đủ (3–5 cái). Số điện thoại chỉ ghi một lần ở cuối bài.`],
    ['Facebook', 0, 'Tài khoản đăng bài phải “giống người thật”', `- Dùng tài khoản cá nhân thật, có ảnh đại diện, có hoạt động thường ngày (thích, bình luận, chia sẻ).
- Tài khoản mới: tuần đầu chỉ tham gia nhóm và tương tác, sau đó mới đăng bài và tăng dần số nhóm.
- Không dùng phần mềm đăng bài tự động hàng loạt – rất dễ bị khoá tài khoản.`],
    ['Facebook', 0, 'Sau khi đăng: tương tác để bài lên cao', `- Trả lời bình luận trong 15–30 phút đầu, nhắn riêng cho khách hỏi giá.
- Muốn bài nổi lại thì trả lời bình luận, không đăng lại bài trùng.
- Bấm “Tôi đã đăng xong” và dán link bài để quản lý theo dõi hiệu quả.`],
    ['Zalo', 0, 'Gửi phòng cho khách qua Zalo', `- Gửi tin ngắn trước (loại phòng + khu vực), hỏi nhu cầu rồi mới gửi album ảnh và video.
- Không gửi cùng một tin cho quá nhiều người lạ trong thời gian ngắn – Zalo có thể hạn chế tài khoản.
- Đăng phòng mới lên Nhật ký Zalo để khách cũ cũng thấy.`],
    ['TikTok', 0, 'Quay video phòng cho TikTok / Reels', `- Video dọc 15–45 giây, quay từ cửa đi vào, lia máy chậm, đủ sáng (mở rèm, bật hết đèn).
- 3 giây đầu cho thấy điểm đẹp nhất: ban công, cửa sổ lớn, nội thất mới.
- Chú thích ngắn: loại phòng + khu vực + lời mời nhắn tin; thêm vài hashtag theo khu vực.`],
  ];
  const ins = db.prepare('INSERT INTO tips (title, platform, content, images, pinned, published, sort, created_at, updated_at) VALUES (?,?,?,?,?,1,?,?,?)');
  T.forEach(([platform, pinned, title, content], i) => ins.run(title, platform, content, '[]', pinned, i, now(), now()));
}
function seedSamples() {
  const src = 'Mẫu ví dụ DACOPO soạn sẵn – nên thay bằng bài thật hiệu quả từ hội nhóm';
  const S = [
    ['Facebook', `🌿 Studio ban công thoáng mát ngay trung tâm Bình Thạnh – dọn vào ở liền!

Phòng mới sơn sửa, sáng sủa, cửa sổ lớn đón nắng sáng, tối về mở ban công hóng gió rất chill.
✔ Nội thất đầy đủ: giường, tủ, máy lạnh, bếp riêng
✔ Giờ giấc tự do, khoá vân tay, có camera an ninh
✔ Đi bộ vài phút ra chợ, siêu thị, trạm xe buýt

Ai đang tìm chỗ ở yên tĩnh, sạch sẽ thì nhắn mình xem phòng nhé, hỗ trợ xem cả buổi tối 😊`],
    ['Facebook', `📢 Cập nhật phòng trống tuần này – khu Phú Nhuận & Quận 3

Toàn phòng hình thật, chủ nhà dễ thương, hợp đồng rõ ràng.
👉 Có phòng cho sinh viên, có căn hộ mini cho cặp đôi / gia đình nhỏ.
👉 Xem phòng miễn phí, hỗ trợ dọn vào trong ngày.

Chi tiết từng phòng ngay bên dưới 👇`],
    ['Zalo', `Chào anh/chị, bên em vừa có căn hộ mini mới trống ở Quận 7, gần khu Phú Mỹ Hưng.
Căn có cửa sổ thoáng, nội thất mới, toà nhà có thang máy và bảo vệ, rất hợp người đi làm cần chỗ yên tĩnh.
Anh/chị muốn em gửi thêm video và hẹn lịch xem phòng trong tuần này không ạ?`],
  ];
  const ins = db.prepare('INSERT INTO post_samples (content, platform, source, note, active, created_at) VALUES (?,?,?,?,1,?)');
  for (const [platform, content] of S) ins.run(content, platform, src, '', now());
}
function seed() {
  if (db.prepare('SELECT COUNT(*) c FROM users').get().c === 0) {
    db.prepare('INSERT INTO users (username, password, display_name, created_at) VALUES (?,?,?,?)')
      .run('admin', hashPassword('admin123'), 'Quản trị viên', now());
  }
  if (db.prepare('SELECT COUNT(*) c FROM categories').get().c > 0) return;
  tx(() => {
    const cats = [
      ['Phòng trọ', 'phong-tro', 'door', 'Phòng trọ giá rẻ, phù hợp sinh viên và người đi làm'],
      ['Căn hộ mini', 'can-ho-mini', 'building', 'Căn hộ nhỏ gọn, đầy đủ tiện nghi, có bếp riêng'],
      ['Căn hộ dịch vụ', 'can-ho-dich-vu', 'sparkle', 'Dọn phòng, giặt ủi, nội thất cao cấp'],
      ['Căn hộ chung cư', 'can-ho-chung-cu', 'city', 'Căn hộ trong toà chung cư có hồ bơi, gym'],
      ['Nhà nguyên căn', 'nha-nguyen-can', 'house', 'Nhà riêng, phù hợp gia đình hoặc nhóm bạn'],
      ['Ở ghép / Sleepbox', 'o-ghep', 'users', 'Giường tầng, ở ghép tiết kiệm chi phí'],
      ['Mặt bằng / Văn phòng', 'mat-bang', 'briefcase', 'Mặt bằng kinh doanh, văn phòng cho thuê'],
    ];
    const ic = db.prepare('INSERT INTO categories (name, slug, icon, description, sort) VALUES (?,?,?,?,?)');
    cats.forEach((c, i) => ic.run(c[0], c[1], c[2], c[3], i));
    const ams = [
      ['Wifi miễn phí', 'wifi'], ['Máy lạnh', 'snow'], ['Máy nước nóng', 'drop'], ['Tủ lạnh', 'fridge'],
      ['Máy giặt', 'wash'], ['Kệ bếp riêng', 'chef'], ['WC riêng', 'bath'], ['Ban công / Cửa sổ', 'window'],
      ['Nội thất đầy đủ', 'sofa'], ['Chỗ để xe', 'bike'], ['Thang máy', 'elevator'], ['Bảo vệ / Camera 24/7', 'shield'],
      ['Giờ giấc tự do', 'clock'], ['Không chung chủ', 'key'], ['Cho nuôi thú cưng', 'paw'], ['Dọn phòng định kỳ', 'broom'],
    ];
    const ia = db.prepare('INSERT INTO amenities (name, icon, sort) VALUES (?,?,?)');
    ams.forEach((a, i) => ia.run(a[0], a[1], i));
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) db.prepare('INSERT OR IGNORE INTO settings VALUES (?,?)').run(k, v);

    const palettes = [['#1F2F4D', '#B9C8E0'], ['#E8705A', '#F7CFC5'], ['#2E4A78', '#CFDCF0'], ['#2F7A5F', '#CDE7DB'], ['#C4513A', '#F2D3C8'], ['#5B6478', '#DDE1E9'], ['#3E6A9E', '#D6E3F3'], ['#1A2236', '#AEB8CB']];
    const samples = [
      ['Phòng trọ mới xây có gác, gần ĐH Văn Lang', 1, 3200000, 25, '45 Nguyễn Gia Trí', 'Phường 25', 'Bình Thạnh', [0, 1, 2, 9, 12, 7], 1],
      ['Căn hộ mini 1PN full nội thất, ban công thoáng', 2, 5500000, 35, '12 Hoàng Hoa Thám', 'Phường 7', 'Phú Nhuận', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13], 1],
      ['Studio dịch vụ cao cấp, dọn phòng hàng tuần', 3, 8900000, 40, '88 Lê Thánh Tôn', 'Bến Nghé', 'Quận 1', [0, 1, 2, 3, 4, 5, 6, 8, 10, 11, 12, 15], 1],
      ['Căn hộ 2PN chung cư Sunrise, view hồ bơi', 4, 14000000, 72, '23 Nguyễn Hữu Thọ', 'Tân Hưng', 'Quận 7', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 0],
      ['Nhà nguyên căn 1 trệt 2 lầu, hẻm xe hơi', 5, 18000000, 90, '102/5 Phan Văn Trị', 'Phường 10', 'Gò Vấp', [1, 2, 5, 6, 7, 9, 13, 14], 0],
      ['Sleepbox ở ghép sạch sẽ, có máy lạnh', 6, 1600000, 12, '7 Trần Quang Khải', 'Tân Định', 'Quận 1', [0, 1, 2, 4, 9, 11, 12], 0],
      ['Phòng trọ giá rẻ có cửa sổ, gần chợ Tân Bình', 1, 2500000, 18, '210 Lý Thường Kiệt', 'Phường 7', 'Tân Bình', [0, 2, 9, 12], 0],
      ['Duplex mini có gác cao, cho nuôi mèo', 2, 6200000, 38, '56 Đường số 9', 'Linh Tây', 'Thủ Đức', [0, 1, 2, 3, 5, 6, 8, 9, 12, 13, 14], 1],
    ];
    const ins = db.prepare(`INSERT INTO listings (code, title, slug, category_id, price, deposit, area, address, ward, district, city,
      bedrooms, bathrooms, max_people, electricity_price, water_price, service_fee, internet_fee, description, amenities, images,
      status, featured, contact_name, contact_phone, search_text, is_sample, created_at, updated_at, views)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?)`);
    const amIds = db.prepare('SELECT id FROM amenities ORDER BY sort').all().map((r) => r.id);
    samples.forEach((s, i) => {
      const imgs = [0, 1, 2].map((k) => {
        const f = `sample-${i + 1}-${k + 1}.svg`;
        fs.writeFileSync(path.join(UPLOAD_DIR, f), sampleSvg(palettes[(i + k) % palettes.length], k));
        return { f, t: f };
      });
      const desc = `${s[0]}.\n\n• Vị trí thuận tiện, gần chợ, siêu thị, trường học.\n• Phòng sạch sẽ, thoáng mát, an ninh tốt.\n• Hợp đồng rõ ràng, có thể dọn vào ở ngay.\n\nLiên hệ hotline để được dẫn xem phòng miễn phí.`;
      const t = new Date(Date.now() - i * 36e5 * 7).toISOString();
      const r = ins.run('', s[0], slugify(s[0]), s[1], s[2], s[2], s[3], s[4], s[5], s[6], 'TP. Hồ Chí Minh',
        s[1] === 5 ? 3 : s[1] === 4 ? 2 : 1, s[1] === 5 ? 3 : 1, s[1] === 6 ? 1 : 2,
        '3.800đ/kWh', '100.000đ/người', '150.000đ/phòng', 'Miễn phí', desc,
        JSON.stringify(s[7].map((x) => amIds[x])), JSON.stringify(imgs), i === 6 ? 'rented' : 'available', s[8],
        'Chị Lan', '0909000000', '', t, t, 20 + ((i * 37) % 180));
      const extra = [
        ['DACOPO Văn Lang', 'Cô Lan', 'Miễn phí', 'Gác cao 1m8, cách ĐH Văn Lang 5 phút đi bộ.', 'available', 2],
        ['DACOPO Phú Nhuận', 'Anh Tuấn', '100k/xe', 'Ban công đón nắng sáng, gần chợ Phú Nhuận.', 'available', 1],
        ['DACOPO Bến Nghé', 'Chị Hà', '150k/xe', 'Dọn phòng 2 lần/tuần, view phố đi bộ.', 'soon', 3],
        ['Sunrise City', 'Anh Khoa', '200k/xe', 'View hồ bơi, có gym và siêu thị dưới toà.', 'available', 20],
        ['', 'Cô Ba', 'Miễn phí', 'Hẻm xe hơi, phù hợp gia đình 4–6 người.', 'available', 5],
        ['DACOPO Bến Nghé', 'Chị Hà', 'Miễn phí', 'Giá rẻ nhất khu trung tâm, máy lạnh mới.', 'available', 18],
        ['DACOPO Tân Bình', 'Chị My', 'Miễn phí 1 xe', 'Cửa sổ lớn, gần chợ Tân Bình.', 'rented', 9],
        ['DACOPO Văn Lang', 'Cô Lan', 'Miễn phí', 'Cho nuôi mèo, gác cao thoáng.', 'available', 4],
      ][i];
      db.prepare(`UPDATE listings SET project = ?, owner_name = ?, owner_phone = ?, parking_fee = ?, highlights = ?, status = ?, commission = ?,
        available_from = ?, checked_at = ? WHERE id = ?`).run(extra[0], extra[1], '09xx xxx ' + (111 * (i + 1)).toString().slice(-3), extra[2], extra[3], extra[4],
        i % 2 ? '50% tháng đầu' : '40%', extra[4] === 'soon' ? new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10) : '',
        new Date(Date.now() - extra[5] * 864e5).toISOString(), Number(r.lastInsertRowid));
      finalizeListing(Number(r.lastInsertRowid));
    });
  });
}

function sampleSvg([a, b], variant) {
  const shapes = [
    `<rect x="250" y="250" width="300" height="230" rx="14" fill="#fff" opacity=".92"/><rect x="290" y="300" width="80" height="80" rx="8" fill="${a}" opacity=".5"/><rect x="430" y="300" width="80" height="80" rx="8" fill="${b}" opacity=".7"/><rect x="370" y="400" width="60" height="80" rx="6" fill="${a}"/><path d="M230 260 L400 150 L570 260Z" fill="#fff"/>`,
    `<rect x="200" y="330" width="400" height="90" rx="20" fill="#fff" opacity=".95"/><rect x="230" y="280" width="140" height="70" rx="18" fill="#fff"/><rect x="430" y="280" width="140" height="70" rx="18" fill="#fff"/><rect x="215" y="420" width="18" height="40" fill="#fff"/><rect x="567" y="420" width="18" height="40" fill="#fff"/><circle cx="620" cy="160" r="50" fill="#fff" opacity=".6"/>`,
    `<rect x="230" y="190" width="340" height="290" rx="16" fill="#fff" opacity=".9"/><rect x="260" y="220" width="130" height="230" rx="8" fill="${b}" opacity=".6"/><rect x="410" y="220" width="130" height="230" rx="8" fill="${a}" opacity=".45"/><line x1="325" y1="220" x2="325" y2="450" stroke="#fff" stroke-width="6"/><line x1="475" y1="220" x2="475" y2="450" stroke="#fff" stroke-width="6"/>`,
  ][variant % 3];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 560"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><pattern id="p" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="2" fill="#fff" opacity=".18"/></pattern></defs><rect width="800" height="560" fill="url(#g)"/><rect width="800" height="560" fill="url(#p)"/><circle cx="120" cy="480" r="160" fill="#fff" opacity=".08"/>${shapes}<text x="400" y="530" font-family="Arial" font-size="20" fill="#fff" opacity=".85" text-anchor="middle">Ảnh minh hoạ – DACOPO</text></svg>`;
}

for (const [table, fill] of [['tips', seedTips], ['samples', seedSamples]]) if (freshTables.has(table)) fill();
seed();
{
  const SAMPLE_GEO = { 'Phòng trọ mới xây có gác': [10.8045, 106.7148], 'Căn hộ mini 1PN full nội thất': [10.7990, 106.6905], 'Studio dịch vụ cao cấp': [10.7766, 106.7030],
    'Căn hộ 2PN chung cư Sunrise': [10.7420, 106.7005], 'Nhà nguyên căn 1 trệt 2 lầu': [10.8255, 106.6935], 'Sleepbox ở ghép sạch sẽ': [10.7915, 106.6905],
    'Phòng trọ giá rẻ có cửa sổ': [10.7905, 106.6560], 'Duplex mini có gác cao': [10.8560, 106.7590] };
  for (const r of db.prepare('SELECT id, title FROM listings WHERE is_sample = 1 AND lat IS NULL').all()) {
    const k = Object.keys(SAMPLE_GEO).find((t) => r.title.startsWith(t));
    if (k) db.prepare('UPDATE listings SET lat = ?, lng = ? WHERE id = ?').run(...SAMPLE_GEO[k], r.id);
  }
}
for (const r of db.prepare('SELECT id FROM listings').all()) finalizeListing(r.id);
