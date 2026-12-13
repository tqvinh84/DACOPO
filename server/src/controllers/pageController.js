'use strict';
const { str, vnToday } = require('../utils/text');
const { db, tx } = require('../config/database');
const { clientIp, readBody } = require('../utils/http');
const { getSettings } = require('../models/settings');
const { secLog } = require('../middlewares/firewall');
const { ONLINE_MS } = require('../models/user');

const getPages = () => {
  const s = getSettings(), on = Date.now() - ONLINE_MS, today = vnToday();
  const users = db.prepare("SELECT COALESCE(role,'admin') role, COUNT(*) n, COALESCE(SUM(COALESCE(active,1)),0) active FROM users GROUP BY 1").all();
  const by = Object.fromEntries(users.map((r) => [r.role, r]));
  const onl = Object.fromEntries(db.prepare('SELECT app, COUNT(DISTINCT user_id) n FROM sessions WHERE last_seen > ? GROUP BY app').all(on).map((r) => [r.app || 'admin', r.n]));
  const mins = Object.fromEntries(db.prepare('SELECT app, SUM(minutes) m, COUNT(DISTINCT user_id) u FROM usage_daily WHERE day = ? GROUP BY app').all(today).map((r) => [r.app, r]));
  const guest = db.prepare(`SELECT (SELECT COUNT(*) FROM listings WHERE status IN ('available','soon')) open, (SELECT COALESCE(SUM(views),0) FROM listings) views,
    (SELECT COUNT(*) FROM leads WHERE created_at >= ?) leads7, (SELECT COUNT(*) FROM complaints WHERE status IN ('new','processing')) complaints`).get(new Date(Date.now() - 7 * 864e5).toISOString());
  return {
    guest: { maintenance: s.site_maintenance === '1', message: s.maintenance_msg, complaint_on: s.complaint_on !== '0', ...guest },
    sale: { off: s.page_sale_off === '1', accounts: by.sale?.n || 0, active: by.sale?.active || 0, online: onl.sale || 0, minutes_today: mins.sale?.m || 0, users_today: mins.sale?.u || 0 },
    pm: { off: s.page_pm_off === '1', accounts: by.manager?.n || 0, active: by.manager?.active || 0, online: onl.pm || 0, minutes_today: mins.pm?.m || 0, users_today: mins.pm?.u || 0 },
    admin: { accounts: by.admin?.n || 0, online: onl.admin || 0 },
  };
};

const updatePages = async ({ req, user }) => {
  const b = await readBody(req, 1e4), out = {};
  if (b.site_maintenance !== undefined) out.site_maintenance = b.site_maintenance ? '1' : '0';
  if (b.maintenance_msg !== undefined) out.maintenance_msg = str(b.maintenance_msg, 500);
  if (b.complaint_on !== undefined) out.complaint_on = b.complaint_on ? '1' : '0';
  if (b.page_sale_off !== undefined) out.page_sale_off = b.page_sale_off ? '1' : '0';
  if (b.page_pm_off !== undefined) out.page_pm_off = b.page_pm_off ? '1' : '0';
  const up = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  tx(() => { for (const [k, v] of Object.entries(out)) up.run(k, v); });
  if (Object.keys(out).length) secLog('settings', clientIp(req), user.username, 'Bật / tắt trang: ' + Object.entries(out).map(([k, v]) => `${k}=${k === 'maintenance_msg' ? '…' : v}`).join(', '));
  return { ok: true };
};

module.exports = { getPages, updatePages };
