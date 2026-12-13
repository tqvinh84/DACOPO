'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { UPLOAD_DIR } = require('../config');
const { int, str } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError, readBody } = require('../utils/http');
const { UPLOAD_NAME, removeFiles } = require('../services/storageService');
const { BOARD_MAX, heroBoard, safeLink } = require('../models/board');

const getHeroBoard = () => {
  const b = heroBoard();
  return { ...b, slides: b.slides.map((x) => ({ ...x, url: '/uploads/' + x.f, thumb: '/uploads/' + (x.t || x.f) })) };
};

const updateHeroBoard = async ({ req }) => {
  const b = await readBody(req, 6e4);
  const list = Array.isArray(b.slides) ? b.slides : [];
  if (list.length > BOARD_MAX) throw new HttpError(400, `Tối đa ${BOARD_MAX} ảnh trong bảng tin`);
  const slides = list.map((x, i) => {
    const f = String(x?.f || ''), t = String(x?.t || f);
    if (!UPLOAD_NAME.test(f) || !UPLOAD_NAME.test(t) || !fs.existsSync(path.join(UPLOAD_DIR, f))) throw new HttpError(400, `Ảnh số ${i + 1} chưa tải lên xong hoặc không hợp lệ`);
    return { f, t, title: str(x.title, 90), text: str(x.text, 220), tag: str(x.tag, 30), link: safeLink(x.link), btn: str(x.btn, 30) };
  });
  const old = heroBoard();
  const next = { on: b.on !== false, interval: Math.min(20, Math.max(3, int(b.interval) || 6)), slides };
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run('hero_board', JSON.stringify(next));
  const keep = new Set(slides.flatMap((x) => [x.f, x.t]));
  removeFiles(old.slides.flatMap((x) => [x.f, x.t]).filter((f) => f && !keep.has(f)));
  return { ok: true, count: slides.length };
};

module.exports = { getHeroBoard, updateHeroBoard };
