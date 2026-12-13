'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { int } = require('../utils/text');

const ROOT = path.resolve(__dirname, '../../..');
const ENV_FILE = path.join(ROOT, '.env');
if (fs.existsSync(ENV_FILE)) {
  try { process.loadEnvFile(ENV_FILE); }
  catch (e) { console.error('[DACOPO] Không đọc được tệp .env (' + e.message + ') – bỏ qua, dùng cấu hình mặc định.'); }
}

const CLIENT_DIRS = Object.fromEntries(['web', 'admin', 'sale', 'shared'].map((d) => [d, path.join(ROOT, d)]));
const DATA_DIR = process.env.DACOPO_DATA || path.join(ROOT, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PM_PORT = process.env.PM_PORT === undefined || process.env.PM_PORT === '' ? PORT + 1 : (Number(process.env.PM_PORT) || 0);
const PM_WEB = PM_PORT > 0 && PM_PORT !== PORT;
const PM_URL = String(process.env.PM_URL || '').replace(/\/+$/, '');
const SITE_URL = String(process.env.SITE_URL || '').replace(/\/+$/, '');
const SESSION_DAYS = 7;
const TRUST_PROXY = /^(1|true|yes|cloudflare)$/i.test(process.env.TRUST_PROXY || '');
const TRUST_CF = /^cloudflare$/i.test(process.env.TRUST_PROXY || '');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_KEEP = Math.max(0, Number(process.env.BACKUP_KEEP ?? 14) || 0);
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const OSRM_URL = /^(off|0|false|no)?$/i.test(process.env.OSRM_URL ?? 'x') ? '' : (process.env.OSRM_URL || 'https://routing.openstreetmap.de/routed-foot').replace(/\/+$/, '');
const OSRM_DELAY = Math.max(0, int(process.env.OSRM_DELAY_MS, 1100));

const FIREWALL_OFF = /^(1|true|yes)$/i.test(process.env.DACOPO_FIREWALL_OFF || '');

module.exports = {
  ROOT, CLIENT_DIRS, DATA_DIR, UPLOAD_DIR, PORT, HOST, PM_PORT, PM_WEB, PM_URL, SITE_URL, SESSION_DAYS, TRUST_PROXY,
  TRUST_CF, BACKUP_DIR, BACKUP_KEEP, MAX_IMAGE_BYTES, OSRM_URL, OSRM_DELAY, FIREWALL_OFF,
};
