'use strict';
const { hashPassword, verifyPassword } = require('../utils/password');
const { db } = require('../config/database');
const { HttpError, clientIp, readBody } = require('../utils/http');
const { secLog } = require('../middlewares/firewall');

async function changeOwnPassword({ req, user }) {
  const b = await readBody(req, 1e4);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  if (!verifyPassword(b.current || '', u.password)) throw new HttpError(400, 'Mật khẩu hiện tại không đúng');
  const next = String(b.next || '');
  if (next.length < 6) throw new HttpError(400, 'Mật khẩu mới cần ít nhất 6 ký tự');
  if (next.length > 200) throw new HttpError(400, 'Mật khẩu quá dài');
  if (next === b.current) throw new HttpError(400, 'Mật khẩu mới phải khác mật khẩu hiện tại');
  if (next === 'admin123' || next.toLowerCase() === u.username) throw new HttpError(400, 'Mật khẩu quá dễ đoán, hãy chọn mật khẩu khác');
  db.prepare('UPDATE users SET password = ?, must_change_pw = 0 WHERE id = ?').run(hashPassword(next), user.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND rowid != ?').run(user.id, user.sid);
  secLog('password_change', clientIp(req), user.username);
  return { ok: true };
}

const USERNAME_RE = /^[a-z0-9._-]{3,40}$/;
const activeAdmins = (exceptId = 0) => db.prepare("SELECT COUNT(*) n FROM users WHERE COALESCE(role,'admin') = 'admin' AND COALESCE(active,1) = 1 AND id != ?").get(exceptId).n;
const ONLINE_MS = 5 * 6e4;

const roleIn = (r, def) => (r === 'admin' || r === 'manager' || r === 'sale' ? r : def);
const pwCheck = (pw, username) => {
  pw = String(pw || '');
  if (pw.length < 6) throw new HttpError(400, 'Mật khẩu cần ít nhất 6 ký tự');
  if (pw.length > 200) throw new HttpError(400, 'Mật khẩu quá dài');
  if (username && pw.toLowerCase() === username) throw new HttpError(400, 'Mật khẩu không được trùng tên đăng nhập');
};

module.exports = { changeOwnPassword, USERNAME_RE, activeAdmins, ONLINE_MS, roleIn, pwCheck };
