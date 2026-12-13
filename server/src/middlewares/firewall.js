'use strict';
const { FIREWALL_OFF } = require('../config');
const { db } = require('../config/database');

const SEC_DEFAULTS = { sec_admin_ips: '', sec_require_2fa: '0', sec_idle_min: '480', sec_waf: '1' };
var secCache = null;
function secSettings() {
  if (!secCache) {
    const o = { ...SEC_DEFAULTS };
    for (const r of db.prepare("SELECT key, value FROM settings WHERE key LIKE 'sec%'").all()) if (r.key in SEC_DEFAULTS) o[r.key] = r.value;
    o.allow = parseAllow(o.sec_admin_ips).rules;
    secCache = o;
  }
  return secCache;
}
const resetSecSettings = () => { secCache = null; };
const normIp = (ip) => String(ip || '').trim().toLowerCase().replace(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/, '$1');
const isLoopback = (ip) => { ip = normIp(ip); return ip === '::1' || ip.startsWith('127.'); };
function ipParse(ip) {
  ip = normIp(ip);
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    const p = ip.split('.').map(Number);
    return p.some((n) => n > 255) ? null : { v: 4, n: p.reduce((a, b) => (a << 8n) + BigInt(b), 0n) };
  }
  if (!ip.includes(':') || !/^[0-9a-f:]+$/.test(ip)) return null;
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const hs = halves[0] ? halves[0].split(':') : [], ts = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = 8 - hs.length - ts.length;
  if (halves.length === 2 ? fill < 1 : hs.length !== 8) return null;
  const parts = halves.length === 2 ? [...hs, ...Array(fill).fill('0'), ...ts] : hs;
  if (parts.some((x) => !/^[0-9a-f]{1,4}$/.test(x))) return null;
  return { v: 6, n: parts.reduce((a, b) => (a << 16n) + BigInt(parseInt(b, 16)), 0n) };
}
function parseAllow(text) {
  const rules = [], bad = [];
  for (const line of String(text || '').split(/[\n,;]+/)) {
    const item = line.replace(/#.*/, '').trim();
    if (!item) continue;
    const [a, b] = item.split('/');
    const p = ipParse(a), max = p ? (p.v === 4 ? 32 : 128) : 0;
    const bits = b === undefined ? max : /^\d{1,3}$/.test(b) ? +b : -1;
    if (!p || bits < 0 || bits > max) { bad.push(item); continue; }
    const shift = BigInt(max - bits);
    rules.push({ v: p.v, shift, net: p.n >> shift, text: item });
  }
  return { rules, bad };
}
const ipIn = (ip, rules) => { const p = ipParse(ip); return !!p && rules.some((r) => r.v === p.v && (p.n >> r.shift) === r.net); };
const adminIpOk = (ip) => FIREWALL_OFF || !secSettings().allow.length || ipIn(ip, secSettings().allow);

const SEC_KINDS = {
  login_ok: 'Đăng nhập thành công', login_fail: 'Sai mật khẩu', lockout: 'Tạm khoá đăng nhập', ban: 'Chặn IP', unban: 'Bỏ chặn IP',
  waf_block: 'Tường lửa chặn yêu cầu', allowlist_block: 'Ngoài danh sách IP quản trị', '2fa_fail': 'Sai mã xác thực 2 lớp',
  '2fa_on': 'Bật xác thực 2 lớp', '2fa_off': 'Tắt xác thực 2 lớp', session_revoke: 'Thu hồi phiên đăng nhập', session_idle: 'Phiên quản trị hết hạn do không hoạt động',
  settings: 'Đổi cài đặt bảo mật', flood: 'Gửi yêu cầu dồn dập', logout: 'Đăng xuất', password_change: 'Đổi mật khẩu', account: 'Thay đổi tài khoản',
};
const secLogBudget = new Map();
function secLog(kind, ip, username = '', detail = '') {
  ip = normIp(ip);
  const t = Date.now(), k = kind + '|' + ip, b = secLogBudget.get(k);
  if (b && b.reset > t) { if (++b.n > 40) return; } else secLogBudget.set(k, { n: 1, reset: t + 6e5 });
  try { db.prepare('INSERT INTO security_log (at, ip, kind, username, detail) VALUES (?,?,?,?,?)').run(new Date(t).toISOString(), ip, kind, String(username || '').slice(0, 60), String(detail || '').slice(0, 300)); } catch {}
  if (kind === 'ban' || kind === 'lockout' || kind === 'allowlist_block') console.log(`[DACOPO-SEC] ${kind} ip=${ip} user=${username || '-'} ${detail}`);
}

const bans = new Map();
const loadBans = () => { bans.clear(); for (const r of db.prepare('SELECT ip, until FROM ip_bans WHERE until > ?').all(Date.now())) bans.set(r.ip, r.until); };
loadBans();
function bannedUntil(ip) {
  if (FIREWALL_OFF) return 0;
  ip = normIp(ip); const u = bans.get(ip);
  if (!u) return 0;
  if (u < Date.now()) { bans.delete(ip); return 0; }
  return u;
}
const banExempt = (ip) => FIREWALL_OFF || !ip || isLoopback(ip) || ipIn(ip, secSettings().allow);
function banIp(ip, reason, ms = null, by = 'Tự động') {
  ip = normIp(ip);
  const prev = db.prepare('SELECT times, created_at FROM ip_bans WHERE ip = ?').get(ip);
  const repeat = prev && Date.now() - Date.parse(prev.created_at || 0) < 30 * 864e5;
  const times = repeat ? prev.times + 1 : 1;
  const dur = ms ?? (times > 1 ? 24 * 36e5 : 36e5);
  const until = Date.now() + dur;
  db.prepare(`INSERT INTO ip_bans (ip, until, reason, times, banned_by, created_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT(ip) DO UPDATE SET until = excluded.until, reason = excluded.reason, times = excluded.times, banned_by = excluded.banned_by, created_at = excluded.created_at`)
    .run(ip, until, String(reason).slice(0, 200), times, by, new Date().toISOString());
  bans.set(ip, until);
  secLog('ban', ip, '', `${reason} – chặn ${dur >= 365 * 864e5 ? 'vĩnh viễn' : Math.round(dur / 36e5) + ' giờ'}`);
  return until;
}
const strikes = new Map();
function strike(ip, reason, weight = 1) {
  ip = normIp(ip);
  if (banExempt(ip) || bannedUntil(ip)) return;
  const t = Date.now(); let s = strikes.get(ip);
  if (!s || s.reset < t) { s = { n: 0, reset: t + 6e5 }; strikes.set(ip, s); }
  s.n += weight;
  if (s.n >= 5) { strikes.delete(ip); banIp(ip, reason); }
}

const WAF_PATH = /(^|\/)\.(env|git|svn|hg|ds_store|htaccess|htpasswd|aws|ssh|docker|vscode|idea)(\/|$|\.)|\/wp-(admin|login|content|includes|config|json)|xmlrpc|phpmyadmin|\/pma(\/|$)|adminer|\.(php\d?|phtml|aspx?|ashx|jsp|cgi|pl|bak|sql|old|swp|ini|config|yml|yaml|log)$|cgi-bin|\/etc\/(passwd|shadow)|\/proc\/self|\.\.[/\\]|\/(vendor\/phpunit|actuator|solr|boaform|hnap1|owa|autodiscover|telescope|_profiler|server-status|druid|jenkins|manager\/html)(\/|$)|\/(backup|dump|db|database)\.(zip|tar|gz|rar|7z)$/i;
const WAF_QUERY = /<\s*\/?\s*script|javascript:|\bon(error|load|mouseover)\s*=|\bunion\b[\s\S]{0,30}\bselect\b|\bselect\b[\s\S]{1,80}\bfrom\b[\s\S]{0,40}\b(users|sqlite_master|information_schema)|\bsleep\s*\(\s*\d|benchmark\s*\(|\bwaitfor\s+delay\b|['"`)]\s*(or|and)\s+['"`(]?\s*\d+\s*['"`]?\s*=\s*['"`(]?\s*\d+|information_schema|sqlite_master|\.\.[/\\]|\/etc\/passwd|\$\{\s*jndi:|<\?php|\bbase64_decode\s*\(/i;
const WAF_UA = /sqlmap|nikto|nmap|masscan|zgrab|nuclei|wpscan|dirbuster|gobuster|feroxbuster|ffuf|acunetix|nessus|openvas|netsparker|havij|w3af|jaeles|commix|hydra/i;
function wafCheck(req, pathname, url) {
  if (FIREWALL_OFF || secSettings().sec_waf === '0') return null;
  if (WAF_UA.test(req.headers['user-agent'] || '')) return { w: 5, reason: 'Công cụ dò quét tự động' };
  const rawPath = (req.url || '').split('?')[0];
  if (WAF_PATH.test(pathname) || /%2e%2e|%252e|%00/i.test(rawPath)) return { w: 2, reason: 'Dò tìm tệp nhạy cảm' };
  if (url.search) {
    let q = url.search; try { q = decodeURIComponent(q.replace(/\+/g, ' ')); } catch {}
    if (WAF_QUERY.test(q)) return { w: 2, reason: 'Tham số chứa mã tấn công (SQL/XSS)' };
  }
  return null;
}

setInterval(() => { const t = Date.now(); for (const [k, v] of strikes) if (v.reset < t) strikes.delete(k); for (const [k, v] of secLogBudget) if (v.reset < t) secLogBudget.delete(k); for (const [k, v] of bans) if (v < t) bans.delete(k); }, 6e5).unref();

setInterval(() => db.prepare('DELETE FROM security_log WHERE at < ?').run(new Date(Date.now() - 90 * 864e5).toISOString()), 36e5).unref();

module.exports = {
  secSettings, resetSecSettings, normIp, isLoopback, ipParse, parseAllow, ipIn, adminIpOk, SEC_KINDS, secLog,
  bans, bannedUntil, banIp, strikes, strike, wafCheck,
};
