'use strict';
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const ROOT = path.resolve(__dirname, '..');
const ENV_FILE = path.join(ROOT, '.env');
if (fs.existsSync(ENV_FILE)) { try { process.loadEnvFile(ENV_FILE); } catch {} }
const db = new DatabaseSync(path.join(process.env.DACOPO_DATA || path.join(ROOT, 'data'), 'dacopo.db'));
const salt = crypto.randomBytes(16).toString('hex');
const hash = salt + ':' + crypto.scryptSync('admin123', salt, 64).toString('hex');
let r = db.prepare("UPDATE users SET password = ?, role = 'admin', active = 1 WHERE username = ?").run(hash, 'admin');
try { if (!r.changes) r = db.prepare("INSERT INTO users (username, password, display_name, role, active, created_at) VALUES ('admin', ?, 'Quản trị viên', 'admin', 1, ?)").run(hash, new Date().toISOString()); } catch {}
db.prepare('DELETE FROM sessions').run();
try { db.prepare("UPDATE users SET totp_on = 0, totp_secret = '', totp_pending = '', totp_backup = '[]' WHERE username = 'admin'").run(); } catch {}
try { db.prepare("DELETE FROM settings WHERE key IN ('sec_admin_ips', 'sec_require_2fa')").run(); } catch {}
try { db.prepare('DELETE FROM ip_bans').run(); } catch {}
console.log(r.changes ? '\n  Da dat lai mat khau: tai khoan "admin" / mat khau "admin123"\n' : '\n  Chua co tai khoan admin (hay chay DACOPO it nhat 1 lan).\n');
