'use strict';
const { int, now, phoneKey } = require('../utils/text');
const { db, tx } = require('../config/database');
const { HttpError, readBody } = require('../utils/http');
const { getSettings } = require('../models/settings');
const { remindDays, remindGroups, reminderSweep } = require('../services/reminderService');

const getReminders = () => {
  reminderSweep();
  const groups = remindGroups(), today = Date.now();
  const toItem = (r) => {
    const g = groups.get(r.gkey);
    const rooms = g ? g.rooms.sort((a, b) => a.activity.localeCompare(b.activity)) : [];
    const owners = [];
    for (const x of rooms) if ((x.owner_phone || x.owner_name) && !owners.some((o) => phoneKey(o.phone) === phoneKey(x.owner_phone) && o.name === x.owner_name)) owners.push({ name: x.owner_name, phone: x.owner_phone });
    return { ...r, project: g ? g.project : r.gkey.startsWith('p:') ? r.gkey.slice(2) : '', quiet_days: Math.floor((today - Date.parse(r.last_activity)) / 864e5),
      rooms: rooms.map((x) => ({ ...x, fresh: x.activity >= r.created_at, quiet_days: Math.floor((today - Date.parse(x.activity)) / 864e5) })), owners: owners.slice(0, 4) };
  };
  const open = db.prepare("SELECT * FROM reminders WHERE status IN ('open', 'snoozed') ORDER BY status = 'snoozed', last_activity").all().map(toItem);
  const history = db.prepare("SELECT id, gkey, label, last_activity, status, created_at, resolved_at, resolved_by FROM reminders WHERE status IN ('done', 'dismissed') ORDER BY resolved_at DESC LIMIT 30").all();
  const soonCut = new Date(today - (remindDays() - 2) * 864e5).toISOString(), cutoff = new Date(today - remindDays() * 864e5).toISOString();
  const upcoming = [...groups.values()].filter((g) => g.last < soonCut && g.last >= cutoff).map((g) => ({ label: g.label, rooms: g.rooms.length, last: g.last, due_in: Math.max(0, remindDays() - Math.floor((today - Date.parse(g.last)) / 864e5)) }));
  const s = getSettings();
  return { days: remindDays(), template: s.remind_template, items: open, history, upcoming };
};

const updateReminder = async ({ req, params, user }) => {
  const b = await readBody(req, 1e4), id = int(params.id);
  const r = db.prepare('SELECT * FROM reminders WHERE id = ?').get(id);
  if (!r) throw new HttpError(404, 'Không tìm thấy lời nhắc');
  const who = user.display_name || user.username;
  if (b.action === 'confirm_all') {
    const g = remindGroups().get(r.gkey), t = now();
    if (g) { const up = db.prepare('UPDATE listings SET checked_at = ? WHERE id = ?'); tx(() => g.rooms.forEach((x) => up.run(t, x.id))); }
    db.prepare("UPDATE reminders SET status = 'done', resolved_at = ?, resolved_by = ? WHERE id = ?").run(t, who + ': còn tất cả', id);
    return { ok: true, confirmed: g ? g.rooms.length : 0 };
  }
  if (b.action === 'done') { db.prepare("UPDATE reminders SET status = 'done', resolved_at = ?, resolved_by = ? WHERE id = ?").run(now(), who, id); return { ok: true }; }
  if (b.action === 'snooze') {
    const days = Math.min(14, Math.max(1, int(b.days, 1)));
    db.prepare("UPDATE reminders SET status = 'snoozed', snooze_until = ? WHERE id = ?").run(new Date(Date.now() + days * 864e5).toISOString(), id);
    return { ok: true };
  }
  if (b.action === 'dismiss') { db.prepare("UPDATE reminders SET status = 'dismissed', resolved_at = ?, resolved_by = ? WHERE id = ?").run(now(), who + ': bỏ qua', id); return { ok: true }; }
  throw new HttpError(400, 'Thao tác không hợp lệ');
};

module.exports = { getReminders, updateReminder };
