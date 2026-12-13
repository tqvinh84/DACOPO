'use strict';
const { int, parseJSON, str } = require('../utils/text');
const { HttpError } = require('../utils/http');
const { qSetting } = require('./settings');
const { UPLOAD_NAME } = require('../services/storageService');

const BOARD_MAX = 10;

function heroBoard() {
  const b = parseJSON(qSetting.get('hero_board')?.value, {});
  const slides = (Array.isArray(b.slides) ? b.slides : []).filter((x) => x && UPLOAD_NAME.test(x.f || ''));
  return { on: b.on !== false, interval: Math.min(20, Math.max(3, int(b.interval) || 6)), slides };
}
const safeLink = (v) => {
  const t = str(v, 300).trim();
  if (!t) return '';
  if (/^\/(?![\/\\])[^<>"'`\\]*$/.test(t)) return t.replace(/\s+/g, '%20');
  if (/^https?:\/\/[^\s<>"']+$/i.test(t)) return t;
  if (/^(tel:|zalo:)?[0-9+ .]{8,15}$/.test(t)) return 'tel:' + t.replace(/^(tel:|zalo:)/, '').replace(/[ .]/g, '');
  throw new HttpError(400, `Link “${t.slice(0, 60)}” không hợp lệ – dùng đường dẫn bắt đầu bằng / hoặc https://`);
};

module.exports = { BOARD_MAX, heroBoard, safeLink };
