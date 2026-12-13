'use strict';
const crypto = require('node:crypto');
const { FIREWALL_OFF, TRUST_PROXY } = require('../config');
const { int, parseJSON, str, uaShort } = require('../utils/text');
const { verifyPassword } = require('../utils/password');
const { db, tx } = require('../config/database');
const { HttpError, clientIp, isHttps, readBody } = require('../utils/http');
const { getSettings } = require('../models/settings');
const { buckets } = require('../middlewares/rateLimit');
const {
  SEC_KINDS, banIp, bans, ipIn, ipParse, isLoopback, normIp, parseAllow, resetSecSettings, secLog, secSettings,
  strikes,
} = require('../middlewares/firewall');
const { b32enc, newBackupCodes, totpCheck } = require('../services/twoFactorService');

const getOverview = ({ req, user, query }) => {
  const sec = secSettings(), now = Date.now(), since = new Date(now - 864e5).toISOString();
  const me = db.prepare('SELECT totp_on, totp_backup FROM users WHERE id = ?').get(user.id);
  const kind = SEC_KINDS[query.kind] ? query.kind : '';
  const log = db.prepare(`SELECT at, ip, kind, username, detail FROM security_log ${kind ? 'WHERE kind = ?' : ''} ORDER BY id DESC LIMIT 200`).all(...(kind ? [kind] : []));
  const counts = Object.fromEntries(db.prepare('SELECT kind, COUNT(*) n FROM security_log WHERE at >= ? GROUP BY kind').all(since).map((r) => [r.kind, r.n]));
  return {
    firewall_off: FIREWALL_OFF, ip: normIp(clientIp(req)), trust_proxy: !!TRUST_PROXY, https: isHttps(req),
    me: { totp_on: !!me.totp_on, backup_left: parseJSON(me.totp_backup, []).length },
    settings: { admin_ips: sec.sec_admin_ips, require_2fa: sec.sec_require_2fa === '1', idle_min: +sec.sec_idle_min || 0, waf: sec.sec_waf !== '0' },
    users: db.prepare("SELECT id, username, display_name, COALESCE(role, 'admin') role, COALESCE(totp_on, 0) totp_on, COALESCE(active, 1) active FROM users ORDER BY role, username").all(),
    bans: db.prepare('SELECT ip, until, reason, times, banned_by, created_at FROM ip_bans WHERE until > ? ORDER BY until DESC').all(now),
    sessions: db.prepare(`SELECT s.rowid sid, s.created_at, s.last_seen, s.ip, s.ua, u.username, u.display_name, COALESCE(u.role, 'admin') role
      FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.expires_at > ? ORDER BY COALESCE(u.role, 'admin'), s.last_seen DESC LIMIT 500`).all(now)
      .map((r) => ({ ...r, ua: uaShort(r.ua), current: r.sid === user.sid })),
    counts, kinds: SEC_KINDS, log,
  };
};

const updateSecuritySettings = async ({ req, user }) => {
  const b = await readBody(req, 2e4), ip = normIp(clientIp(req)), cur = secSettings();
  const out = {};
  if (b.admin_ips !== undefined) {
    const text = str(b.admin_ips, 5000), { rules, bad } = parseAllow(text);
    if (bad.length) throw new HttpError(400, 'Không hiểu các dòng: ' + bad.slice(0, 5).join(', ') + ' (ghi IP như 113.161.2.3 hoặc dải mạng 113.161.2.0/24)');
    if (rules.length && !ipIn(ip, rules)) throw new HttpError(400, `Danh sách phải có IP hiện tại của bạn (${ip}), nếu không bạn sẽ tự khoá mình ra ngoài`);
    out.sec_admin_ips = text;
  }
  if (b.require_2fa !== undefined) {
    if (b.require_2fa && !user.totp_on) throw new HttpError(400, 'Hãy bật xác thực 2 lớp cho chính tài khoản của bạn trước');
    out.sec_require_2fa = b.require_2fa ? '1' : '0';
  }
  if (b.idle_min !== undefined) out.sec_idle_min = String(Math.min(10080, Math.max(0, int(b.idle_min, 480))));
  if (b.waf !== undefined) out.sec_waf = b.waf ? '1' : '0';
  const up = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  tx(() => { for (const [k, v] of Object.entries(out)) up.run(k, v); });
  resetSecSettings();
  const changed = Object.keys(out).filter((k) => out[k] !== cur[k]);
  if (changed.length) secLog('settings', ip, user.username, changed.map((k) => ({ sec_admin_ips: 'danh sách IP quản trị', sec_require_2fa: 'bắt buộc 2 lớp', sec_idle_min: 'thời gian tự đăng xuất', sec_waf: 'tường lửa ứng dụng' }[k])).join(', '));
  return { ok: true };
};

const setupTwoFactor = ({ user }) => {
  const secret = b32enc(crypto.randomBytes(20));
  db.prepare('UPDATE users SET totp_pending = ? WHERE id = ?').run(secret, user.id);
  const issuer = getSettings().site_name || 'DACOPO';
  const label = encodeURIComponent(issuer + ':' + user.username);
  return { secret, uri: `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}` };
};

const enableTwoFactor = async ({ req, user }) => {
  const b = await readBody(req, 1e4);
  const u = db.prepare('SELECT totp_pending FROM users WHERE id = ?').get(user.id);
  if (!u.totp_pending) throw new HttpError(400, 'Hãy bấm "Bắt đầu cài đặt" trước');
  const step = totpCheck(u.totp_pending, b.code);
  if (!step) throw new HttpError(400, 'Mã chưa đúng. Kiểm tra lại giờ trên điện thoại (bật giờ tự động) rồi nhập mã mới nhất.');
  const { codes, stored } = newBackupCodes();
  db.prepare("UPDATE users SET totp_secret = totp_pending, totp_pending = '', totp_on = 1, totp_last = ?, totp_backup = ? WHERE id = ?").run(step, stored, user.id);
  secLog('2fa_on', clientIp(req), user.username);
  return { ok: true, backup_codes: codes };
};

const disableTwoFactor = async ({ req, user }) => {
  const b = await readBody(req, 1e4);
  const u = db.prepare('SELECT password FROM users WHERE id = ?').get(user.id);
  if (!verifyPassword(b.password || '', u.password)) throw new HttpError(400, 'Mật khẩu không đúng');
  if (secSettings().sec_require_2fa === '1') throw new HttpError(400, 'Đang bật "Bắt buộc xác thực 2 lớp cho quản trị" – hãy tắt tuỳ chọn đó trước');
  db.prepare("UPDATE users SET totp_on = 0, totp_secret = '', totp_pending = '', totp_backup = '[]' WHERE id = ?").run(user.id);
  secLog('2fa_off', clientIp(req), user.username);
  return { ok: true };
};

const regenerateBackupCodes = async ({ req, user }) => {
  const b = await readBody(req, 1e4);
  const u = db.prepare('SELECT password, totp_on FROM users WHERE id = ?').get(user.id);
  if (!u.totp_on) throw new HttpError(400, 'Chưa bật xác thực 2 lớp');
  if (!verifyPassword(b.password || '', u.password)) throw new HttpError(400, 'Mật khẩu không đúng');
  const { codes, stored } = newBackupCodes();
  db.prepare('UPDATE users SET totp_backup = ? WHERE id = ?').run(stored, user.id);
  return { ok: true, backup_codes: codes };
};

const resetTwoFactor = ({ req, params, user }) => {
  const id = int(params.id);
  if (id === user.id) throw new HttpError(400, 'Tự tắt cho mình ở mục phía trên (cần mật khẩu)');
  const u = db.prepare('SELECT username FROM users WHERE id = ?').get(id);
  if (!u) throw new HttpError(404, 'Không tìm thấy tài khoản');
  db.prepare("UPDATE users SET totp_on = 0, totp_secret = '', totp_pending = '', totp_backup = '[]' WHERE id = ?").run(id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  secLog('2fa_off', clientIp(req), u.username, 'Do ' + user.username + ' tắt giúp');
  return { ok: true };
};

const revokeSession = ({ req, params, user }) => {
  const r = db.prepare('SELECT u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.rowid = ?').get(int(params.sid));
  if (!r) throw new HttpError(404, 'Phiên không còn tồn tại');
  db.prepare('DELETE FROM sessions WHERE rowid = ?').run(int(params.sid));
  secLog('session_revoke', clientIp(req), r.username, 'Do ' + user.username + ' đăng xuất từ xa');
  return { ok: true };
};

const revokeAllSessions = ({ req, user }) => {
  const n = db.prepare('DELETE FROM sessions WHERE rowid != ?').run(user.sid).changes;
  secLog('session_revoke', clientIp(req), user.username, `Đăng xuất ${n} phiên khác`);
  return { ok: true, removed: n };
};

const banAddress = async ({ req, user }) => {
  const b = await readBody(req, 1e4), ip = normIp(b.ip);
  if (!ipParse(ip)) throw new HttpError(400, 'Địa chỉ IP không hợp lệ');
  if (ip === normIp(clientIp(req))) throw new HttpError(400, 'Không thể chặn IP bạn đang dùng');
  if (isLoopback(ip) || ipIn(ip, secSettings().allow)) throw new HttpError(400, 'IP này nằm trong danh sách được phép quản trị, không chặn được');
  const hours = Math.max(0, Number(b.hours) || 0);
  const until = banIp(ip, str(b.reason, 200) || 'Quản trị viên chặn', hours ? hours * 36e5 : 100 * 365 * 864e5, user.username);
  db.prepare('DELETE FROM sessions WHERE ip = ?').run(ip);
  return { ok: true, until };
};

const unbanAddress = ({ req, params, user }) => {
  const ip = normIp(params.ip);
  db.prepare('DELETE FROM ip_bans WHERE ip = ?').run(ip);
  bans.delete(ip); strikes.delete(ip);
  for (const k of [...buckets.keys()]) if (k.endsWith(':' + ip) || k.endsWith('|' + ip)) buckets.delete(k);
  secLog('unban', clientIp(req), user.username, ip);
  return { ok: true };
};

module.exports = {
  getOverview, updateSecuritySettings, setupTwoFactor, enableTwoFactor, disableTwoFactor, regenerateBackupCodes,
  resetTwoFactor, revokeSession, revokeAllSessions, banAddress, unbanAddress,
};
