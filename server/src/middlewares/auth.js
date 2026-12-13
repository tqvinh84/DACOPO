'use strict';
const crypto = require('node:crypto');
const { PM_PORT, PM_URL, PM_WEB, PORT, SESSION_DAYS, SITE_URL } = require('../config');
const { db } = require('../config/database');
const { clientIp, cookieFlags, isHttps, parseCookies } = require('../utils/http');
const { getSettings } = require('../models/settings');
const { normIp, secLog, secSettings } = require('./firewall');

setInterval(() => db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now()), 36e5).unref();

const APPS = {
  admin: { cookie: 'dacopo_sid', roles: ['admin'], name: 'Quản trị (Admin)', path: '/admin' },
  pm: { cookie: 'dacopo_pm', roles: ['admin', 'manager'], name: 'Quản lý dự án', path: '/quan-ly' },
  sale: { cookie: 'dacopo_sale', roles: ['sale', 'manager', 'admin'], name: 'Nhân viên sale', path: '/sale' },
};
const ROLES = { admin: 'Admin', manager: 'Quản lý dự án', sale: 'Sale' };
const ROLE_HOME = { admin: 'admin', manager: 'pm', sale: 'sale' };
const STAFF_ROLES = ['admin', 'manager'];
function appOf(req) {
  if (req._site === 'pm') return 'pm';
  const h = String(req.headers['x-dacopo-app'] || '');
  if (APPS[h]) return h;
  try {
    const p = new URL(req.headers.referer || '').pathname;
    if (/^\/admin(\/|$)/.test(p)) return 'admin';
    if (/^\/quan-ly(\/|$)/.test(p)) return 'pm';
    if (/^\/sale(\/|$)/.test(p)) return 'sale';
  } catch {}
  return '';
}
function siteUrls(req) {
  const proto = isHttps(req) ? 'https:' : 'http:';
  const host = String(req.headers.host || 'localhost').replace(/[^\w.:\[\]-]/g, '') || 'localhost';
  const hostname = host.replace(/:\d+$/, '');
  const main = SITE_URL || (req._site === 'pm' ? `${proto}//${hostname}:${PORT}` : `${proto}//${host}`);
  const pm = PM_WEB ? (PM_URL || (req._site === 'pm' ? `${proto}//${host}` : `${proto}//${hostname}:${PM_PORT}`)) + '/' : main + '/quan-ly';
  return { site: main + '/', admin: main + '/admin', sale: main + '/sale', guide: main + '/huong-dan', pm };
}
const pageUrls = (req) => { const u = siteUrls(req); if (req._site === 'pm') delete u.admin; return u; };
const appUrl = (req, app) => ({ admin: siteUrls(req).admin, pm: siteUrls(req).pm, sale: siteUrls(req).sale }[app] || '/');
const wrongAppMsg = (role, app, req) => `Đây là tài khoản ${ROLES[role] || role} – không dùng được cho trang ${APPS[app].name}. Vui lòng đăng nhập tại ${appUrl(req, ROLE_HOME[role])}`;
const pageOff = (app) => (app === 'sale' && getSettings().page_sale_off === '1') || (app === 'pm' && getSettings().page_pm_off === '1');
function sessionCookie(req) {
  const app = appOf(req), c = parseCookies(req);
  const pool = req._site === 'pm' ? ['dacopo_pm'] : PM_WEB ? ['dacopo_sid', 'dacopo_sale'] : ['dacopo_sid', 'dacopo_pm', 'dacopo_sale'];
  const name = app ? APPS[app].cookie : pool.find((n) => c[n]);
  return { app, name, token: name ? c[name] : '' };
}
function currentUser(req) {
  if (req._user !== undefined) return req._user;
  const { app, token: t } = sessionCookie(req);
  if (!t || t.length > 200) return (req._user = null);
  const h = sidHash(t), now = Date.now();
  const u = db.prepare(`SELECT u.id, u.username, u.display_name, COALESCE(u.role, 'admin') role, u.phone, COALESCE(u.totp_on, 0) totp_on, COALESCE(u.must_change_pw, 0) must_change_pw,
    s.last_seen, s.rowid sid, COALESCE(s.app, '') sapp
    FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ? AND COALESCE(u.active, 1) = 1`).get(h, now);
  if (!u) return (req._user = null);
  if (app && (!APPS[app].roles.includes(u.role) || (u.sapp && u.sapp !== app))) return (req._user = null);
  const idle = +secSettings().sec_idle_min || 0;
  if (STAFF_ROLES.includes(u.role) && idle > 0 && u.last_seen && now - u.last_seen > idle * 6e4) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(h);
    secLog('session_idle', clientIp(req), u.username);
    return (req._user = null);
  }
  if (!u.last_seen || now - u.last_seen > 6e4) db.prepare('UPDATE sessions SET last_seen = ?, ip = ? WHERE token = ?').run(now, normIp(clientIp(req)), h);
  const sid = u.sid, sapp = u.sapp || app || ROLE_HOME[u.role];
  delete u.sid; delete u.last_seen; delete u.sapp; u.totp_on = !!u.totp_on; u.must_change_pw = !!u.must_change_pw;
  Object.defineProperty(u, 'sid', { value: sid, enumerable: false });
  Object.defineProperty(u, 'app', { value: sapp, enumerable: false });
  return (req._user = u);
}

const sidHash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
function createSession(req, res, u, app) {
  app = APPS[app] ? app : ROLE_HOME[u.role || 'admin'] || 'admin';
  const token = crypto.randomBytes(32).toString('hex'), t = Date.now();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at, created_at, last_seen, ip, ua, app) VALUES (?,?,?,?,?,?,?,?)')
    .run(sidHash(token), u.id, t + SESSION_DAYS * 864e5, t, t, normIp(clientIp(req)), String(req.headers['user-agent'] || '').slice(0, 200), app);
  db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(new Date(t).toISOString(), u.id);
  res.setHeader('Set-Cookie', `${APPS[app].cookie}=${token}; ${cookieFlags(req)}; Max-Age=${SESSION_DAYS * 86400}`);
  secLog('login_ok', clientIp(req), u.username, APPS[app].name);
}

const ADMIN_ONLY = [
  /^\/api\/admin\/(staff|hr|accounts|leads|reviews|complaints|backup|export-leads|clear-samples|pages|usage|hero-board)(\/|\.|$)/,
  /^\/api\/admin\/security(?!\/2fa\/(setup|enable|disable|backup)$)/,
];
const adminOnly = (method, p) => ADMIN_ONLY.some((re) => re.test(p))
  || (method !== 'GET' && /^\/api\/admin\/(categories|amenities)(\/|$)/.test(p));

module.exports = {
  APPS, ROLES, ROLE_HOME, STAFF_ROLES, appOf, siteUrls, pageUrls, appUrl, wrongAppMsg, pageOff, sessionCookie,
  currentUser, sidHash, createSession, adminOnly,
};
