'use strict';
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { DATA_DIR } = require('./index');

const db = new DatabaseSync(path.join(DATA_DIR, 'dacopo.db'));
db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000; PRAGMA cache_size = -32000;
PRAGMA temp_store = MEMORY; PRAGMA mmap_size = 268435456; PRAGMA wal_autocheckpoint = 2000;`);
{
  const prepare = db.prepare.bind(db), stmts = new Map();
  db.prepare = (sql) => {
    let st = stmts.get(sql);
    if (st) { stmts.delete(sql); stmts.set(sql, st); return st; }
    st = prepare(sql); stmts.set(sql, st);
    if (stmts.size > 400) stmts.delete(stmts.keys().next().value);
    return st;
  };
}
db.exec(`
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
  display_name TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, icon TEXT DEFAULT 'home',
  description TEXT DEFAULT '', sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS amenities (id INTEGER PRIMARY KEY, name TEXT NOT NULL, icon TEXT DEFAULT 'check', sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY, code TEXT, title TEXT NOT NULL, slug TEXT, category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  price INTEGER DEFAULT 0, deposit INTEGER DEFAULT 0, area REAL DEFAULT 0,
  address TEXT DEFAULT '', ward TEXT DEFAULT '', district TEXT DEFAULT '', city TEXT DEFAULT '',
  bedrooms INTEGER DEFAULT 1, bathrooms INTEGER DEFAULT 1, max_people INTEGER DEFAULT 2, floor TEXT DEFAULT '',
  electricity_price TEXT DEFAULT '', water_price TEXT DEFAULT '', service_fee TEXT DEFAULT '', internet_fee TEXT DEFAULT '',
  description TEXT DEFAULT '', amenities TEXT DEFAULT '[]', images TEXT DEFAULT '[]', video_url TEXT DEFAULT '',
  status TEXT DEFAULT 'available', featured INTEGER DEFAULT 0, available_from TEXT DEFAULT '',
  contact_name TEXT DEFAULT '', contact_phone TEXT DEFAULT '', note TEXT DEFAULT '',
  views INTEGER DEFAULT 0, search_text TEXT DEFAULT '', is_sample INTEGER DEFAULT 0,
  created_at TEXT, updated_at TEXT);
CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status, featured, created_at);
CREATE INDEX IF NOT EXISTS idx_listings_cat ON listings(category_id);
CREATE INDEX IF NOT EXISTS idx_listings_price ON listings(price);
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY, listing_id INTEGER REFERENCES listings(id) ON DELETE SET NULL,
  type TEXT DEFAULT 'contact', name TEXT, phone TEXT, email TEXT, message TEXT, visit_date TEXT,
  status TEXT DEFAULT 'new', note TEXT DEFAULT '', created_at TEXT);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status, created_at);
`);
const freshTables = new Set();
{
  const have = new Set(db.prepare('PRAGMA table_info(listings)').all().map((c) => c.name));
  for (const c of ['project', 'owner_name', 'owner_phone', 'commission', 'album_url', 'highlights', 'parking_fee', 'checked_at']) {
    if (!have.has(c)) db.exec(`ALTER TABLE listings ADD COLUMN ${c} TEXT DEFAULT ''`);
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_listings_code ON listings(code); CREATE INDEX IF NOT EXISTS idx_listings_project ON listings(project); CREATE INDEX IF NOT EXISTS idx_leads_listing ON leads(listing_id)');
  const uc = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
  if (!uc.has('role')) db.exec("ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'admin'");
  if (!uc.has('phone')) db.exec("ALTER TABLE users ADD COLUMN phone TEXT DEFAULT ''");
  if (!uc.has('active')) db.exec('ALTER TABLE users ADD COLUMN active INTEGER DEFAULT 1');
  for (const [c, t] of [['totp_secret', "TEXT DEFAULT ''"], ['totp_pending', "TEXT DEFAULT ''"], ['totp_on', 'INTEGER DEFAULT 0'], ['totp_last', 'INTEGER DEFAULT 0'], ['totp_backup', "TEXT DEFAULT '[]'"]]) {
    if (!uc.has(c)) db.exec(`ALTER TABLE users ADD COLUMN ${c} ${t}`);
  }
  const sc = new Set(db.prepare('PRAGMA table_info(sessions)').all().map((c) => c.name));
  if (!sc.has('created_at')) {
    db.exec("ALTER TABLE sessions ADD COLUMN created_at INTEGER DEFAULT 0; ALTER TABLE sessions ADD COLUMN last_seen INTEGER DEFAULT 0; ALTER TABLE sessions ADD COLUMN ip TEXT DEFAULT ''; ALTER TABLE sessions ADD COLUMN ua TEXT DEFAULT ''");
    const up = db.prepare('UPDATE sessions SET token = ? WHERE token = ?');
    for (const r of db.prepare('SELECT token FROM sessions').all()) up.run(crypto.createHash('sha256').update(r.token).digest('hex'), r.token);
  }
  db.exec(`
CREATE TABLE IF NOT EXISTS security_log (id INTEGER PRIMARY KEY, at TEXT NOT NULL, ip TEXT DEFAULT '', kind TEXT NOT NULL, username TEXT DEFAULT '', detail TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS idx_seclog_at ON security_log(at);
CREATE INDEX IF NOT EXISTS idx_seclog_kind ON security_log(kind, at);
CREATE INDEX IF NOT EXISTS idx_seclog_user ON security_log(username);
CREATE INDEX IF NOT EXISTS idx_seclog_uip ON security_log(username, ip, at);
CREATE TABLE IF NOT EXISTS ip_bans (ip TEXT PRIMARY KEY, until INTEGER NOT NULL, reason TEXT DEFAULT '', times INTEGER DEFAULT 1, banned_by TEXT DEFAULT '', created_at TEXT);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);`);
  db.exec(`
CREATE TABLE IF NOT EXISTS fb_groups (id INTEGER PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, area TEXT DEFAULT '', members TEXT DEFAULT '',
  note TEXT DEFAULT '', active INTEGER DEFAULT 1, sort INTEGER DEFAULT 0, created_at TEXT);
CREATE TABLE IF NOT EXISTS sale_posts (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_ids TEXT DEFAULT '[]', intro TEXT DEFAULT '', outro TEXT DEFAULT '', images TEXT DEFAULT '[]', emoji INTEGER DEFAULT 1, created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS sale_shares (id INTEGER PRIMARY KEY, post_id INTEGER REFERENCES sale_posts(id) ON DELETE SET NULL, user_id INTEGER,
  group_id INTEGER REFERENCES fb_groups(id) ON DELETE SET NULL, group_name TEXT DEFAULT '', listing_codes TEXT DEFAULT '', post_url TEXT DEFAULT '', created_at TEXT);
CREATE INDEX IF NOT EXISTS idx_shares_user ON sale_shares(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_shares_gu ON sale_shares(group_id, user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_shares_group ON sale_shares(group_id, created_at);
CREATE INDEX IF NOT EXISTS idx_shares_post ON sale_shares(post_id);
CREATE INDEX IF NOT EXISTS idx_sale_posts_user ON sale_posts(user_id, updated_at);`);
  if (!have.has('lat')) db.exec('ALTER TABLE listings ADD COLUMN lat REAL');
  if (!have.has('lng')) db.exec('ALTER TABLE listings ADD COLUMN lng REAL');
  db.exec(`
CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY, listing_id INTEGER REFERENCES listings(id) ON DELETE SET NULL, name TEXT NOT NULL,
  phone TEXT DEFAULT '', rating INTEGER NOT NULL, comment TEXT DEFAULT '', status TEXT DEFAULT 'pending', verified INTEGER DEFAULT 0,
  reply TEXT DEFAULT '', created_at TEXT);
CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews(status, created_at);
CREATE INDEX IF NOT EXISTS idx_reviews_listing ON reviews(listing_id);
CREATE TABLE IF NOT EXISTS rent_events (id INTEGER PRIMARY KEY, listing_id INTEGER, created_at TEXT);`);
  if (!new Set(db.prepare('PRAGMA table_info(sale_posts)').all().map((c) => c.name)).has('body')) db.exec("ALTER TABLE sale_posts ADD COLUMN body TEXT DEFAULT ''");
  const hasTable = (t) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t);
  const newTips = !hasTable('tips'), newSamples = !hasTable('post_samples');
  db.exec(`
CREATE TABLE IF NOT EXISTS tips (id INTEGER PRIMARY KEY, title TEXT NOT NULL, platform TEXT DEFAULT 'Facebook', content TEXT DEFAULT '',
  images TEXT DEFAULT '[]', pinned INTEGER DEFAULT 0, published INTEGER DEFAULT 1, sort INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS post_samples (id INTEGER PRIMARY KEY, content TEXT NOT NULL, platform TEXT DEFAULT 'Facebook', source TEXT DEFAULT '',
  note TEXT DEFAULT '', active INTEGER DEFAULT 1, created_at TEXT);`);
  if (newTips) freshTables.add('tips');
  if (newSamples) freshTables.add('samples');
  for (const [c, t] of [['pub_lat', 'REAL'], ['pub_lng', 'REAL'], ['pub_src', "TEXT DEFAULT ''"], ['pub_for', "TEXT DEFAULT ''"]]) {
    if (!have.has(c)) db.exec(`ALTER TABLE listings ADD COLUMN ${c} ${t}`);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS projects (name TEXT PRIMARY KEY, tier TEXT DEFAULT 'maintain', exclusive_from TEXT DEFAULT '',
  exclusive_until TEXT DEFAULT '', note TEXT DEFAULT '', updated_at TEXT);`);
  {
    const pc = new Set(db.prepare('PRAGMA table_info(projects)').all().map((c) => c.name));
    if (!pc.has('info')) db.exec(`ALTER TABLE projects ADD COLUMN info TEXT DEFAULT '{}'`);
    if (!pc.has('created_at')) db.exec(`ALTER TABLE projects ADD COLUMN created_at TEXT DEFAULT ''`);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS reminders (id INTEGER PRIMARY KEY, gkey TEXT NOT NULL, label TEXT DEFAULT '', last_activity TEXT NOT NULL,
  status TEXT DEFAULT 'open', snooze_until TEXT DEFAULT '', created_at TEXT, resolved_at TEXT DEFAULT '', resolved_by TEXT DEFAULT '', UNIQUE(gkey, last_activity));
CREATE INDEX IF NOT EXISTS idx_reminders_status ON reminders(status);`);
  {
    const uc2 = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
    for (const [c, t] of [['must_change_pw', 'INTEGER DEFAULT 0'], ['last_login', "TEXT DEFAULT ''"], ['email', "TEXT DEFAULT ''"], ['note', "TEXT DEFAULT ''"]]) {
      if (!uc2.has(c)) db.exec(`ALTER TABLE users ADD COLUMN ${c} ${t}`);
    }
    const sc2 = new Set(db.prepare('PRAGMA table_info(sessions)').all().map((c) => c.name));
    if (!sc2.has('app')) db.exec("ALTER TABLE sessions ADD COLUMN app TEXT DEFAULT ''");
  }
  db.exec(`
CREATE TABLE IF NOT EXISTS hr_staff (id INTEGER PRIMARY KEY, user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL, full_name TEXT NOT NULL,
  phone TEXT DEFAULT '', email TEXT DEFAULT '', position TEXT DEFAULT '', department TEXT DEFAULT '', status TEXT DEFAULT 'official',
  start_date TEXT DEFAULT '', end_date TEXT DEFAULT '', birthday TEXT DEFAULT '', id_number TEXT DEFAULT '', address TEXT DEFAULT '',
  emergency TEXT DEFAULT '', bank TEXT DEFAULT '', target_posts INTEGER DEFAULT 0, note TEXT DEFAULT '', created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS usage_daily (user_id INTEGER NOT NULL, day TEXT NOT NULL, app TEXT NOT NULL, minutes INTEGER DEFAULT 0,
  first_at TEXT, last_at TEXT, PRIMARY KEY (user_id, day, app));
CREATE TABLE IF NOT EXISTS complaints (id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT DEFAULT '',
  kind TEXT DEFAULT 'other', listing_code TEXT DEFAULT '', content TEXT NOT NULL, status TEXT DEFAULT 'new', priority TEXT DEFAULT 'normal',
  handler TEXT DEFAULT '', response TEXT DEFAULT '', note TEXT DEFAULT '', ip TEXT DEFAULT '', created_at TEXT, updated_at TEXT, resolved_at TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status, created_at);`);
}

function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

module.exports = { db, freshTables, tx };
