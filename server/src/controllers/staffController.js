'use strict';
const { int, now, str, uaShort, vnToday } = require('../utils/text');
const { hashPassword } = require('../utils/password');
const { db } = require('../config/database');
const { HttpError, clientIp, readBody } = require('../utils/http');
const { APPS, ROLES, ROLE_HOME, appUrl } = require('../middlewares/auth');
const { SEC_KINDS, secLog } = require('../middlewares/firewall');
const { ONLINE_MS, USERNAME_RE, activeAdmins, pwCheck, roleIn } = require('../models/user');

const getStaff = ({ user }) => {
  const d7 = new Date(Date.now() - 7 * 864e5).toISOString(), on = Date.now() - ONLINE_MS, d30 = new Date(Date.now() - 30 * 864e5).toISOString();
  return db.prepare(`SELECT u.id, u.username, u.display_name, u.phone, u.email, u.note, COALESCE(u.active,1) active, COALESCE(u.role,'admin') role, u.id = ? me, u.created_at,
    COALESCE(u.totp_on,0) totp_on, COALESCE(u.must_change_pw,0) must_change_pw, u.last_login,
    (SELECT COUNT(*) FROM sessions WHERE user_id = u.id AND expires_at > ?) sessions,
    (SELECT MAX(last_seen) FROM sessions WHERE user_id = u.id) last_seen,
    (SELECT COUNT(*) FROM sessions WHERE user_id = u.id AND last_seen > ?) online,
    (SELECT COUNT(*) FROM security_log WHERE username = u.username AND kind = 'login_fail' AND at >= ?) fails7,
    (SELECT COUNT(*) FROM sale_posts WHERE user_id = u.id) posts,
    (SELECT COUNT(*) FROM sale_shares WHERE user_id = u.id) shares,
    (SELECT COUNT(*) FROM sale_shares WHERE user_id = u.id AND created_at >= ?) shares7,
    (SELECT MAX(created_at) FROM sale_shares WHERE user_id = u.id) last_share,
    (SELECT COALESCE(SUM(minutes),0) FROM usage_daily WHERE user_id = u.id AND day >= ?) minutes30,
    (SELECT id FROM hr_staff WHERE user_id = u.id) hr_id
    FROM users u ORDER BY CASE COALESCE(u.role,'admin') WHEN 'admin' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END, u.id`)
    .all(user.id, Date.now(), on, d7, d7, d30.slice(0, 10)).map((u) => ({ ...u, online: !!u.online, last_seen: u.last_seen ? new Date(u.last_seen).toISOString() : '' }));
};

const createStaff = async ({ req, user }) => {
  const b = await readBody(req, 1e4);
  const username = str(b.username, 40).toLowerCase();
  if (!USERNAME_RE.test(username)) throw new HttpError(400, 'Tên đăng nhập 3–40 ký tự, chỉ gồm chữ không dấu, số, dấu chấm, gạch');
  pwCheck(b.password, username);
  if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) throw new HttpError(400, 'Tên đăng nhập đã tồn tại');
  const role = roleIn(b.role, 'sale');
  const email = str(b.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Email chưa đúng');
  const r = db.prepare('INSERT INTO users (username, password, display_name, phone, email, note, role, active, must_change_pw, created_at) VALUES (?,?,?,?,?,?,?, 1, ?, ?)')
    .run(username, hashPassword(b.password), str(b.display_name, 80) || username, str(b.phone, 30), email, str(b.note, 500), role, b.must_change_pw ? 1 : 0, now());
  const id = Number(r.lastInsertRowid);
  if (b.hr !== false) db.prepare("INSERT INTO hr_staff (user_id, full_name, phone, email, position, status, start_date, created_at, updated_at) VALUES (?,?,?,?,?,'probation',?,?,?)")
    .run(id, str(b.display_name, 80) || username, str(b.phone, 30), email, ROLES[role], vnToday(), now(), now());
  secLog('account', clientIp(req), username, `Tạo tài khoản ${ROLES[role]} (bởi ${user.username})`);
  return { ok: true, id, login_url: appUrl(req, ROLE_HOME[role]) };
};

const updateStaff = async ({ req, params, user }) => {
  const b = await readBody(req, 1e4); const id = int(params.id);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!u) throw new HttpError(404, 'Không tìm thấy tài khoản');
  if (b.password) pwCheck(b.password, u.username);
  const active = b.active === undefined ? (u.active ?? 1) : (b.active ? 1 : 0);
  const role = roleIn(b.role, u.role || 'admin');
  if (id === user.id && (!active || role !== 'admin')) throw new HttpError(400, 'Bạn không thể tự khoá hoặc tự bỏ quyền admin của chính mình');
  if ((u.role || 'admin') === 'admin' && (!active || role !== 'admin') && !activeAdmins(id)) throw new HttpError(400, 'Phải còn ít nhất 1 tài khoản admin đang hoạt động');
  let username = u.username;
  if (b.username !== undefined && str(b.username, 40).toLowerCase() !== u.username) {
    username = str(b.username, 40).toLowerCase();
    if (!USERNAME_RE.test(username)) throw new HttpError(400, 'Tên đăng nhập 3–40 ký tự, chỉ gồm chữ không dấu, số, dấu chấm, gạch');
    if (db.prepare('SELECT 1 FROM users WHERE username = ? AND id != ?').get(username, id)) throw new HttpError(400, 'Tên đăng nhập đã tồn tại');
  }
  const email = b.email !== undefined ? str(b.email, 120) : u.email || '';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Email chưa đúng');
  const must = b.must_change_pw === undefined ? u.must_change_pw || 0 : (b.must_change_pw ? 1 : 0);
  db.prepare('UPDATE users SET username = ?, display_name = ?, phone = ?, email = ?, note = ?, active = ?, role = ?, must_change_pw = ? WHERE id = ?')
    .run(username, b.display_name !== undefined ? str(b.display_name, 80) || username : u.display_name, b.phone !== undefined ? str(b.phone, 30) : u.phone,
      email, b.note !== undefined ? str(b.note, 500) : u.note || '', active, role, id === user.id ? 0 : must, id);
  if (b.password) db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashPassword(b.password), id);
  if (!active || role !== (u.role || 'admin') || (b.password && id !== user.id)) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  else if (b.password) db.prepare('DELETE FROM sessions WHERE user_id = ? AND rowid != ?').run(id, user.sid);
  const what = [b.password && 'đặt lại mật khẩu', active !== (u.active ?? 1) && (active ? 'mở khoá' : 'khoá'), role !== (u.role || 'admin') && `đổi quyền ${ROLES[u.role || 'admin']} → ${ROLES[role]}`, username !== u.username && `đổi tên đăng nhập từ ${u.username}`].filter(Boolean);
  if (what.length) secLog('account', clientIp(req), username, what.join(', ') + ` (bởi ${user.username})`);
  return { ok: true };
};

const revokeSessions = ({ req, params, user }) => {
  const u = db.prepare('SELECT username FROM users WHERE id = ?').get(int(params.id));
  if (!u) throw new HttpError(404, 'Không tìm thấy tài khoản');
  const n = db.prepare('DELETE FROM sessions WHERE user_id = ? AND rowid != ?').run(int(params.id), user.sid).changes;
  secLog('session_revoke', clientIp(req), u.username, `Đăng xuất ${n} thiết bị (bởi ${user.username})`);
  return { ok: true, removed: Number(n) };
};

const getHistory = ({ params }) => {
  const u = db.prepare("SELECT id, username, display_name, COALESCE(role,'admin') role, created_at, last_login FROM users WHERE id = ?").get(int(params.id));
  if (!u) throw new HttpError(404, 'Không tìm thấy tài khoản');
  return {
    user: u,
    log: db.prepare(`SELECT at, ip, kind, detail FROM security_log WHERE username = ? ORDER BY id DESC LIMIT 100`).all(u.username).map((l) => ({ ...l, kind_name: SEC_KINDS[l.kind] || l.kind })),
    sessions: db.prepare('SELECT rowid sid, created_at, last_seen, ip, ua, app FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen DESC').all(u.id, Date.now())
      .map((x) => ({ ...x, ua: uaShort(x.ua), app_name: APPS[x.app]?.name || 'Trang cũ' })),
  };
};

const deleteStaff = ({ req, params, user }) => {
  const id = int(params.id);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!u) throw new HttpError(404, 'Không tìm thấy tài khoản');
  if (id === user.id) throw new HttpError(400, 'Bạn không thể tự xoá tài khoản đang đăng nhập');
  if ((u.role || 'admin') === 'admin' && !activeAdmins(id)) throw new HttpError(400, 'Phải còn ít nhất 1 tài khoản admin đang hoạt động');
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  secLog('account', clientIp(req), u.username, `Xoá tài khoản (bởi ${user.username})`);
  return { ok: true };
};

module.exports = { getStaff, createStaff, updateStaff, revokeSessions, getHistory, deleteStaff };
