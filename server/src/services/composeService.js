'use strict';
const { parseJSON, pick, shuffle, str } = require('../utils/text');
const { db } = require('../config/database');
const { getSettings } = require('../models/settings');
const { SPEC_RE } = require('../models/sale');

const SPEC_RE_G = new RegExp(SPEC_RE.source, 'giu');
const EMOJI_RE = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}\u{1F1E6}-\u{1F1FF}]/gu;
const POST_TONES = {
  friendly: 'thân thiện, gần gũi như người quen giới thiệu', pro: 'chuyên nghiệp, rõ ràng, đáng tin cậy', short: 'ngắn gọn, đi thẳng vào ý',
  hot: 'thu hút, tạo cảm giác phòng đẹp dễ hết (không phóng đại, không bịa)', student: 'trẻ trung, hợp sinh viên / người mới đi làm', family: 'ấm áp, hợp cặp đôi / gia đình nhỏ',
};
const POST_PLATFORMS = {
  facebook: 'bài đăng trong hội nhóm Facebook cho thuê phòng', zalo: 'tin nhắn / nhật ký Zalo gửi khách quen – lịch sự, ngắn, xưng em – anh/chị',
  tiktok: 'chú thích (caption) cho video TikTok / Reels – rất ngắn, 1–3 dòng', chotot: 'tin rao vặt (Chợ Tốt, Nhà Tốt…) – rõ ràng, lịch sự, ít biểu tượng cảm xúc',
};
const COMPOSE_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['intro', 'body', 'outro', 'note'],
  properties: { intro: { type: 'string' }, body: { type: 'string' }, outro: { type: 'string' }, note: { type: 'string' } },
};
function stripSpecs(t) {
  let removed = 0;
  const lines = String(t || '').replace(/\r/g, '').split('\n').map((line) => {
    if (!SPEC_RE.test(line)) return line;
    const keep = line.split(/(?<=[.!?…;])\s+/).filter((x) => { const bad = SPEC_RE.test(x); if (bad) removed++; return !bad; });
    return keep.join(' ');
  });
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text, removed };
}
const noEmoji = (t) => String(t).replace(EMOJI_RE, '').replace(/[ \t]{2,}/g, ' ').replace(/^ +/gm, '').trim();

const cleanFact = (t) => String(t || '').replace(SPEC_RE_G, '').replace(/\s+([,.;])/g, '$1').replace(/\s{2,}/g, ' ').trim();
function roomFacts(rows) {
  const amen = new Map(db.prepare('SELECT id, name FROM amenities').all().map((a) => [a.id, a.name]));
  const prices = rows.map((r) => r.price).filter(Boolean);
  const tier = (p) => (p < 3.5e6 ? 'bình dân' : p < 7e6 ? 'tầm trung' : p < 15e6 ? 'khá cao' : 'cao cấp');
  const rooms = rows.map((r) => ({
    code: r.code, loai: r.category_name || '', ten: cleanFact(r.title), du_an: r.project || '',
    duong: String(r.address || '').replace(/^\s*(số\s*)?\d[\w/\-.]*\s+/i, '').trim(), phuong: r.ward || '', quan: r.district || '', thanh_pho: r.city || '',
    phan_khuc_gia: r.price ? tier(r.price) : '', nhieu_phong_ngu: r.bedrooms > 1,
    tien_ich: parseJSON(r.amenities, []).map((id) => amen.get(id)).filter(Boolean),
    diem_noi_bat: cleanFact(r.highlights), mo_ta: cleanFact(str(r.description, 900)),
    tinh_trang: r.status === 'soon' ? 'sắp trống' + (r.available_from ? ' từ ' + r.available_from.split('-').reverse().join('/') : '') : 'đang trống',
  }));
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  return { rooms, cats: uniq(rooms.map((r) => r.loai)), districts: uniq(rooms.map((r) => r.quan)), amen: uniq(rooms.flatMap((r) => r.tien_ich)), prices };
}
function contactBlock(user, platform) {
  const s = getSettings();
  const u = db.prepare('SELECT display_name, username, phone FROM users WHERE id = ?').get(user.id) || {};
  const phone = u.phone || s.hotline;
  return [`📞 Liên hệ xem phòng: ${u.display_name || u.username}${phone ? ' – ' + phone + ' (Zalo)' : ''}`, s.post_signature, platform === 'chotot' ? '' : s.post_hashtags].filter(Boolean).join('\n');
}
function templateCompose(rows, tone, platform, prev = {}) {
  const differ = (arr, old) => { const rest = arr.filter((x) => x.trim() !== String(old || '').trim()); return pick(rest.length ? rest : arr); };
  const F = roomFacts(rows);
  const many = rows.length > 1, r0 = F.rooms[0];
  const cat = (F.cats.length === 1 ? F.cats[0] : 'Phòng') || 'Phòng';
  const place = F.districts.slice(0, 3).join(', ') || r0.phuong || 'trung tâm';
  const INTRO = many ? [
    `📢 Cập nhật phòng trống mới nhất khu ${place}`, `🏡 Tổng hợp phòng đẹp đang trống tại ${place} – hình thật`, `✨ Danh sách phòng vừa trống khu ${place}, mời mọi người tham khảo`,
    `🔑 Phòng trống tuần này khu ${place} – xem là ưng`, `🌿 Mời mọi người xem các phòng sạch đẹp vừa trống ở ${place}`,
    `📍 ${place}: cập nhật phòng trống mới, dọn vào ở được ngay`, `✨ Phòng đẹp khu ${place} cho ai đang tìm chỗ ở – hình thật, xem phòng miễn phí`,
  ] : {
    friendly: [`🌿 ${cat} ${place} vừa trống, phòng xinh lắm mọi người ơi!`, `✨ Ai đang tìm chỗ ở khu ${place} thì xem ngay ${cat.toLowerCase()} này nha`, `🏡 ${cat} mới trống ở ${place} – sạch đẹp, dọn vào ở liền`],
    pro: [`${cat} cho thuê tại ${place} – hình thật, thông tin rõ ràng`, `Cho thuê ${cat.toLowerCase()} khu ${place}, hợp đồng minh bạch`, `🏢 ${cat} ${place} – sẵn sàng bàn giao`],
    short: [`${cat} ${place} – trống, vào ở ngay`, `🔑 ${cat} khu ${place} đang trống`, `Còn ${cat.toLowerCase()} đẹp khu ${place}`],
    hot: [`🔥 ${cat.toUpperCase()} ${place.toUpperCase()} VỪA TRỐNG – XEM LÀ ƯNG`, `🔥 Phòng đẹp khu ${place} vừa trả, ai nhanh tay thì còn`, `⚡ ${cat} ${place} vừa trống, xem phòng ngay hôm nay`],
    student: [`🎒 ${cat} khu ${place} hợp sinh viên & người mới đi làm`, `📚 Tìm chỗ ở gọn gàng khu ${place}? Có ngay ${cat.toLowerCase()} này`, `✨ ${cat} xinh khu ${place} cho các bạn trẻ`],
    family: [`🏠 ${cat} ấm cúng khu ${place} cho cặp đôi / gia đình nhỏ`, `👨‍👩‍👧 ${cat} rộng rãi, yên tĩnh tại ${place}`, `🌤 Không gian sống thoải mái tại ${place} – ${cat.toLowerCase()} vừa trống`],
  }[tone] || [];
  const SUIT = { student: 'Hợp sinh viên, người mới đi làm cần chỗ ở gọn gàng, tiện đi lại.', family: 'Không gian ấm cúng, yên tĩnh – phù hợp cặp đôi hoặc gia đình nhỏ.',
    pro: 'Thông tin minh bạch, hợp đồng rõ ràng, hỗ trợ xem phòng nhanh.', friendly: 'Chủ nhà thân thiện, khu dân cư an ninh, giờ giấc thoải mái.',
    hot: 'Phòng đẹp như thế này thường có người cọc rất nhanh.', short: '' };
  const body = [];
  if (many) {
    body.push(pick(['Toàn bộ phòng hình thật, thông tin cập nhật mới nhất.', 'Phòng sạch đẹp, hình thật, hỗ trợ xem phòng miễn phí.', 'Nhiều lựa chọn cho bạn so sánh, hình ảnh đúng thực tế.']));
    if (F.amen.length) body.push(`✔ Tiện ích nổi bật: ${shuffle(F.amen).slice(0, 5).join(', ')}`);
    if (SUIT[tone]) body.push(SUIT[tone]);
    body.push(pick(['Chi tiết từng phòng ngay bên dưới 👇', 'Xem thông tin từng phòng bên dưới nhé 👇', 'Thông số từng phòng mình để bên dưới 👇']));
  } else {
    const loc = [r0.duong && 'đường ' + r0.duong, r0.phuong, r0.quan].filter(Boolean).join(', ');
    if (r0.diem_noi_bat) body.push(`⭐ ${r0.diem_noi_bat}`);
    const hl = r0.diem_noi_bat.toLowerCase();
    const desc = r0.mo_ta.split(/\s*[\n•]+\s*|(?<=[.!?…])\s+/).map((x) => x.trim()).filter((x) => x.length > 8 && !hl.includes(x.toLowerCase().replace(/[.!…]+$/, '')));
    if (desc.length) body.push(desc.slice(0, 2).join(' '));
    if (loc) body.push(`📍 ${pick(['Vị trí', 'Nằm tại', 'Địa chỉ'])}: ${loc}${pick([' – thuận tiện đi lại.', ', khu dân cư yên tĩnh.', '.'])}`);
    if (r0.tien_ich.length) body.push(`✔ ${pick(['Có sẵn', 'Tiện ích', 'Phòng có'])}: ${shuffle(r0.tien_ich).slice(0, 6).join(', ')}`);
    if (r0.tinh_trang.startsWith('sắp')) body.push(`🗓 Phòng ${r0.tinh_trang} – giữ chỗ sớm để không lỡ.`);
    if (SUIT[tone]) body.push(SUIT[tone]);
  }
  const outro = differ([
    '👉 Nhắn tin hoặc gọi để được xem phòng miễn phí, có hỗ trợ xem buổi tối.', 'Anh chị quan tâm cứ nhắn mình, mình gửi thêm video và hẹn lịch xem nhé!',
    '💬 Bình luận hoặc nhắn riêng để nhận thêm hình và video thực tế.', 'Phòng đẹp thường được cọc nhanh, liên hệ sớm giúp mình nhé!',
  ], String(prev.outro || '').split('\n')[0]);
  let out = { intro: differ(INTRO, prev.intro), body: body.join('\n'), outro };
  if (platform === 'tiktok') out = { intro: out.intro, body: body.slice(0, 2).join('\n'), outro };
  return out;
}
function aiComposePrompt() {
  return `Bạn là người viết bài đăng cho thuê phòng (phòng trọ, căn hộ mini, chung cư) rất giỏi ở Việt Nam, viết cho nhân viên sale của ${getSettings().site_name}.
Bài đăng gồm 4 phần ghép theo thứ tự: MỞ BÀI → THÂN BÀI → [KHUNG THÔNG SỐ do hệ thống tự chèn] → KẾT BÀI → [thông tin liên hệ do hệ thống tự chèn]. Bạn chỉ viết mở bài, thân bài và kết bài.

QUY TẮC BẮT BUỘC
- TUYỆT ĐỐI không ghi con số về giá, tiền cọc, diện tích, số người ở, số phòng ngủ, giá điện/nước/dịch vụ (ví dụ "4tr5", "30m2", "2 người", "3.800đ"). Các thông số này đã nằm trong khung do hệ thống chèn ngay sau thân bài; nếu cần hãy nói "chi tiết bên dưới".
- Không ghi số điện thoại, tên người liên hệ, đường link, hashtag – hệ thống tự thêm ở cuối.
- Chỉ dùng thông tin có trong dữ liệu phòng. Không bịa tên trường học, chợ, công ty, khoảng cách, nội thất hay tiện ích không có trong dữ liệu.
- Viết tiếng Việt tự nhiên như người thật đăng bài, có dấu đầy đủ, xuống dòng hợp lý để dễ đọc trên điện thoại.

CẤU TRÚC
- Mở bài: 1–2 dòng gây chú ý, nêu loại phòng và khu vực (quận/phường). Có thể dùng 1 biểu tượng cảm xúc đầu dòng.
- Thân bài: 3–6 dòng ngắn: cảm giác khi ở, điểm nổi bật, vị trí thuận tiện (theo dữ liệu), tiện ích nổi bật, hợp với ai. Có thể dùng gạch đầu dòng "✔", "-", hoặc biểu tượng, mỗi dòng tối đa 1 biểu tượng. Nếu nhiều phòng: tóm tắt điểm chung và mời xem chi tiết từng phòng bên dưới.
- Kết bài: 1–2 câu kêu gọi nhắn tin / gọi để xem phòng (ví dụ hỗ trợ xem phòng, gửi thêm video).
- note: 1 câu mẹo ngắn cho sale khi đăng bài này (ví dụ nên đăng giờ nào, nên chọn ảnh bìa nào). Không lặp lại quy tắc ở trên.

TRÁNH BỊ FACEBOOK / HỘI NHÓM COI LÀ SPAM
- Mỗi lần viết phải khác câu chữ, khác cách mở đầu; nếu có "Bản trước", viết khác hẳn bản đó.
- Không viết HOA toàn bộ câu dài, không lặp từ khoá, không dồn nhiều biểu tượng cảm xúc, tránh các cụm hay bị lọc như "inbox", "ib ngay", "100%", "cam kết", "rẻ nhất", "giá sốc".

HỌC TỪ BÀI MẪU
- Nếu có "Bài mẫu", đó là các bài cho thuê đăng hiệu quả trong hội nhóm. Học giọng văn, cách mở đầu, nhịp câu, cách xuống dòng và dùng biểu tượng.
- KHÔNG chép nguyên câu, KHÔNG lấy thông tin phòng (địa chỉ, giá, tiện ích) từ bài mẫu.`;
}

module.exports = {
  POST_TONES, POST_PLATFORMS, COMPOSE_SCHEMA, stripSpecs, noEmoji, roomFacts, contactBlock, templateCompose,
  aiComposePrompt,
};
