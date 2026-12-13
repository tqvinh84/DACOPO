'use strict';
const { HttpError } = require('../utils/http');

const buckets = new Map();
function rateLimit(key, max, windowMs) {
  const t = Date.now(); const b = buckets.get(key);
  if (!b || b.reset < t) { buckets.set(key, { n: 1, reset: t + windowMs }); return; }
  if (++b.n > max) throw new HttpError(429, 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút');
}
setInterval(() => { const t = Date.now(); for (const [k, b] of buckets) if (b.reset < t) buckets.delete(k); }, 6e5).unref();

function overLimit(key, max, windowMs) {
  const t = Date.now(), b = buckets.get(key);
  if (!b || b.reset < t) { buckets.set(key, { n: 1, reset: t + windowMs }); return false; }
  return ++b.n > max;
}
const peekLimit = (key, max) => { const b = buckets.get(key); return !!b && b.reset > Date.now() && b.n >= max; };

module.exports = { buckets, rateLimit, overLimit, peekLimit };
