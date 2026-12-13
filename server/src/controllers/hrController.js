'use strict';
const { dayAgo, int, now, vnToday } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError, readBody, send } = require('../utils/http');
const { ROLES } = require('../middlewares/auth');
const { SEC_KINDS } = require('../middlewares/firewall');
const { ONLINE_MS, activeAdmins } = require('../models/user');
const { HR_STATUS, hrInput } = require('../models/hr');

const getEmployees = () => {
  const on = Date.now() - ONLINE_MS, today = vnToday(), d7 = dayAgo(6), d30 = dayAgo(29);
  const iso7 = new Date(Date.now() - 7 * 864e5).toISOString(), iso30 = new Date(Date.now() - 30 * 864e5).toISOString(), isoToday = today + 'T00:00:00+07:00';
  const t0 = new Date(isoToday).toISOString();
  const rows = db.prepare(`SELECT h.*, u.username, COALESCE(u.role,'admin') role, COALESCE(u.active,1) active, u.last_login, u.display_name
    FROM hr_staff h LEFT JOIN users u ON u.id = h.user_id ORDER BY CASE h.status WHEN 'quit' THEN 1 ELSE 0 END, h.full_name`).all();
  const noProfile = db.prepare(`SELECT u.id user_id, u.username, u.display_name, COALESCE(u.role,'admin') role, COALESCE(u.active,1) active, u.last_login
    FROM users u WHERE NOT EXISTS (SELECT 1 FROM hr_staff h WHERE h.user_id = u.id) ORDER BY u.id`).all();
  const st = (uid) => uid ? {
    online: !!db.prepare('SELECT 1 FROM sessions WHERE user_id = ? AND last_seen > ? LIMIT 1').get(uid, on),
    last_seen: (db.prepare('SELECT MAX(last_seen) m FROM sessions WHERE user_id = ?').get(uid).m || 0),
    min_today: db.prepare('SELECT COALESCE(SUM(minutes),0) n FROM usage_daily WHERE user_id = ? AND day = ?').get(uid, today).n,
    min7: db.prepare('SELECT COALESCE(SUM(minutes),0) n FROM usage_daily WHERE user_id = ? AND day >= ?').get(uid, d7).n,
    min30: db.prepare('SELECT COALESCE(SUM(minutes),0) n FROM usage_daily WHERE user_id = ? AND day >= ?').get(uid, d30).n,
    days30: db.prepare('SELECT COUNT(DISTINCT day) n FROM usage_daily WHERE user_id = ? AND day >= ?').get(uid, d30).n,
    first_today: db.prepare('SELECT MIN(first_at) m FROM usage_daily WHERE user_id = ? AND day = ?').get(uid, today).m || '',
    shares_today: db.prepare('SELECT COUNT(*) n FROM sale_shares WHERE user_id = ? AND created_at >= ?').get(uid, t0).n,
    shares7: db.prepare('SELECT COUNT(*) n FROM sale_shares WHERE user_id = ? AND created_at >= ?').get(uid, iso7).n,
    shares30: db.prepare('SELECT COUNT(*) n FROM sale_shares WHERE user_id = ? AND created_at >= ?').get(uid, iso30).n,
    logins30: db.prepare("SELECT COUNT(*) n FROM security_log s JOIN users u ON u.username = s.username WHERE u.id = ? AND s.kind = 'login_ok' AND s.at >= ?").get(uid, iso30).n,
  } : {};
  const fix = (x) => ({ ...x, last_seen: x.last_seen ? new Date(x.last_seen).toISOString() : '' });
  return {
    statuses: HR_STATUS, roles: ROLES,
    staff: rows.map((r) => fix({ ...r, ...st(r.user_id) })),
    no_profile: noProfile.map((r) => fix({ ...r, ...st(r.user_id) })),
  };
};

const createEmployee = async ({ req }) => {
  const d = hrInput(await readBody(req, 2e4));
  if (d.user_id && db.prepare('SELECT 1 FROM hr_staff WHERE user_id = ?').get(d.user_id)) throw new HttpError(400, 'Tài khoản này đã có hồ sơ nhân sự');
  if (d.user_id && !db.prepare('SELECT 1 FROM users WHERE id = ?').get(d.user_id)) throw new HttpError(400, 'Tài khoản không tồn tại');
  const k = Object.keys(d);
  const r = db.prepare(`INSERT INTO hr_staff (${k.join(',')}, created_at, updated_at) VALUES (${k.map(() => '?').join(',')}, ?, ?)`).run(...Object.values(d), now(), now());
  return { ok: true, id: Number(r.lastInsertRowid) };
};

const updateEmployee = async ({ req, params, user }) => {
  const id = int(params.id), cur = db.prepare('SELECT * FROM hr_staff WHERE id = ?').get(id);
  if (!cur) throw new HttpError(404, 'Không tìm thấy hồ sơ');
  const b = await readBody(req, 2e4), d = hrInput(b);
  if (d.user_id && db.prepare('SELECT 1 FROM hr_staff WHERE user_id = ? AND id != ?').get(d.user_id, id)) throw new HttpError(400, 'Tài khoản này đã gắn với hồ sơ khác');
  db.prepare(`UPDATE hr_staff SET ${Object.keys(d).map((k) => k + ' = ?').join(', ')}, updated_at = ? WHERE id = ?`).run(...Object.values(d), now(), id);
  if (d.status === 'quit' && d.user_id && b.lock_account !== false) {
    const u = db.prepare("SELECT COALESCE(role,'admin') role FROM users WHERE id = ?").get(d.user_id);
    if (u && d.user_id !== user.id && (u.role !== 'admin' || activeAdmins(d.user_id))) {
      db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(d.user_id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(d.user_id);
      return { ok: true, locked: true };
    }
  }
  return { ok: true };
};

const deleteEmployee = ({ params }) => { db.prepare('DELETE FROM hr_staff WHERE id = ?').run(int(params.id)); return { ok: true }; };

const getEmployeeDetail = ({ params, query }) => {
  const h = db.prepare('SELECT h.*, u.username, COALESCE(u.role,\'admin\') role FROM hr_staff h LEFT JOIN users u ON u.id = h.user_id WHERE h.id = ?').get(int(params.id));
  if (!h) throw new HttpError(404, 'Không tìm thấy hồ sơ');
  const days = Math.min(90, Math.max(7, int(query.days, 30)));
  const list = []; for (let i = days - 1; i >= 0; i--) list.push(dayAgo(i));
  const use = h.user_id ? db.prepare('SELECT day, app, minutes, first_at, last_at FROM usage_daily WHERE user_id = ? AND day >= ?').all(h.user_id, list[0]) : [];
  const shares = h.user_id ? db.prepare("SELECT substr(datetime(created_at, '+7 hours'), 1, 10) d, COUNT(*) n FROM sale_shares WHERE user_id = ? AND created_at >= ? GROUP BY d").all(h.user_id, new Date(Date.now() - (days + 1) * 864e5).toISOString()) : [];
  const sm = Object.fromEntries(shares.map((r) => [r.d, r.n]));
  const series = list.map((d) => {
    const u = use.filter((x) => x.day === d);
    return { day: d, sale: u.filter((x) => x.app === 'sale').reduce((a, x) => a + x.minutes, 0), pm: u.filter((x) => x.app === 'pm').reduce((a, x) => a + x.minutes, 0),
      admin: u.filter((x) => x.app === 'admin').reduce((a, x) => a + x.minutes, 0), shares: sm[d] || 0,
      first: u.map((x) => x.first_at).sort()[0] || '', last: u.map((x) => x.last_at).sort().pop() || '' };
  });
  const logins = h.username ? db.prepare("SELECT at, ip, kind, detail FROM security_log WHERE username = ? AND kind IN ('login_ok','login_fail','lockout','password_change','session_revoke','account') ORDER BY id DESC LIMIT 40").all(h.username).map((l) => ({ ...l, kind_name: SEC_KINDS[l.kind] || l.kind })) : [];
  const recent = h.user_id ? db.prepare('SELECT created_at, group_name, listing_codes, post_url FROM sale_shares WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(h.user_id) : [];
  return { staff: h, series, logins, recent };
};

const exportTimesheet = ({ req, res, query }) => {
  const month = /^\d{4}-\d{2}$/.test(query.month || '') ? query.month : vnToday().slice(0, 7);
  const [y, m] = month.split('-').map(Number), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const days = Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const staff = db.prepare(`SELECT h.full_name, h.position, h.status, h.user_id, u.username FROM hr_staff h LEFT JOIN users u ON u.id = h.user_id ORDER BY h.full_name`).all();
  const q = db.prepare('SELECT day, SUM(minutes) m FROM usage_daily WHERE user_id = ? AND day LIKE ? GROUP BY day');
  const sh = db.prepare("SELECT COUNT(*) n FROM sale_shares WHERE user_id = ? AND substr(datetime(created_at, '+7 hours'), 1, 7) = ?");
  const c = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const head = ['Họ tên', 'Tài khoản', 'Vị trí', 'Trạng thái', ...days.map((d) => d.slice(8) + '/' + d.slice(5, 7)), 'Số ngày làm', 'Tổng giờ', 'Bài đã đăng'];
  const lines = staff.map((s) => {
    const mm = s.user_id ? Object.fromEntries(q.all(s.user_id, month + '%').map((r) => [r.day, r.m])) : {};
    const tot = Object.values(mm).reduce((a, b) => a + b, 0);
    return [s.full_name, s.username || '', s.position, HR_STATUS[s.status] || '', ...days.map((d) => mm[d] ? (mm[d] / 60).toFixed(1) : ''),
      Object.keys(mm).length, (tot / 60).toFixed(1), s.user_id ? sh.get(s.user_id, month).n : 0];
  });
  const csv = String.fromCharCode(0xfeff) + [[`Bảng chấm công tháng ${m}/${y} – số giờ sử dụng web (tự ghi nhận khi trang đang mở và có thao tác)`], head, ...lines].map((r) => r.map(c).join(',')).join('\r\n');
  send(req, res, 200, csv, 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="cham-cong-${month}.csv"`, 'Cache-Control': 'no-store' });
};

module.exports = { getEmployees, createEmployee, updateEmployee, deleteEmployee, getEmployeeDetail, exportTimesheet };
