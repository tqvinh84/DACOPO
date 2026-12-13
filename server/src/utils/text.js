'use strict';

const now = () => new Date().toISOString();
const COMBINING_MARKS = new RegExp('[' + String.fromCharCode(0x300) + '-' + String.fromCharCode(0x36f) + ']', 'g');
const fold = (s) =>
  String(s || '')
    .normalize('NFD').replace(COMBINING_MARKS, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slugify = (s) => fold(s).replace(/ /g, '-').slice(0, 80).replace(/-+$/, '') || 'tin';
const str = (v, max = 500) => (v == null ? '' : String(v).trim().slice(0, max));
const int = (v, def = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : def; };
const num = (v, def = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : def; };

const parseJSON = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

const vnToday = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
const dayDiff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);

const phoneKey = (p) => String(p || '').replace(/\D/g, '').slice(-9);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const maskKey = (k) => (k ? k.slice(0, 7) + '••••••••' + k.slice(-4) : '');

const shortMoney = (n) => {
  n = Number(n) || 0;
  if (!n) return 'Liên hệ';
  if (n >= 1e6) return (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' triệu';
  if (n >= 1e3) return Math.round(n / 1e3) + 'k';
  return n + 'đ';
};

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

const dayAgo = (n) => new Date(Date.now() + 7 * 36e5 - n * 864e5).toISOString().slice(0, 10);

const digits = (p) => String(p || '').replace(/\D/g, '');

const uaShort = (ua) => {
  ua = String(ua || '');
  const os = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /coc_coc|CocCoc/i.test(ua) ? 'Cốc Cốc' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : ua ? 'Khác' : '';
  return [br, os].filter(Boolean).join(' · ') || 'Không rõ';
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

module.exports = {
  now, fold, slugify, str, int, num, parseJSON, vnToday, dayDiff, phoneKey, sleep, maskKey, shortMoney, pick,
  shuffle, dayAgo, digits, uaShort, esc,
};
