'use strict';
const { int, now, phoneKey } = require('../utils/text');
const { db, tx } = require('../config/database');
const { getSettings } = require('../models/settings');

const remindDays = () => Math.min(60, Math.max(1, int(getSettings().remind_days, 7)));
const activityOf = (r) => r.checked_at && r.checked_at > (r.updated_at || '') ? r.checked_at : r.updated_at || r.created_at || '';
function remindGroups() {
  const rows = db.prepare(`SELECT id, code, title, status, price, district, address, project, owner_name, owner_phone, checked_at, updated_at, created_at, available_from
    FROM listings WHERE status IN ('available', 'soon') AND COALESCE(is_sample, 0) = 0`).all();
  const groups = new Map();
  for (const r of rows) {
    const pk = phoneKey(r.owner_phone);
    const key = r.project ? 'p:' + r.project : pk ? 'o:' + pk : null;
    if (!key) continue;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { key, project: r.project || '', label: r.project || (r.owner_name ? 'Chủ nhà ' + r.owner_name : 'Chủ nhà ' + r.owner_phone), rooms: [], last: '' }));
    const act = activityOf(r);
    g.rooms.push({ id: r.id, code: r.code, title: r.title, status: r.status, price: r.price, district: r.district, address: r.address, available_from: r.available_from || '',
      owner_name: r.owner_name || '', owner_phone: r.owner_phone || '', activity: act });
    if (act > g.last) g.last = act;
  }
  return groups;
}
function reminderSweep() {
  const groups = remindGroups(), cutoff = new Date(Date.now() - remindDays() * 864e5).toISOString(), t = now();
  const exists = db.prepare('SELECT 1 FROM reminders WHERE gkey = ? AND last_activity = ?');
  const ins = db.prepare("INSERT OR IGNORE INTO reminders (gkey, label, last_activity, status, created_at) VALUES (?,?,?, 'open', ?)");
  let created = 0;
  tx(() => {
    for (const g of groups.values()) if (g.last && g.last < cutoff && !exists.get(g.key, g.last)) { ins.run(g.key, g.label, g.last, t); created++; }
    for (const r of db.prepare("SELECT id, gkey, created_at FROM reminders WHERE status IN ('open', 'snoozed')").all()) {
      const g = groups.get(r.gkey);
      if (!g || g.rooms.every((x) => x.activity >= r.created_at)) db.prepare("UPDATE reminders SET status = 'done', resolved_at = ?, resolved_by = ? WHERE id = ?").run(t, g ? 'Đã xác nhận đủ phòng' : 'Không còn phòng trống', r.id);
    }
    db.prepare("UPDATE reminders SET status = 'open', snooze_until = '' WHERE status = 'snoozed' AND snooze_until <= ?").run(t);
  });
  if (created) console.log(`[DACOPO] Nhắc hỏi chủ nhà: ${created} dự án/chủ nhà quá ${remindDays()} ngày chưa cập nhật`);
  return created;
}
const reminderCount = () => db.prepare("SELECT COUNT(*) n FROM reminders WHERE status = 'open'").get().n;
setTimeout(() => { try { reminderSweep(); } catch (e) { console.error('[Nhắc chủ nhà]', e.message); } }, 300).unref();
setInterval(() => { try { reminderSweep(); } catch (e) { console.error('[Nhắc chủ nhà]', e.message); } }, 36e5).unref();

module.exports = { remindDays, remindGroups, reminderSweep, reminderCount };
