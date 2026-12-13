'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { MAX_IMAGE_BYTES, UPLOAD_DIR } = require('../config');
const { parseJSON } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError } = require('../utils/http');

function imagesOf(rowImages) { return parseJSON(rowImages, []).flatMap((i) => [i.f, i.t]).filter(Boolean); }
function removeFiles(files) {
  for (const f of new Set(files)) {
    const p = path.join(UPLOAD_DIR, path.basename(f));
    fs.rm(p, { force: true }, () => {});
  }
}
function cleanupOrphans() {
  try {
    const used = new Set([...db.prepare('SELECT images FROM listings').all().flatMap((r) => imagesOf(r.images)),
      ...db.prepare('SELECT images FROM tips').all().flatMap((r) => parseJSON(r.images, []).flatMap((i) => [i.f, i.t])),
      ...db.prepare('SELECT info FROM projects').all().flatMap((r) => (parseJSON(r.info, {}).images || []).flatMap((i) => [i.f, i.t])),
      ...parseJSON(db.prepare("SELECT value FROM settings WHERE key = 'hero_board'").get()?.value, {}).slides?.flatMap((i) => [i.f, i.t]) || []]);
    const cutoff = Date.now() - 864e5;
    for (const f of fs.readdirSync(UPLOAD_DIR)) {
      if (used.has(f)) continue;
      const st = fs.statSync(path.join(UPLOAD_DIR, f));
      if (st.mtimeMs < cutoff) fs.rmSync(path.join(UPLOAD_DIR, f), { force: true });
    }
  } catch (e) { console.error('cleanup', e.message); }
}
cleanupOrphans();
setInterval(cleanupOrphans, 6 * 36e5).unref();

const IMG_SIGS = [['jpg', (b) => b[0] === 0xff && b[1] === 0xd8], ['png', (b) => b[0] === 0x89 && b[1] === 0x50],
  ['webp', (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP']];
function saveImage(dataUrl, name) {
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/s.exec(String(dataUrl || ''));
  if (!m) throw new HttpError(400, 'Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_IMAGE_BYTES) throw new HttpError(413, 'Ảnh quá lớn (tối đa 6MB)');
  const sig = IMG_SIGS.find(([, test]) => test(buf));
  if (!sig) throw new HttpError(400, 'Tệp không phải hình ảnh hợp lệ');
  const file = name + '.' + sig[0];
  fs.writeFileSync(path.join(UPLOAD_DIR, file), buf);
  return file;
}

const UPLOAD_NAME = /^[a-z0-9]+-[a-f0-9]{10}(_t)?\.(jpg|png|webp)$/;

module.exports = { imagesOf, removeFiles, saveImage, UPLOAD_NAME };
