'use strict';
const { maskKey, now, str } = require('../utils/text');
const { db, tx } = require('../config/database');
const { readBody } = require('../utils/http');
const { DEFAULT_SETTINGS, getSettings } = require('../models/settings');
const { imagesOf, removeFiles } = require('../services/storageService');

const getSiteSettings = () => {
  const s = Object.fromEntries(Object.entries(getSettings()).filter(([k]) => !k.startsWith('sec_')));
  return { ...s, ai_api_key: maskKey(s.ai_api_key), ai_env_key: !!process.env.ANTHROPIC_API_KEY };
};

const updateSiteSettings = async ({ req, user }) => {
  const b = await readBody(req, 5e4);
  if (user.role === 'manager') for (const k of Object.keys(b)) if (!/^(post_|remind_)/.test(k)) delete b[k];
  const up = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  if (typeof b.ai_api_key === 'string' && b.ai_api_key.includes('••')) delete b.ai_api_key;
  tx(() => { for (const k of Object.keys(DEFAULT_SETTINGS)) if (b[k] !== undefined) up.run(k, str(b[k], 3000)); });
  return { ok: true };
};

const clearSamples = () => {
  const rows = db.prepare('SELECT images FROM listings WHERE is_sample = 1').all();
  const r = db.prepare('DELETE FROM listings WHERE is_sample = 1').run();
  removeFiles(rows.flatMap((x) => imagesOf(x.images)));
  return { ok: true, removed: Number(r.changes) };
};

const downloadBackup = ({ res }) => {
  const data = { app: 'DACOPO', exported_at: now() };
  for (const t of ['settings', 'categories', 'amenities', 'listings', 'leads', 'reviews', 'rent_events', 'tips', 'post_samples']) data[t] = db.prepare(`SELECT * FROM ${t}`).all();
  res.setHeader('Content-Disposition', `attachment; filename="dacopo-backup-${now().slice(0, 10)}.json"`);
  return data;
};

module.exports = { getSiteSettings, updateSiteSettings, clearSamples, downloadBackup };
