'use strict';
const { db } = require('../config/database');

const DEFAULT_SETTINGS = {
  site_maintenance: '0', maintenance_msg: '', page_sale_off: '0', page_pm_off: '0', complaint_on: '1',
  remind_days: '7',
  remind_template: 'Dạ chào anh/chị {chu_nha}, em là {nguoi_gui} bên {ten_web} ạ. Bên em đang nhận khách cho {du_an}: {phong}. Anh/chị cho em hỏi các phòng này hiện còn trống không, giá và tình trạng có gì thay đổi không ạ? Em cảm ơn anh/chị nhiều!',
  site_name: 'DACOPO',
  tagline: 'Phòng đẹp, giá thật, dọn vào ngay',
  hero_title: 'Tìm chỗ ở ưng ý chỉ trong vài phút',
  hero_subtitle: 'Phòng trọ, căn hộ mini, căn hộ dịch vụ được kiểm duyệt kỹ lưỡng – hình ảnh thật, giá minh bạch, hỗ trợ xem phòng miễn phí.',
  hotline: '0909 000 000',
  zalo: '0909000000',
  email: 'lienhe@dacopo.vn',
  address: '123 Đường Mẫu, Quận 1, TP. Hồ Chí Minh',
  facebook: '',
  working_hours: '8:00 – 21:00, tất cả các ngày',
  default_city: 'TP. Hồ Chí Minh',
  post_name: '', post_phone: '', post_zalo: '1', post_hashtags: '#chothuephong #phongtrohcm', post_signature: '', post_template: '',
  promise_title: 'Ở đâu cũng được, miễn là *ưng ý*.',
  promise_text: 'Bạn cần tư vấn chọn phòng? Gọi cho chúng tôi – tư vấn miễn phí, dẫn xem phòng tận nơi.',
  promise_items: 'Ảnh thật, giá thật | Mỗi phòng được nhân viên kiểm tra định kỳ; phòng đã cho thuê được gỡ khỏi trang.\nKhông phí ẩn | Điện, nước, internet, gửi xe, phí dịch vụ đều hiển thị ngay trên trang phòng.\nPhản hồi nhanh | Để lại số điện thoại, chúng tôi gọi lại trong giờ làm việc ({gio_lam_viec}).',
  company_name: '', tax_code: '', business_license: '', legal_rep: '',
  stat_rented_base: '0',
  ai_api_key: '',
  about: 'DACOPO là đơn vị quản lý và cho thuê phòng trọ, căn hộ dịch vụ với hàng trăm phòng được chăm chút. Chúng tôi cam kết thông tin rõ ràng, hợp đồng minh bạch và hỗ trợ khách thuê tận tâm.',
};

const qSetting = db.prepare('SELECT value FROM settings WHERE key = ?');
const getSettings = () => {
  const out = { ...DEFAULT_SETTINGS };
  for (const r of db.prepare('SELECT key, value FROM settings').all()) out[r.key] = r.value;
  return out;
};

module.exports = { DEFAULT_SETTINGS, qSetting, getSettings };
