'use strict';
const { parseJSON, str } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError } = require('../utils/http');
const { getSettings } = require('../models/settings');

const AI_MODEL = 'claude-opus-5-5';
const aiKey = () => getSettings().ai_api_key || process.env.ANTHROPIC_API_KEY || '';
const ROOM_FIELDS = {
  code: 'string', title: 'string', category: 'string', project: 'string', address: 'string', ward: 'string', district: 'string', city: 'string',
  price: 'integer', deposit: 'integer', area: 'number', bedrooms: 'integer', bathrooms: 'integer', max_people: 'integer', floor: 'string',
  electricity_price: 'string', water_price: 'string', service_fee: 'string', internet_fee: 'string', parking_fee: 'string',
  description: 'string', highlights: 'string', available_from: 'string', owner_name: 'string', owner_phone: 'string', commission: 'string',
  note: 'string', video_url: 'string', status: 'string',
};
const AI_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['message', 'rooms'],
  properties: {
    message: { type: 'string' },
    rooms: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: [...Object.keys(ROOM_FIELDS), 'amenities', 'images', 'source', 'warnings'],
        properties: {
          ...Object.fromEntries(Object.entries(ROOM_FIELDS).map(([k, t]) => [k, { type: t }])),
          amenities: { type: 'array', items: { type: 'string' } },
          images: { type: 'array', items: { type: 'string' } },
          source: { type: 'string' },
          warnings: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
};
function aiSystemPrompt() {
  const cats = db.prepare('SELECT name FROM categories ORDER BY sort, id').all().map((c) => c.name);
  const ams = db.prepare('SELECT name FROM amenities ORDER BY sort, id').all().map((a) => a.name);
  return `Bạn là trợ lý nhập phòng cho DACOPO – công ty cho thuê phòng trọ, căn hộ tại Việt Nam. Quản trị viên gửi cho bạn nội dung các tệp trong một thư mục trên máy tính (bảng tính, văn bản, ghi chú) cùng danh sách đường dẫn ảnh. Nhiệm vụ: trích ra danh sách phòng để nhập vào kho phòng.

Quy tắc:
- Mỗi phòng cho thuê riêng là một phần tử trong "rooms". Nếu một dự án/toà nhà có nhiều phòng (nhiều mã, nhiều dòng, nhiều thư mục con), tách thành nhiều phòng và điền "project" là tên toà nhà/dự án.
- Chỉ dùng thông tin có trong tệp. Không bịa. Ô không có dữ liệu: chuỗi rỗng "" hoặc số 0. "warnings" ghi ngắn gọn điều còn thiếu hoặc chưa chắc (ví dụ "Chưa có giá", "Giá ghi 4tr5 – đã hiểu là 4.500.000").
- price, deposit: số nguyên tiền đồng/tháng (4tr5 = 4500000; 4,5 triệu = 4500000; 12tr = 12000000). area: m² (số). bedrooms/bathrooms mặc định 1 nếu là phòng đơn/studio và không ghi rõ; max_people 0 nếu không rõ.
- electricity_price, water_price, service_fee, internet_fee, parking_fee: ghi nguyên văn dạng ngắn, ví dụ "3.800đ/kWh", "100k/người", "Miễn phí".
- category: chọn đúng MỘT tên trong danh mục sau: ${cats.join(' | ')}. amenities: chỉ dùng tên trong danh sách tiện ích: ${ams.join(' | ')}.
- district dạng "Quận 1", "Bình Thạnh", "Thủ Đức"…; city mặc định "${getSettings().default_city}" nếu không ghi.
- title: tiêu đề hấp dẫn, tự nhiên, ≤ 90 ký tự (ví dụ "Studio ban công 30m² full nội thất gần Landmark 81"). description: 2–5 câu mô tả từ dữ liệu có thật, xuống dòng giữa các ý. highlights: 1 câu điểm nổi bật.
- code: mã phòng nếu tệp có (ví dụ "BT-012", "P301"), không có thì "". status: "available" (còn trống), "soon" (sắp trống), "rented" (đã thuê) – mặc định "available". available_from: YYYY-MM-DD nếu có ngày trống.
- owner_name, owner_phone, commission: thông tin nội bộ về chủ nhà/hoa hồng nếu tệp có.
- images: chọn các đường dẫn ảnh (đúng nguyên văn trong danh sách) thuộc về phòng đó – dựa vào thư mục con, tên tệp chứa mã phòng/số phòng, hoặc nếu cả thư mục chỉ có một phòng thì lấy tất cả ảnh. Ảnh dùng chung của toà nhà (mặt tiền, sảnh…) có thể gắn cho mọi phòng của toà đó. Không đoán bừa khi không có căn cứ.
- source: đường dẫn tệp chính đã lấy thông tin.
- message: 1–3 câu tiếng Việt gửi quản trị viên tóm tắt đã tìm thấy gì và cần họ kiểm tra gì.
- Nếu có "Bản nháp hiện tại" và "Yêu cầu chỉnh sửa": trả về toàn bộ danh sách phòng SAU KHI đã sửa theo yêu cầu (giữ nguyên những gì không được yêu cầu sửa).`;
}
async function callClaude(system, userText, docs = [], opt = {}) {
  const key = aiKey();
  if (!key) throw new HttpError(400, 'Chưa có khoá API Claude. Vào Cài đặt → Trợ lý AI để dán khoá, hoặc dùng chế độ "Đọc nhanh (không AI)".');
  const body = {
    model: AI_MODEL, max_tokens: opt.maxTokens || 16000, stream: true, system,
    messages: [{ role: 'user', content: docs.length ? [...docs, { type: 'text', text: userText }] : userText }],
    output_config: { effort: opt.effort || 'medium', format: { type: 'json_schema', schema: opt.schema || AI_SCHEMA } },
  };
  const send = (withFallback) => fetch((process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '') + '/v1/messages', {
    method: 'POST', signal: AbortSignal.timeout(300000),
    headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21', 'content-type': 'application/json',
      ...(withFallback ? { 'anthropic-beta': 'server-side-fallback-2026-07-01' } : {}) },
    body: JSON.stringify(withFallback ? { ...body, fallbacks: 'default' } : body),
  });
  let res;
  try {
    res = await send(true);
    if (res.status === 400) {
      const t = await res.text();
      if (!/fallback/i.test(t)) throw new HttpError(400, 'Claude API từ chối yêu cầu: ' + str(parseJSON(t, {})?.error?.message || t, 300));
      res = await send(false);
    }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, 'Không kết nối được Claude API (' + (e.name === 'TimeoutError' ? 'quá thời gian chờ' : e.message) + '). Kiểm tra mạng của máy chạy DACOPO.');
  }
  if (!res.ok) {
    const t = await res.text();
    const msg = parseJSON(t, {})?.error?.message || t;
    if (res.status === 401) throw new HttpError(400, 'Khoá API Claude không đúng hoặc đã bị thu hồi. Hãy kiểm tra lại trong Cài đặt.');
    if (res.status === 429) throw new HttpError(429, 'Claude API đang giới hạn tần suất – vui lòng thử lại sau ít phút.');
    throw new HttpError(502, `Claude API lỗi ${res.status}: ${str(msg, 300)}`);
  }
  const blocks = {}; let stop = '', buf = '';
  const dec = new TextDecoder();
  const handle = (ev) => {
    if (ev.type === 'content_block_start') blocks[ev.index] = { type: ev.content_block?.type, text: ev.content_block?.text || '' };
    else if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') (blocks[ev.index] ||= { type: 'text', text: '' }).text += ev.delta.text;
    else if (ev.type === 'message_delta' && ev.delta?.stop_reason) stop = ev.delta.stop_reason;
    else if (ev.type === 'error') throw new HttpError(502, 'Claude API lỗi: ' + (ev.error?.message || 'không rõ'));
  };
  for await (const chunk of res.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const raw = buf.slice(0, i); buf = buf.slice(i + 2);
      const data = raw.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
      if (data) handle(parseJSON(data, {}));
    }
  }
  if (stop === 'refusal') throw new HttpError(422, opt.refusal || 'Claude từ chối xử lý nội dung này. Hãy kiểm tra lại tệp hoặc dùng chế độ "Đọc nhanh (không AI)".');
  if (stop === 'max_tokens') throw new HttpError(422, opt.tooLong || 'Thư mục có quá nhiều phòng cho một lần đọc. Hãy chia nhỏ thư mục (khoảng 30–40 phòng mỗi lần) rồi thử lại.');
  const text = Object.keys(blocks).sort((a, b) => a - b).map((k) => blocks[k]).filter((b) => b.type === 'text').map((b) => b.text).join('');
  const out = parseJSON(text, null);
  if (!out || !(opt.check ? opt.check(out) : Array.isArray(out.rooms))) throw new HttpError(502, 'Không đọc được kết quả từ Claude, vui lòng thử lại.');
  return out;
}

module.exports = { AI_MODEL, aiKey, ROOM_FIELDS, aiSystemPrompt, callClaude };
