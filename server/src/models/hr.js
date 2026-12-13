'use strict';
const { int, str } = require('../utils/text');
const { HttpError } = require('../utils/http');

const HR_STATUS = { probation: 'Thử việc', official: 'Chính thức', parttime: 'Bán thời gian', leave: 'Tạm nghỉ', quit: 'Đã nghỉ việc' };

function hrInput(b) {
  const full_name = str(b.full_name, 80);
  if (full_name.length < 2) throw new HttpError(400, 'Vui lòng nhập họ tên nhân viên');
  const d = (k) => { const v = str(b[k], 10); if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new HttpError(400, 'Ngày không hợp lệ'); return v; };
  const email = str(b.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Email chưa đúng');
  return { full_name, phone: str(b.phone, 30), email, position: str(b.position, 80), department: str(b.department, 80), status: HR_STATUS[b.status] ? b.status : 'official',
    start_date: d('start_date'), end_date: d('end_date'), birthday: d('birthday'), id_number: str(b.id_number, 30), address: str(b.address, 200),
    emergency: str(b.emergency, 200), bank: str(b.bank, 120), target_posts: Math.max(0, Math.min(500, int(b.target_posts, 0))), note: str(b.note, 2000),
    user_id: int(b.user_id) || null };
}

module.exports = { HR_STATUS, hrInput };
