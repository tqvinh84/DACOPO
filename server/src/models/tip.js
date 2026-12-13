'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { UPLOAD_DIR } = require('../config');
const { int, parseJSON, str } = require('../utils/text');
const { HttpError } = require('../utils/http');

const TIP_PLATFORMS = ['Facebook', 'Zalo', 'TikTok', 'Chợ Tốt', 'Chung'];
function toTip(t) {
  return { id: t.id, title: t.title, platform: t.platform, content: t.content, pinned: !!t.pinned, published: !!t.published, sort: t.sort,
    images: parseJSON(t.images, []).map((i) => ({ f: i.f, t: i.t || i.f, url: '/uploads/' + i.f, thumb: '/uploads/' + (i.t || i.f), caption: i.caption || '' })),
    created_at: t.created_at, updated_at: t.updated_at };
}
function tipInput(b) {
  const title = str(b.title, 150);
  if (!title) throw new HttpError(400, 'Vui lòng nhập tiêu đề tip');
  const images = (Array.isArray(b.images) ? b.images : []).slice(0, 12).map((i) => ({
    f: path.basename(str(i && i.f, 120)), t: path.basename(str(i && (i.t || i.f), 120)), caption: str(i && i.caption, 200),
  })).filter((i) => i.f && fs.existsSync(path.join(UPLOAD_DIR, i.f)));
  return { title, platform: str(b.platform, 40) || 'Facebook', content: str(b.content, 8000), images: JSON.stringify(images),
    pinned: b.pinned ? 1 : 0, published: b.published === false ? 0 : 1, sort: int(b.sort, 0) };
}

const toSample = (x) => ({ id: x.id, content: x.content, platform: x.platform, source: x.source, note: x.note, active: !!x.active, created_at: x.created_at });
function sampleInput(b) {
  const content = String(b.content ?? '').replace(/\r/g, '').trim().slice(0, 5000);
  if (content.length < 30) throw new HttpError(400, 'Bài mẫu quá ngắn (cần ít nhất 30 ký tự)');
  return { content, platform: str(b.platform, 40) || 'Facebook', source: str(b.source, 200), note: str(b.note, 300), active: b.active === false ? 0 : 1 };
}

module.exports = { TIP_PLATFORMS, toTip, tipInput, toSample, sampleInput };
