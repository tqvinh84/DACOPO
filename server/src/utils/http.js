'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { CLIENT_DIRS, TRUST_CF, TRUST_PROXY, UPLOAD_DIR } = require('../config');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
};
const COMPRESSIBLE = /^(text\/|application\/(json|javascript|manifest)|image\/svg)/;
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'strict-origin-when-cross-origin',
};
const gzCache = new Map();
const INLINE_HASHES = (() => {
  const set = new Set();
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p);
    else if (f.name.endsWith('.html')) for (const m of fs.readFileSync(p, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)) set.add(`'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  } };
  for (const dir of Object.values(CLIENT_DIRS)) { try { walk(dir); } catch {} }
  return [...set].join(' ');
})();
const CSP = [
  "default-src 'self'", `script-src 'self' ${INLINE_HASHES} https://cdn.sheetjs.com`, "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:", "media-src 'self' blob: https:", "font-src 'self' data:",
  "connect-src 'self' https://nominatim.openstreetmap.org",
  'frame-src https://maps.google.com https://www.google.com https://drive.google.com https://www.tiktok.com https://www.youtube-nocookie.com https://www.youtube.com https://www.facebook.com https://player.vimeo.com',
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'",
].join('; ');

function send(req, res, status, body, type, extra = {}) {
  const headers = { ...SECURITY_HEADERS, 'Content-Type': type, Vary: 'Accept-Encoding', ...extra };
  let buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
  if (buf.length > 1024 && COMPRESSIBLE.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    const key = extra.ETag ? extra.ETag + type : null;
    let gz = key && gzCache.get(key);
    if (!gz) { gz = zlib.gzipSync(buf, { level: 6 }); if (key) { if (gzCache.size > 300) gzCache.clear(); gzCache.set(key, gz); } }
    buf = gz; headers['Content-Encoding'] = 'gzip';
  }
  headers['Content-Length'] = buf.length;
  res.writeHead(status, headers);
  res.end(req.method === 'HEAD' ? undefined : buf);
}
const json = (req, res, data, status = 200, extra = {}) =>
  send(req, res, status, JSON.stringify(data), MIME['.json'], { 'Cache-Control': 'no-store', ...extra });
class HttpError extends Error { constructor(status, msg, code) { super(msg); this.status = status; if (code) this.code = code; } }

const RAW = Symbol('raw');

function sendRaw(req, res, r) {
  const cc = r.priv ? 'private, no-cache' : 'no-cache';
  if (r.etag && req.headers['if-none-match'] === r.etag) { res.writeHead(304, { ETag: r.etag, 'Cache-Control': cc }); return res.end(); }
  const headers = { ...SECURITY_HEADERS, 'Content-Type': MIME['.json'], Vary: 'Accept-Encoding', 'Cache-Control': r.etag ? cc : 'no-store', ...(r.etag ? { ETag: r.etag } : {}) };
  let buf = r.body;
  if (buf.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    buf = r.entry?.gz || zlib.gzipSync(buf, { level: buf.length > 2e5 && !r.entry ? 1 : 6 });
    if (r.entry) r.entry.gz = buf;
    headers['Content-Encoding'] = 'gzip';
  }
  headers['Content-Length'] = buf.length;
  res.writeHead(200, headers); res.end(req.method === 'HEAD' ? undefined : buf);
}

function readBody(req, limit = 1e6) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, 'Dữ liệu gửi lên quá lớn')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!size) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'Dữ liệu không hợp lệ')); }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const out = {};
  for (const p of (req.headers.cookie || '').split(';')) {
    const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  }
  return out;
}

const clientIp = (req) => {
  if (TRUST_PROXY) {
    const h = (TRUST_CF && req.headers['cf-connecting-ip']) || String(req.headers['x-forwarded-for'] || '').split(',')[0];
    if (h && h.trim()) return h.trim();
  }
  return req.socket.remoteAddress || '';
};
const isHttps = (req) => !!req.socket.encrypted || (TRUST_PROXY && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https');
const cookieFlags = (req) => 'HttpOnly; Path=/; SameSite=Lax' + (isHttps(req) ? '; Secure' : '');

async function serveFile(req, res, file, cache = 'no-cache', transform, status = 200) {
  let st;
  try { st = await fs.promises.stat(file); } catch { return false; }
  if (!st.isFile()) return false;
  const etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}${transform ? '-t' : ''}"`;
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  if (!transform && req.headers['if-none-match'] === etag) { res.writeHead(304, { ETag: etag, 'Cache-Control': cache }); res.end(); return true; }
  let body = await fs.promises.readFile(file);
  const extra = { ETag: etag, 'Cache-Control': cache };
  if (transform) { body = transform(body.toString('utf8')); delete extra.ETag; }
  if (file.startsWith(UPLOAD_DIR) && type === MIME['.svg']) extra['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'";
  else if (type === MIME['.html']) extra['Content-Security-Policy'] = CSP;
  send(req, res, status, body, type, extra);
  return true;
}

module.exports = { MIME, send, json, HttpError, RAW, sendRaw, readBody, parseCookies, clientIp, isHttps, cookieFlags, serveFile };
