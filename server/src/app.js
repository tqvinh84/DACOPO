'use strict';
const path = require('node:path');
const { CLIENT_DIRS, PM_WEB, ROOT, UPLOAD_DIR } = require('./config');
const { esc, int, parseJSON, str } = require('./utils/text');
const { db } = require('./config/database');
const { HttpError, MIME, RAW, clientIp, isHttps, json, parseCookies, send, sendRaw, serveFile } = require('./utils/http');
const { routes } = require('./utils/router');
const { bumpData } = require('./services/cacheService');
const { getSettings } = require('./models/settings');
const { APPS, STAFF_ROLES, adminOnly, appOf, currentUser, pageOff, pageUrls, sidHash, siteUrls } = require('./middlewares/auth');
const { buckets, overLimit, peekLimit } = require('./middlewares/rateLimit');
const { adminIpOk, bannedUntil, isLoopback, normIp, secLog, secSettings, strike, wafCheck } = require('./middlewares/firewall');

const PAGES = {
  '/': 'web/pages/index.html', '/tim-phong': 'web/pages/listings.html', '/yeu-thich': 'web/pages/favorites.html', '/lien-he': 'web/pages/contact.html',
  '/huong-dan': 'web/pages/guide.html', '/so-sanh': 'web/pages/compare.html', '/ban-do': 'web/pages/map.html', '/gop-y': 'web/pages/complaint.html',
  '/admin': 'admin/index.html', '/quan-ly': 'admin/index.html', '/sale': 'sale/index.html',
};
const STAFF_PAGES = new Set(['/admin', '/quan-ly', '/sale', '/huong-dan']);
function maintenancePage(req, res) {
  const s = getSettings();
  const c = parseCookies(req), t = c.dacopo_sid;
  const admin = t && t.length < 200 && db.prepare("SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ? AND COALESCE(u.role,'admin') = 'admin' AND COALESCE(u.active,1) = 1").get(sidHash(t), Date.now());
  if (admin) return false;
  send(req, res, 503, `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(s.site_name)} – Đang bảo trì</title>
<body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:560px;margin:14vh auto;padding:0 22px;color:#1f2937;line-height:1.6"><h1 style="font-size:26px;margin:0 0 10px">${esc(s.site_name)} đang bảo trì</h1>
<p>${esc(s.maintenance_msg || 'Trang web đang được nâng cấp để phục vụ bạn tốt hơn. Vui lòng quay lại sau ít phút.')}</p>
${s.hotline ? `<p>Cần tìm phòng gấp? Gọi <a href="tel:${esc(s.hotline.replace(/[^\d+]/g, ''))}" style="color:#1f2f4d;font-weight:700">${esc(s.hotline)}</a>${s.zalo ? ` hoặc Zalo <b>${esc(s.zalo)}</b>` : ''}.</p>` : ''}</body></html>`,
    MIME['.html'], { 'Cache-Control': 'no-store', 'Retry-After': '600', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" });
  return true;
}
function pageTransform(meta = {}) {
  const s = getSettings();
  return (html) => html
    .replace(/{{SITE_NAME}}/g, esc(s.site_name))
    .replace(/{{TITLE}}/g, esc(meta.title || `${s.site_name} – ${s.tagline}`))
    .replace(/{{DESC}}/g, esc(meta.desc || s.hero_subtitle))
    .replace(/{{IMAGE}}/g, esc(meta.image || '/shared/img/og.svg'))
    .replace(/{{URLS}}/g, esc(JSON.stringify(meta.urls || {})));
}

const handle = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { pathname = '/'; }
  const ip = clientIp(req);
  if (isHttps(req)) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=(), usb=(), interest-cohort=()');
  if (req._site === 'pm' || /^\/(admin|quan-ly|sale|api)(\/|$)/.test(pathname)) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  try {
    const banned = bannedUntil(ip);
    if (banned) {
      res.setHeader('Retry-After', Math.max(1, Math.ceil((banned - Date.now()) / 1000)));
      throw new HttpError(403, 'Địa chỉ IP của bạn đang bị tạm chặn do có dấu hiệu tấn công. Vui lòng thử lại sau hoặc liên hệ quản trị viên.', 'ip_banned');
    }
    const waf = wafCheck(req, pathname, url);
    if (waf) { secLog('waf_block', ip, '', `${waf.reason}: ${req.method} ${String(req.url).slice(0, 180)}`); strike(ip, waf.reason, waf.w); throw new HttpError(403, 'Yêu cầu bị tường lửa chặn', 'waf'); }
    if (!isLoopback(ip) && overLimit('flood:' + normIp(ip), 6000, 6e4)) {
      if (peekLimit('flood:' + normIp(ip), 6001) && buckets.get('flood:' + normIp(ip)).n === 6001) secLog('flood', ip, '', '> 6000 yêu cầu/phút');
      throw new HttpError(429, 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút');
    }
    if (pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) throw new HttpError(403, 'Yêu cầu không hợp lệ');
      }
      if (req._site === 'pm') {
        if (pathname.startsWith('/api/sale/') || (pathname.startsWith('/api/admin/') && adminOnly(req.method, pathname))) throw new HttpError(404, 'Chức năng này không có trên web Quản lý dự án');
      } else if (PM_WEB && appOf(req) === 'pm') throw new HttpError(403, `Quản lý dự án đã chuyển sang web riêng: ${siteUrls(req).pm}`, 'pm_moved');
      for (const r of routes) {
        if (r.method !== req.method && !(r.method === 'GET' && req.method === 'HEAD')) continue;
        const m = r.re.exec(pathname);
        if (!m) continue;
        const user = currentUser(req);
        if ((r.auth || pathname.startsWith('/api/admin/') || pathname.startsWith('/api/sale/')) && !user) throw new HttpError(401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
        if (pathname.startsWith('/api/admin/') && !STAFF_ROLES.includes(user.role)) throw new HttpError(403, 'Tài khoản sale không có quyền thực hiện thao tác này');
        if (pathname.startsWith('/api/admin/') && user.role === 'manager' && adminOnly(req.method, pathname)) throw new HttpError(403, 'Chức năng này chỉ dành cho Admin (trang quản trị chung)', 'admin_only');
        if (user && r.auth && user.role !== 'admin' && pageOff(user.app) && !pathname.startsWith('/api/auth/')) throw new HttpError(403, `Trang ${APPS[user.app].name} đang tạm ngừng hoạt động`, 'page_off');
        if (user && r.auth && user.must_change_pw && !/^\/api\/(auth\/|admin\/password$|sale\/password$|admin\/security\/2fa\/)/.test(pathname)) throw new HttpError(403, 'Bạn cần đổi mật khẩu trước khi tiếp tục', 'must_change_pw');
        if (pathname.startsWith('/api/admin/')) {
          if (!adminIpOk(ip)) { secLog('allowlist_block', ip, user.username, req.method + ' ' + pathname); throw new HttpError(403, `Trang quản trị chỉ dùng được từ mạng đã cho phép (IP hiện tại: ${normIp(ip)})`, 'ip_not_allowed'); }
          if (secSettings().sec_require_2fa === '1' && !user.totp_on && !pathname.startsWith('/api/admin/security')) throw new HttpError(403, 'Cần bật xác thực 2 lớp trước khi dùng trang quản trị', 'need_2fa');
        }
        const out = await r.handler({ req, res, params: m.groups || {}, query: Object.fromEntries(url.searchParams), user });
        if (req.method !== 'GET' && req.method !== 'HEAD' && !/^\/api\/(sale|auth)\/|^\/api\/(leads|complaints)$|^\/api\/admin\/(staff|hr|complaints)(\/|$)/.test(pathname)) bumpData();
        if (out !== undefined && !res.headersSent) { if (out[RAW]) sendRaw(req, res, out[RAW]); else json(req, res, out); }
        return;
      }
      throw new HttpError(404, 'Không tìm thấy');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed');

    if (pathname.startsWith('/uploads/')) {
      const f = path.join(UPLOAD_DIR, path.basename(pathname));
      if (await serveFile(req, res, f, 'public, max-age=31536000, immutable')) return;
      throw new HttpError(404, 'Không tìm thấy ảnh');
    }
    const clean = pathname.replace(/\/+$/, '') || '/';
    const blockedIp = () => {
      secLog('allowlist_block', ip, '', 'Mở trang ' + (req._site === 'pm' ? 'Quản lý dự án' : clean));
      return send(req, res, 403, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Không có quyền truy cập</title><body style="font-family:system-ui,sans-serif;max-width:520px;margin:12vh auto;padding:0 20px;color:#1f2937"><h1 style="font-size:22px">Trang quản trị bị giới hạn</h1><p>Trang quản trị chỉ mở được từ mạng đã cho phép. Địa chỉ IP của bạn: <b>${esc(normIp(ip))}</b>.</p><p>Nếu bạn là quản trị viên, hãy dùng mạng của văn phòng hoặc nhờ người quản trị thêm IP này vào danh sách.</p></body>`, MIME['.html'], { 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" });
    };
    if (req._site === 'pm') {
      if (clean === '/') {
        if (!adminIpOk(ip)) return blockedIp();
        return void (await serveFile(req, res, path.join(ROOT, 'admin/pm.html'), 'no-cache', pageTransform({ urls: pageUrls(req) })));
      }
      if (clean === '/quan-ly') { res.writeHead(302, { Location: '/' }); return res.end(); }
      if (PAGES[clean] || /^\/phong\//.test(clean) || clean.startsWith('/uploads/') === false && !/\.[a-z0-9]+$/i.test(clean)) {
        return send(req, res, 404, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Không tìm thấy</title><body style="font-family:system-ui,sans-serif;max-width:520px;margin:12vh auto;padding:0 20px;color:#1f2937"><h1 style="font-size:22px">Không có trang này</h1><p>Đây là web <b>Quản lý dự án</b>. <a href="/">Mở trang quản lý dự án →</a></p></body>`, MIME['.html'], { 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" });
      }
    } else {
      if (clean === '/khieu-nai') { res.writeHead(301, { Location: '/gop-y' + url.search }); return res.end(); }
      if (clean === '/quan-ly' && PM_WEB) { res.writeHead(302, { Location: siteUrls(req).pm, 'Cache-Control': 'no-store' }); return res.end(); }
    }
    if (getSettings().site_maintenance === '1' && !STAFF_PAGES.has(clean) && (PAGES[clean] || /^\/phong\//.test(clean)) && maintenancePage(req, res)) return;
    if ((clean === '/admin' || clean === '/quan-ly') && !adminIpOk(ip)) return blockedIp();
    if (PAGES[clean]) return void (await serveFile(req, res, path.join(ROOT, PAGES[clean]), 'no-cache', pageTransform(STAFF_PAGES.has(clean) ? { urls: siteUrls(req) } : {})));
    const dm = /^\/phong\/([^/]+)$/.exec(clean);
    if (dm) {
      const id = int(dm[1].match(/(\d+)$/)?.[1], -1);
      const r = db.prepare("SELECT title, description, images, price FROM listings WHERE id = ? AND status != 'hidden'").get(id);
      const img = r && parseJSON(r.images, [])[0];
      return void (await serveFile(req, res, path.join(ROOT, 'web/pages/detail.html'), 'no-cache',
        pageTransform(r ? { title: `${r.title} – ${getSettings().site_name}`, desc: str(r.description, 160), image: img ? '/uploads/' + img.f : '' } : {})));
    }
    const mount = /^\/(web|admin|sale|shared)\//.exec(clean);
    const base = mount && CLIENT_DIRS[mount[1]];
    const file = base && path.normalize(path.join(base, clean.slice(mount[0].length)));
    if (file && file.startsWith(base + path.sep) && !file.endsWith('.html') && (await serveFile(req, res, file))) return;
    throw new HttpError(404, 'Không tìm thấy trang');
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error('[Lỗi]', req.method, pathname, e);
    if (res.headersSent) return res.end();
    if (status === 404) { const ip = clientIp(req); if (overLimit('404:' + normIp(ip), 40, 3e5)) { buckets.delete('404:' + normIp(ip)); strike(ip, 'Dò đường dẫn liên tục (nhiều lỗi 404)'); } }
    if (pathname.startsWith('/api/')) return json(req, res, { error: status === 500 ? 'Có lỗi xảy ra, vui lòng thử lại' : e.message, ...(status !== 500 && e.code ? { code: e.code } : {}) }, status);
    if (status === 404 && (await serveFile(req, res, path.join(ROOT, 'web/pages/404.html'), 'no-cache', pageTransform({ title: 'Không tìm thấy trang' }), 404).catch(() => false))) return;
    send(req, res, status, e.message, 'text/plain; charset=utf-8');
  }
};

module.exports = { handle };
