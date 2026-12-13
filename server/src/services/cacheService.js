'use strict';
const crypto = require('node:crypto');
const { RAW } = require('../utils/http');

var dataGen = 1;
const bumpData = () => { dataGen++; };
const respCache = new Map();

function cacheEntry(key, ttlMs, fn) {
  const t = Date.now(); let e = respCache.get(key);
  if (!e || e.gen !== dataGen || e.exp < t) {
    const body = Buffer.from(JSON.stringify(fn()));
    e = { gen: dataGen, exp: t + ttlMs, body, gz: null, etag: '"c' + crypto.createHash('sha1').update(body).digest('base64url').slice(0, 20) + '"' };
    if (respCache.size > 1500) respCache.clear();
    respCache.set(key, e);
  }
  return e;
}
const cachedJSON = (key, ttlMs, fn, priv = false) => { const e = cacheEntry(key, ttlMs, fn); return { [RAW]: { body: e.body, etag: e.etag, entry: e, priv } }; };

module.exports = { bumpData, cacheEntry, cachedJSON };
