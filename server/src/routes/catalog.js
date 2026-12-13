'use strict';
const { int, slugify, str } = require('../utils/text');
const { db } = require('../config/database');
const { HttpError, readBody } = require('../utils/http');
const { route } = require('../utils/router');

for (const [table, extra] of [['categories', ['slug', 'icon', 'description']], ['amenities', ['icon']]]) {
  route('GET', `/api/admin/${table}`, () => db.prepare(`SELECT * FROM ${table} ORDER BY sort, id`).all(), true);
  const save = (b, id) => {
    const name = str(b.name, 80);
    if (name.length < 2) throw new HttpError(400, 'Tên cần ít nhất 2 ký tự');
    const vals = { name, sort: int(b.sort) };
    if (extra.includes('slug')) vals.slug = slugify(b.slug || name);
    if (extra.includes('icon')) vals.icon = str(b.icon, 30) || (table === 'categories' ? 'home' : 'check');
    if (extra.includes('description')) vals.description = str(b.description, 300);
    try {
      if (id) db.prepare(`UPDATE ${table} SET ${Object.keys(vals).map((k) => k + ' = ?').join(', ')} WHERE id = ?`).run(...Object.values(vals), id);
      else id = Number(db.prepare(`INSERT INTO ${table} (${Object.keys(vals)}) VALUES (${Object.keys(vals).map(() => '?')})`).run(...Object.values(vals)).lastInsertRowid);
    } catch (e) { if (/UNIQUE/.test(e.message)) throw new HttpError(400, 'Đường dẫn (slug) đã tồn tại, hãy đổi tên khác'); throw e; }
    return { ok: true, id };
  };
  route('POST', `/api/admin/${table}`, async ({ req }) => save(await readBody(req, 1e4)), true);
  route('PUT', `/api/admin/${table}/:id`, async ({ req, params }) => save(await readBody(req, 1e4), int(params.id)), true);
  route('DELETE', `/api/admin/${table}/:id`, ({ params }) => {
    const id = int(params.id);
    if (table === 'categories') {
      const c = db.prepare('SELECT COUNT(*) c FROM listings WHERE category_id = ?').get(id).c;
      if (c) throw new HttpError(400, `Danh mục đang có ${c} tin. Hãy chuyển các tin sang danh mục khác trước khi xoá.`);
    }
    db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
    return { ok: true };
  }, true);
}
