'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { BACKUP_DIR, BACKUP_KEEP } = require('../config');
const { db } = require('../config/database');

function autoBackup() {
  if (!BACKUP_KEEP) return;
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const f = path.join(BACKUP_DIR, `dacopo-${new Date().toISOString().slice(0, 10)}.db`);
    if (fs.existsSync(f)) return;
    db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
    const old = fs.readdirSync(BACKUP_DIR).filter((n) => /^dacopo-\d{4}-\d{2}-\d{2}\.db$/.test(n)).sort().reverse().slice(BACKUP_KEEP);
    for (const n of old) fs.rmSync(path.join(BACKUP_DIR, n), { force: true });
  } catch (e) { console.error('[Sao lưu tự động]', e.message); }
}
setTimeout(autoBackup, 5000).unref();
setInterval(autoBackup, 36e5).unref();
