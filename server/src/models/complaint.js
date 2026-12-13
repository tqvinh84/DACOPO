'use strict';

const COMPLAINT_KINDS = { room: 'Phòng không đúng mô tả', price: 'Giá / chi phí phát sinh', staff: 'Thái độ nhân viên', owner: 'Chủ nhà', deposit: 'Tiền cọc / hoàn cọc', service: 'Dịch vụ / hỗ trợ', other: 'Khác' };
const COMPLAINT_STATUS = { new: 'Mới tiếp nhận', processing: 'Đang xử lý', resolved: 'Đã giải quyết', rejected: 'Không đủ cơ sở' };

module.exports = { COMPLAINT_KINDS, COMPLAINT_STATUS };
