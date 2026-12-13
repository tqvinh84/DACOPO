'use strict';
const crypto = require('node:crypto');
const { parseJSON } = require('../utils/text');
const { db } = require('../config/database');

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32enc(buf) {
  let bits = 0, val = 0, out = '';
  for (const b of buf) { val = ((val << 8) | b) & 0xffff; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits) out += B32[(val << (5 - bits)) & 31];
  return out;
}
function b32dec(s) {
  let bits = 0, val = 0; const out = [];
  for (const c of String(s).toUpperCase()) { const i = B32.indexOf(c); if (i < 0) continue; val = ((val << 5) | i) & 0xffff; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
function hotp(key, counter, digits = 6) {
  const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', key).update(b).digest(), o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 10 ** digits).padStart(digits, '0');
}
function totpCheck(secret, code, lastStep = 0) {
  code = String(code || '').replace(/\D/g, '');
  if (code.length !== 6 || !secret) return 0;
  const key = b32dec(secret), st = Math.floor(Date.now() / 3e4);
  for (const d of [0, -1, 1]) {
    const s = st + d;
    if (s > lastStep && crypto.timingSafeEqual(Buffer.from(hotp(key, s)), Buffer.from(code))) return s;
  }
  return 0;
}
const backupHash = (c) => crypto.createHash('sha256').update('dacopo-backup:' + String(c).toLowerCase().replace(/[^a-z0-9]/g, '')).digest('hex');
function newBackupCodes() {
  const codes = Array.from({ length: 8 }, () => { const h = crypto.randomBytes(5).toString('hex'); return h.slice(0, 5) + '-' + h.slice(5); });
  return { codes, stored: JSON.stringify(codes.map(backupHash)) };
}
function verifySecondFactor(uid, code) {
  const u = db.prepare('SELECT totp_secret, totp_last, totp_backup FROM users WHERE id = ?').get(uid);
  if (!u) return false;
  const step = totpCheck(u.totp_secret, code, u.totp_last || 0);
  if (step) { db.prepare('UPDATE users SET totp_last = ? WHERE id = ?').run(step, uid); return true; }
  const raw = String(code || '').trim();
  if (raw.replace(/[^a-z0-9]/gi, '').length === 10) {
    const list = parseJSON(u.totp_backup, []), h = backupHash(raw), i = list.indexOf(h);
    if (i >= 0) { list.splice(i, 1); db.prepare('UPDATE users SET totp_backup = ? WHERE id = ?').run(JSON.stringify(list), uid); return true; }
  }
  return false;
}
const otpTickets = new Map();

setInterval(() => { const t = Date.now(); for (const [k, v] of otpTickets) if (v.exp < t) otpTickets.delete(k); }, 6e5).unref();

module.exports = { b32enc, totpCheck, newBackupCodes, verifySecondFactor, otpTickets };
