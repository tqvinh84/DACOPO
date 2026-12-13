'use strict';
const crypto = require('node:crypto');
const { PM_WEB } = require('../config');
const { parseJSON, str, vnToday } = require('../utils/text');
const { verifyPassword } = require('../utils/password');
const { db } = require('../config/database');
const { HttpError, clientIp, cookieFlags, parseCookies, readBody } = require('../utils/http');
const {
  APPS, ROLES, ROLE_HOME, STAFF_ROLES, appOf, createSession, pageOff, sessionCookie, sidHash, siteUrls,
  wrongAppMsg,
} = require('../middlewares/auth');
const { buckets, overLimit, peekLimit } = require('../middlewares/rateLimit');
const { adminIpOk, normIp, secLog, strike } = require('../middlewares/firewall');
const { otpTickets, verifySecondFactor } = require('../services/twoFactorService');

const lockedTry = new Map();
setInterval(() => { const t = Date.now(); for (const [k, v] of lockedTry) if (t - v > 6e4) lockedTry.delete(k); }, 6e5).unref();
const LOCK_MSG = 'Đăng nhập sai quá nhiều lần, tạm khoá 15 phút. Nếu quên mật khẩu, hãy liên hệ quản trị viên.';
function knownIp(username, ip) {
  return !!db.prepare("SELECT 1 FROM security_log WHERE kind = 'login_ok' AND username = ? AND ip = ? AND at > ? LIMIT 1").get(username, normIp(ip), new Date(Date.now() - 90 * 864e5).toISOString())
    || !!db.prepare('SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.username = ? AND s.ip = ? LIMIT 1').get(username, normIp(ip));
}

const login = async ({ req, res }) => {
  const ip = normIp(clientIp(req));
  const b = await readBody(req, 1e4);
  const username = str(b.username, 60).toLowerCase();
  const kIp = 'loginfail:' + ip, kUserIp = 'loginfail:' + username + '|' + ip, kUser = 'loginfail-user:' + username;
  if (peekLimit(kIp, 20) || peekLimit(kUserIp, 5) || (peekLimit(kUser, 30) && !knownIp(username, ip))) {
    const t = Date.now(), last = lockedTry.get(ip) || 0; lockedTry.set(ip, t);
    if (t - last < 3000) strike(ip, 'Dò mật khẩu liên tục');
    throw new HttpError(429, LOCK_MSG);
  }
  const u = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!u || !verifyPassword(b.password || '', u.password)) {
    overLimit(kIp, 20, 9e5); overLimit(kUserIp, 5, 9e5); overLimit(kUser, 30, 36e5);
    secLog('login_fail', ip, username);
    if (peekLimit(kUserIp, 5) || peekLimit(kIp, 20)) secLog('lockout', ip, username, '15 phút');
    else if (peekLimit(kUser, 30)) secLog('lockout', ip, username, 'Tài khoản bị dò mật khẩu từ nhiều nơi – chỉ IP quen mới đăng nhập được trong 1 giờ');
    throw new HttpError(401, 'Sai tên đăng nhập hoặc mật khẩu');
  }
  if (u.active === 0) throw new HttpError(403, 'Tài khoản đã bị khoá, vui lòng liên hệ quản trị viên');
  const role = u.role || 'admin', app = appOf(req) || ROLE_HOME[role] || 'admin';
  if (!APPS[app].roles.includes(role)) { buckets.delete(kUserIp); throw new HttpError(403, wrongAppMsg(role, app, req), 'wrong_app'); }
  if (pageOff(app) && role !== 'admin') throw new HttpError(403, `Trang ${APPS[app].name} đang tạm ngừng hoạt động. Vui lòng liên hệ quản trị viên.`, 'page_off');
  if (STAFF_ROLES.includes(role) && !adminIpOk(ip)) {
    secLog('allowlist_block', ip, username, 'Đăng nhập quản trị');
    throw new HttpError(403, `Tài khoản quản trị chỉ đăng nhập được từ mạng đã cho phép (IP hiện tại: ${ip})`);
  }
  buckets.delete(kUserIp);
  const out = { ok: true, app, user: { username: u.username, display_name: u.display_name, role, must_change_pw: !!u.must_change_pw }, default_password: b.password === 'admin123' };
  if (u.totp_on) {
    const ticket = crypto.randomBytes(24).toString('base64url');
    otpTickets.set(ticket, { uid: u.id, ip, exp: Date.now() + 5 * 6e4, tries: 0, out, app });
    return { need_otp: true, ticket };
  }
  createSession(req, res, u, app);
  return out;
};

const verifyOtp = async ({ req, res }) => {
  const ip = normIp(clientIp(req));
  const b = await readBody(req, 1e4);
  const tk = otpTickets.get(str(b.ticket, 100));
  if (!tk || tk.exp < Date.now() || tk.ip !== ip) throw new HttpError(401, 'Phiên xác thực đã hết hạn, vui lòng đăng nhập lại');
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(tk.uid);
  if (!u || u.active === 0) throw new HttpError(401, 'Phiên xác thực đã hết hạn, vui lòng đăng nhập lại');
  if (!verifySecondFactor(u.id, b.code)) {
    secLog('2fa_fail', ip, u.username); strike(ip, 'Đoán mã xác thực 2 lớp');
    if (++tk.tries >= 5) { otpTickets.delete(str(b.ticket, 100)); throw new HttpError(401, 'Sai mã quá nhiều lần, vui lòng đăng nhập lại'); }
    throw new HttpError(400, 'Mã xác thực không đúng (lưu ý giờ trên điện thoại phải chính xác)');
  }
  otpTickets.delete(str(b.ticket, 100));
  createSession(req, res, u, tk.app);
  return tk.out;
};

const logout = ({ req, res }) => {
  const { name, token } = sessionCookie(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(sidHash(token));
  if (name) res.setHeader('Set-Cookie', `${name}=; ${cookieFlags(req)}; Max-Age=0`);
  return { ok: true };
};

const getMe = ({ req, user }) => {
  if (!user) {
    const app = appOf(req);
    throw new HttpError(401, 'Chưa đăng nhập', app ? 'login_required' : undefined);
  }
  const u = db.prepare('SELECT password, totp_backup FROM users WHERE id = ?').get(user.id);
  return { user, app: user.app, role_name: ROLES[user.role], ...(user.role === 'admin' && req._site !== 'pm' ? { admin_url: siteUrls(req).admin } : {}), backup_left: parseJSON(u.totp_backup, []).length, default_password: verifyPassword('admin123', u.password) };
};
const handoffTokens = new Map();

const createHandoffToken = ({ req, user }) => {
  if (!PM_WEB || req._site === 'pm' || user.app !== 'admin' || user.role !== 'admin') throw new HttpError(403, 'Không hỗ trợ');
  const now = Date.now();
  for (const [k, v] of handoffTokens) if (v.exp < now) handoffTokens.delete(k);
  if (handoffTokens.size > 1000) handoffTokens.clear();
  const t = crypto.randomBytes(24).toString('hex');
  handoffTokens.set(sidHash(t), { uid: user.id, exp: now + 60e3 });
  return { token: t, url: siteUrls(req).pm + '#handoff=' + t };
};

const handoff = async ({ req, res }) => {
  if (appOf(req) !== 'pm') throw new HttpError(400, 'Không hỗ trợ');
  const b = await readBody(req, 1e3);
  const key = typeof b.token === 'string' && /^[a-f0-9]{48}$/.test(b.token) ? sidHash(b.token) : null;
  const ht = key && handoffTokens.get(key);
  if (ht) handoffTokens.delete(key);
  const byToken = ht && ht.exp > Date.now() && db.prepare(`SELECT * FROM users WHERE id = ? AND COALESCE(role, 'admin') = 'admin' AND COALESCE(active, 1) = 1`).get(ht.uid);
  const t = req._site === 'pm' ? '' : parseCookies(req).dacopo_sid;
  const u = byToken || t && t.length < 200 && db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?
    AND COALESCE(s.app, 'admin') IN ('admin', '') AND COALESCE(u.role, 'admin') = 'admin' AND COALESCE(u.active, 1) = 1`).get(sidHash(t), Date.now());
  if (!u) throw new HttpError(401, 'Chưa đăng nhập');
  if (pageOff('pm') && u.role !== 'admin') throw new HttpError(403, 'Trang đang tạm ngừng', 'page_off');
  if (!adminIpOk(clientIp(req))) throw new HttpError(403, 'Ngoài mạng được phép quản trị', 'ip_not_allowed');
  createSession(req, res, u, 'pm');
  return { ok: true };
};

const ping = ({ user }) => {
  const t = new Date(), day = vnToday(), iso = t.toISOString(), app = user.app || ROLE_HOME[user.role];
  const row = db.prepare('SELECT last_at FROM usage_daily WHERE user_id = ? AND day = ? AND app = ?').get(user.id, day, app);
  if (!row) db.prepare('INSERT INTO usage_daily (user_id, day, app, minutes, first_at, last_at) VALUES (?,?,?,1,?,?)').run(user.id, day, app, iso, iso);
  else if (t - new Date(row.last_at) >= 50e3) db.prepare('UPDATE usage_daily SET minutes = minutes + 1, last_at = ? WHERE user_id = ? AND day = ? AND app = ?').run(iso, user.id, day, app);
  return { ok: true };
};

module.exports = { login, verifyOtp, logout, getMe, createHandoffToken, handoff, ping };
