(function () {
  'use strict';
  const { icon, esc, priceShort, toast, $, $$ } = D;
  const ADM = window.ADM = window.ADM || {};
  ADM.views = ADM.views || {};

  const IMG_RE = /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i;
  const SHEET_RE = /\.(xlsx|xlsm)$/i, DOC_RE = /\.docx$/i, TEXT_RE = /\.(txt|md|csv|tsv|json|html?)$/i, PDF_RE = /\.pdf$/i;
  const SKIP_RE = /(^|\/)(\.|__MACOSX|Thumbs\.db|desktop\.ini|~\$)/i;
  const FIELDS = ['code', 'title', 'category', 'project', 'address', 'ward', 'district', 'city', 'price', 'deposit', 'area', 'bedrooms', 'bathrooms', 'max_people',
    'floor', 'electricity_price', 'water_price', 'service_fee', 'internet_fee', 'parking_fee', 'description', 'highlights', 'available_from',
    'owner_name', 'owner_phone', 'commission', 'note', 'video_url', 'status'];
  const NUM = new Set(['price', 'deposit', 'area', 'bedrooms', 'bathrooms', 'max_people']);
  const STATUS = { available: 'Còn trống', soon: 'Sắp trống', rented: 'Đã thuê', hidden: 'Đang ẩn' };
  const MAX_IMG = 30;

  const S = ADM.assistant = ADM.assistant || { files: [], root: '', rooms: [], chat: [], ai: null, mode: null, busy: false, open: null, seq: 0 };
  const urls = new Map();
  const imgUrl = (p) => { if (!urls.has(p)) { const f = S.files.find((x) => x.path === p); urls.set(p, f ? URL.createObjectURL(f.file) : ''); } return urls.get(p); };
  const fz = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const cats = () => ADM.ST.site.categories, amens = () => ADM.ST.site.amenities;

  async function unzip(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('tệp bị hỏng hoặc không đúng định dạng');
    const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
    const ents = {}, td = new TextDecoder();
    for (let k = 0; k < n && dv.getUint32(p, true) === 0x02014b50; k++) {
      const nlen = dv.getUint16(p + 28, true);
      ents[td.decode(u8.subarray(p + 46, p + 46 + nlen))] = { method: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), off: dv.getUint32(p + 42, true) };
      p += 46 + nlen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    }
    const read = async (name) => {
      const e = ents[name]; if (!e) return null;
      const start = e.off + 30 + dv.getUint16(e.off + 26, true) + dv.getUint16(e.off + 28, true);
      const data = u8.subarray(start, start + e.size);
      if (e.method === 0) return td.decode(data);
      if (e.method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('trình duyệt không hỗ trợ giải nén – hãy dùng Chrome/Edge bản mới');
      return td.decode(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    };
    return { names: Object.keys(ents), read };
  }
  const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
  const tags = (node, name) => [...node.getElementsByTagName(name)];
  const colIdx = (ref) => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  async function readXlsx(buf) {
    const z = await unzip(buf);
    const ssx = await z.read('xl/sharedStrings.xml');
    const shared = ssx ? tags(xml(ssx), 'si').map((si) => tags(si, 't').filter((t) => !t.closest || !t.closest('rPh')).map((t) => t.textContent).join('')) : [];
    const wb = xml(await z.read('xl/workbook.xml') || '<x/>');
    const rels = Object.fromEntries(tags(xml(await z.read('xl/_rels/workbook.xml.rels') || '<x/>'), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
    const sheets = [];
    for (const sh of tags(wb, 'sheet')) {
      let target = rels[sh.getAttribute('r:id')] || '';
      target = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
      const src = await z.read(target); if (!src) continue;
      const rows = [];
      for (const row of tags(xml(src), 'row')) {
        const r = [];
        for (const c of tags(row, 'c')) {
          const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]?.textContent ?? '';
          const val = t === 's' ? shared[+v] ?? '' : t === 'inlineStr' ? tags(c, 't').map((x) => x.textContent).join('') : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : v;
          r[colIdx(c.getAttribute('r') || 'A')] = val;
        }
        const ri = (+row.getAttribute('r') || rows.length + 1) - 1;
        rows[ri] = Array.from(r, (x) => x ?? '');
      }
      const clean = rows.filter((r) => r && r.some((x) => String(x).trim()));
      if (clean.length) sheets.push({ name: sh.getAttribute('name') || 'Sheet', rows: clean });
    }
    return sheets;
  }
  async function readDocx(buf) {
    const z = await unzip(buf);
    const doc = xml(await z.read('word/document.xml') || '<x/>');
    const body = doc.getElementsByTagName('w:body')[0]; if (!body) return '';
    const text = (n) => tags(n, 'w:p').map((p) => tags(p, 'w:t').map((t) => t.textContent).join('')).join(' ').trim();
    const out = [];
    for (const el of body.children) {
      if (el.tagName === 'w:p') out.push(tags(el, 'w:t').map((t) => t.textContent).join(''));
      else if (el.tagName === 'w:tbl') for (const tr of tags(el, 'w:tr')) out.push(tags(tr, 'w:tc').map(text).join('\t'));
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  async function readText(file) {
    const buf = await file.arrayBuffer();
    let t = new TextDecoder('utf-8').decode(buf);
    if ((t.match(/�/g) || []).length > 3) { try { t = new TextDecoder('windows-1258').decode(buf); } catch {} }
    t = t.replace(/^﻿/, '');
    if (/\.html?$/i.test(file.name)) { const d = new DOMParser().parseFromString(t, 'text/html'); t = d.body?.innerText || d.body?.textContent || ''; }
    return t;
  }
  const rowsText = (rows) => rows.map((r) => r.map((x) => String(x).replace(/\s+/g, ' ').trim()).join('\t')).join('\n');
  const toB64 = (buf) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };

  async function loadFiles(list) {
    list = list.filter((x) => x.file && !SKIP_RE.test(x.path));
    if (!list.length) return toast('Thư mục trống hoặc không có tệp đọc được', 'error');
    urls.forEach((u) => u && URL.revokeObjectURL(u)); urls.clear();
    const firsts = new Set(list.map((x) => x.path.split('/')[0]));
    S.root = firsts.size === 1 && list.every((x) => x.path.includes('/')) ? [...firsts][0] : '';
    S.files = list.map(({ file, path }) => {
      const rel = S.root ? path.slice(S.root.length + 1) : path;
      const name = rel.split('/').pop();
      const kind = IMG_RE.test(name) ? 'image' : SHEET_RE.test(name) ? 'sheet' : DOC_RE.test(name) ? 'doc' : TEXT_RE.test(name) ? 'text' : PDF_RE.test(name) ? 'pdf' : /\.(xls|doc)$/i.test(name) ? 'old' : 'other';
      return { file, path: rel, dir: rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '', name, kind, size: file.size };
    }).sort((a, b) => a.path.localeCompare(b.path, 'vi', { numeric: true }));
    S.rooms = []; S.open = null; ADM.ST.dirty = false;
    const info = S.files.filter((f) => ['sheet', 'doc', 'text', 'pdf'].includes(f.kind));
    say('me', `${icon('folder')} Đã chọn thư mục <b>${esc(S.root || 'tệp đã chọn')}</b>`);
    render();
    for (const f of info) {
      try {
        if (f.kind === 'sheet') { f.sheets = await readXlsx(await f.file.arrayBuffer()); f.text = f.sheets.map((s) => `[Trang tính: ${s.name}]\n${rowsText(s.rows)}`).join('\n\n'); }
        else if (f.kind === 'doc') f.text = await readDocx(await f.file.arrayBuffer());
        else if (f.kind === 'text') f.text = await readText(f.file);
        else if (f.kind === 'pdf') f.pdf = true;
      } catch (e) { f.error = e.message; }
    }
    const imgs = S.files.filter((f) => f.kind === 'image');
    const dirs = new Set(S.files.map((f) => f.dir).filter(Boolean));
    const bad = S.files.filter((f) => f.error || f.kind === 'old');
    const pdfs = info.filter((f) => f.kind === 'pdf');
    say('bot', `Mình đã xem qua thư mục: <b>${info.length}</b> tệp thông tin, <b>${imgs.length}</b> ảnh${dirs.size ? `, <b>${dirs.size}</b> thư mục con` : ''}.
      ${info.length ? `<ul class="as-files">${info.slice(0, 12).map((f) => `<li>${icon(f.kind === 'sheet' ? 'grid' : 'book')} ${esc(f.path)}${f.error ? ` <span class="bad">– không đọc được: ${esc(f.error)}</span>` : f.kind === 'pdf' ? ' <span class="muted">– PDF (chỉ đọc ở chế độ AI)</span>' : ''}</li>`).join('')}${info.length > 12 ? `<li class="muted">… và ${info.length - 12} tệp khác</li>` : ''}</ul>` : '<br><span class="bad">Không thấy tệp thông tin (Excel, Word, CSV, TXT, PDF). Trợ lý cần ít nhất một tệp mô tả phòng.</span>'}
      ${bad.some((f) => f.kind === 'old') ? '<br><span class="bad">Có tệp Excel/Word đời cũ (.xls/.doc) – hãy mở và “Lưu thành” .xlsx/.docx rồi chọn lại.</span>' : ''}
      ${info.length ? `<br>Bấm <b>${S.ai ? 'Đọc bằng AI' : 'Đọc nhanh'}</b> để mình lập danh sách phòng.${pdfs.length && !S.ai ? ' (Tệp PDF cần bật AI.)' : ''}` : ''}`);
    render();
  }
  async function fromDrop(dt) {
    const items = [...(dt.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
    if (!items.length) return [...dt.files].map((file) => ({ file, path: file.name }));
    const out = [];
    const walk = async (entry, prefix) => {
      if (entry.isFile) { const file = await new Promise((res, rej) => entry.file(res, rej)); out.push({ file, path: prefix + entry.name }); return; }
      const reader = entry.createReader();
      let batch;
      do { batch = await new Promise((res, rej) => reader.readEntries(res, rej)); for (const e of batch) await walk(e, prefix + entry.name + '/'); } while (batch.length);
    };
    for (const e of items) await walk(e, '');
    return out;
  }

  const blank = () => ({ ...Object.fromEntries(FIELDS.map((k) => [k, NUM.has(k) ? 0 : ''])), status: 'available', amenities: [], images: [], source: '', ai_warnings: [] });
  const catName = (id) => cats().find((c) => c.id === +id)?.name || '';
  function normalize(r, src) {
    const o = blank();
    for (const k of FIELDS) if (r[k] !== undefined && r[k] !== null && r[k] !== '') o[k] = NUM.has(k) ? Number(String(r[k]).replace(',', '.')) || 0 : String(r[k]);
    if (r.category_id && !r.category) o.category = catName(r.category_id);
    o.category = matchCat(o.category) || cats()[0]?.name || '';
    o.amenities = [...new Set((r.amenities || []).map((a) => (typeof a === 'number' ? amens().find((x) => x.id === a)?.name : amens().find((x) => fz(x.name) === fz(a))?.name)).filter(Boolean))];
    if (!STATUS[o.status]) o.status = 'available';
    o.images = (r.images || []).filter((p) => S.files.some((f) => f.path === p)).slice(0, MAX_IMG);
    o.source = r.source || src || '';
    o.ai_warnings = (r.warnings || []).filter(Boolean);
    if (!o.title.trim() && (o.area || o.district)) o.title = [o.category || 'Phòng', o.area ? o.area + 'm²' : '', o.project ? o.project : '', o.district ? '– ' + o.district : ''].filter(Boolean).join(' ');
    o._id = ++S.seq; o.include = true;
    return o;
  }
  function matchCat(name) {
    const f = fz(name).trim(); if (!f) return '';
    return (cats().find((c) => fz(c.name) === f) || cats().find((c) => f.includes(fz(c.name)) || fz(c.name).includes(f)))?.name || '';
  }
  function matchImages(rooms) {
    const imgs = S.files.filter((f) => f.kind === 'image');
    const key = (s) => fz(s).replace(/[^a-z0-9]/g, '');
    for (const r of rooms) {
      if (r.images.length) continue;
      const code = key(r.code);
      let pick = code.length >= 2 ? imgs.filter((f) => { const parts = f.path.split('/').map((p) => key(p.replace(/\.[^.]+$/, ''))); return parts.some((p) => p === code || (code.length >= 3 && p.startsWith(code) && !/\d/.test(p[code.length] || ''))); }) : [];
      const srcDir = S.files.find((f) => f.path === r.source)?.dir;
      if (!pick.length && srcDir && rooms.filter((x) => S.files.find((f) => f.path === x.source)?.dir === srcDir).length === 1) pick = imgs.filter((f) => f.dir === srcDir || f.dir.startsWith(srcDir + '/'));
      if (!pick.length && rooms.length === 1) pick = imgs;
      r.images = pick.slice(0, MAX_IMG).map((f) => f.path);
    }
  }
  const SHARED = ['electricity_price', 'water_price', 'service_fee', 'internet_fee', 'parking_fee', 'address', 'ward', 'district', 'city', 'project'];
  function mergeShared(rooms, info, dir) {
    const scope = rooms.filter((r) => { const d = S.files.find((f) => f.path === r.source)?.dir || ''; return d === dir || d.startsWith(dir ? dir + '/' : ''); });
    for (const r of scope) {
      for (const k of SHARED) if (!r[k] && info[k]) r[k] = info[k];
      r.amenities = [...new Set([...r.amenities, ...info.amenities])];
      if (info.description && !r.description.includes(info.description.slice(0, 40))) r.description = (r.description ? r.description + '\n\n' : '') + info.description;
    }
    return scope.length;
  }
  function offlineParse() {
    if (!ADM.parseRoomText || !ADM._test?.rowsToRooms) throw new Error('Bộ đọc nhanh chưa sẵn sàng, hãy tải lại trang');
    const out = [], shared = [];
    const order = { sheet: 0, text: 1, doc: 2 };
    for (const f of [...S.files].sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9))) {
      if (f.kind === 'sheet') for (const sh of f.sheets || []) {
        const head = sh.rows.findIndex((row) => row.filter((x) => String(x).trim()).length >= 2);
        const { rooms, map } = ADM._test.rowsToRooms(sh.rows.slice(Math.max(0, head)));
        if (map.filter(Boolean).length >= 2) rooms.forEach((r) => out.push(normalize(r, f.path)));
      }
      if ((f.kind === 'text' || f.kind === 'doc') && f.text) {
        if (/\.(csv|tsv)$/i.test(f.name) || (f.text.split('\n')[0].split('\t').length >= 3 && f.text.split('\n').length > 2)) {
          const { rooms, map } = ADM._test.rowsToRooms(ADM._test.parseDelimited(f.text));
          if (map.filter(Boolean).length >= 2) { rooms.forEach((r) => out.push(normalize(r, f.path))); continue; }
        }
        const blocks = f.text.split(/\n\s*(?:-{3,}|={3,}|_{3,}|\*{3,})\s*\n|\n\s*\n\s*\n/).map((b) => b.trim()).filter((b) => b.length > 20);
        const many = blocks.length > 1 && blocks.filter((b) => ADM.parseRoomText(b).price).length > 1;
        const whole = ADM.parseRoomText(f.text);
        if (!many && !whole.price && out.length) { const n = normalize(whole, f.path); n.description = f.text.trim().slice(0, 3000); n.category = ''; shared.push([n, f.dir]); continue; }
        for (const b of many ? blocks : [f.text.trim()]) {
          const d = ADM.parseRoomText(b);
          if (!d.price && !d.area && !d.address && !many) { if (b.length < 60) continue; }
          d.description = b.slice(0, 4000);
          out.push(normalize(d, f.path));
        }
      }
    }
    for (const [info, dir] of shared) if (!mergeShared(out, info, dir)) out.push(info);
    matchImages(out);
    return out;
  }
  const draftForAI = () => S.rooms.filter((r) => r.include).map((r) => ({ ...Object.fromEntries(FIELDS.map((k) => [k, r[k]])), amenities: r.amenities, images: r.images, source: r.source, warnings: r.ai_warnings }));
  function aiPayload(extra = {}) {
    const files = S.files.filter((f) => f.text).map((f) => ({ path: f.path, text: f.text.slice(0, 120000) }));
    let pdfBytes = 0;
    const pdfs = S.files.filter((f) => f.kind === 'pdf' && f.pdf).filter((f) => (pdfBytes += f.size) <= 12e6 && f.size <= 8e6);
    return { files, pdfs, images: S.files.filter((f) => f.kind === 'image').map((f) => f.path), ...extra };
  }
  async function attachPdfs(body) {
    body.pdfs = await Promise.all(body.pdfs.map(async (f) => ({ path: f.path, data: toB64(await f.file.arrayBuffer()) })));
    return body;
  }
  async function runParse() {
    if (S.busy) return;
    if (!S.files.some((f) => f.text || f.pdf)) return toast('Hãy chọn thư mục có tệp thông tin phòng trước', 'error');
    if (S.rooms.length && !confirm('Đọc lại từ đầu? Danh sách phòng và các chỉnh sửa hiện tại sẽ bị thay thế.')) return;
    S.busy = true; render();
    try {
      if (S.mode === 'ai') {
        say('bot', '<span class="as-typing">Đang đọc thư mục bằng AI – thường mất 20–90 giây tuỳ số phòng…</span>', true); render();
        const r = await ADM.call('/api/admin/assistant/parse', { method: 'POST', body: await attachPdfs(aiPayload()) });
        S.rooms = r.rooms.map((x) => normalize(x)); matchImages(S.rooms);
        dropTyping(); say('bot', esc(r.message || '') + summary());
      } else {
        S.rooms = offlineParse();
        say('bot', (S.rooms.length ? `Mình đã nhận dạng nhanh (không dùng AI) được <b>${S.rooms.length}</b> phòng.` : 'Mình chưa nhận ra phòng nào bằng cách đọc nhanh.') + summary()
          + (S.ai ? '' : '<br><span class="muted">Mẹo: thêm khoá Claude trong ' + (D.URLS.admin ? '<a href="' + D.URLS.admin + '#/settings" target="_blank">Trang Admin → Cài đặt website</a>' : '<b>Trang Admin → Cài đặt website</b> (nhờ Admin)') + ' để trợ lý đọc được tài liệu tự do (Word, PDF, ghi chú lộn xộn) và sửa theo lời nhắn.</span>'));
      }
      ADM.ST.dirty = S.rooms.length > 0;
    } catch (e) { dropTyping(); say('bot', `<span class="bad">${icon('alert')} ${esc(e.message)}</span>`); }
    S.busy = false; render();
  }
  async function sendInstruction(text) {
    say('me', esc(text));
    if (S.mode !== 'ai') {
      say('bot', 'Chỉnh sửa bằng lời nhắn cần chế độ <b>AI</b>. Ở chế độ đọc nhanh, bạn sửa trực tiếp trong bảng bên phải nhé (bấm vào từng phòng để xem đủ thông tin và chọn ảnh).');
      return render();
    }
    if (!S.files.length) { say('bot', 'Hãy chọn thư mục phòng trước nhé.'); return render(); }
    S.busy = true; say('bot', '<span class="as-typing">Đang xử lý yêu cầu…</span>', true); render();
    try {
      const r = await ADM.call('/api/admin/assistant/parse', { method: 'POST', body: await attachPdfs(aiPayload({ draft: S.rooms.length ? draftForAI() : null, instruction: text })) });
      const keepOut = S.rooms.filter((x) => !x.include);
      S.rooms = [...r.rooms.map((x) => normalize(x)), ...keepOut]; matchImages(S.rooms);
      dropTyping(); say('bot', esc(r.message || 'Đã cập nhật.') + summary());
      ADM.ST.dirty = S.rooms.length > 0;
    } catch (e) { dropTyping(); say('bot', `<span class="bad">${icon('alert')} ${esc(e.message)}</span>`); }
    S.busy = false; render();
  }
  const issues = (r) => [!r.price && 'thiếu giá', !r.area && 'thiếu diện tích', !r.district && 'thiếu quận', !r.address && 'thiếu địa chỉ', !r.images.length && 'chưa có ảnh'].filter(Boolean);
  function summary() {
    if (!S.rooms.length) return '';
    const noImg = S.rooms.filter((r) => !r.images.length).length, miss = S.rooms.filter((r) => issues(r).some((x) => x !== 'chưa có ảnh')).length;
    const used = new Set(S.rooms.flatMap((r) => r.images)), free = S.files.filter((f) => f.kind === 'image' && !used.has(f.path)).length;
    return `<br><span class="as-sum">${S.rooms.length} phòng${miss ? ` · <b class="warn">${miss} thiếu thông tin</b>` : ''}${noImg ? ` · <b class="warn">${noImg} chưa có ảnh</b>` : ''}${free ? ` · ${free} ảnh chưa gắn` : ''}</span>
      <br>Kiểm tra bảng bên phải, bấm vào từng phòng để sửa chi tiết và chọn ảnh, rồi bấm <b>Lưu vào kho</b>.`;
  }

  async function commit() {
    const list = S.rooms.filter((r) => r.include);
    if (!list.length) return toast('Chưa chọn phòng nào để lưu', 'error');
    const opts = $('#asOpts');
    const status = opts.status.value, dup = opts.dup.value;
    const weak = list.filter((r) => !r.price || !r.district);
    if (weak.length && status !== 'hidden' && !confirm(`${weak.length} phòng còn thiếu giá hoặc quận. Lưu ở trạng thái “Đang ẩn” sẽ an toàn hơn. Vẫn lưu và hiển thị?`)) return;
    const total = list.reduce((s, r) => s + r.images.length, 0);
    const m = ADM.modal(`<h3>${icon('upload')} Đang lưu vào kho phòng</h3><p class="muted" id="cmMsg">Đang nén & tải ảnh…</p><div class="as-prog"><i id="cmBar"></i></div>`);
    const bar = $('#cmBar', m), msg = $('#cmMsg', m);
    let done = 0;
    const out = list.map((r) => ({ ...Object.fromEntries(FIELDS.map((k) => [k, r[k]])), category: r.category, amenities: r.amenities, images: [] }));
    try {
      const jobs = list.flatMap((r, i) => r.images.map((p, j) => ({ i, j, p })));
      const worker = async () => {
        for (let job; (job = jobs.shift());) {
          const f = S.files.find((x) => x.path === job.p);
          try {
            const [data, thumb] = await Promise.all([ADM.compress(f.file, 1600, 0.82), ADM.compress(f.file, 560, 0.75)]);
            const u = await ADM.call('/api/admin/upload', { method: 'POST', body: { data, thumb } });
            (out[job.i]._imgs ||= [])[job.j] = { f: u.f, t: u.t };
          } catch (e) { toast(`Bỏ qua ảnh “${job.p}”: ${e.message}`, 'error'); }
          done++; bar.style.width = (done / Math.max(1, total)) * 100 + '%'; msg.textContent = `Đang nén & tải ảnh ${done}/${total}…`;
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      out.forEach((o) => { o.images = (o._imgs || []).filter(Boolean); delete o._imgs; });
      msg.textContent = 'Đang lưu thông tin phòng…';
      const r = await ADM.call('/api/admin/assistant/commit', { method: 'POST', body: { rooms: out, status: status === 'keep' ? '' : status, on_duplicate: dup } });
      m.close();
      ADM.invalidate(); ADM.refreshBadges(); ADM.ST.dirty = false;
      const saved = new Set(list.map((x) => x._id));
      S.rooms = S.rooms.filter((x) => !saved.has(x._id));
      say('bot', `${icon('check')} Đã lưu: <b>${r.created}</b> phòng mới${r.updated ? `, <b>${r.updated}</b> phòng cập nhật` : ''}${r.skipped ? `, bỏ qua <b>${r.skipped}</b> phòng trùng mã` : ''}.
        <div class="as-links">${r.items.filter((x) => x.action !== 'skipped').slice(0, 30).map((x) => `<a href="#/listings/${x.id}">${esc(x.code)}</a>`).join('')}</div>
        ${status === 'hidden' ? 'Các phòng đang <b>ẩn</b> – mở từng phòng kiểm tra rồi chuyển sang “Còn trống” để hiện lên web.' : 'Các phòng đã có trong <a href="#/">Giỏ hàng</a>.'}`);
      render();
      toast('Đã lưu vào kho phòng', 'success');
    } catch (e) { m.close(); toast(e.message, 'error'); say('bot', `<span class="bad">${icon('alert')} Lưu chưa thành công: ${esc(e.message)}. Ảnh đã tải lên sẽ tự dọn sau 1 ngày; bạn có thể bấm lưu lại.</span>`); render(); }
  }

  function say(role, html, typing = false) { S.chat.push({ role, html, typing }); }
  function dropTyping() { S.chat = S.chat.filter((m) => !m.typing); }

  ADM.views.assistant = async function () {
    ADM.setTitle('Trợ lý AI nhập phòng', 'Chọn thư mục chứa thông tin & hình ảnh phòng – trợ lý tự lập danh sách để bạn kiểm tra và lưu vào kho');
    await ADM.reloadSite(); await ADM.loadRooms().catch(() => []);
    if (S.ai === null) { try { S.ai = (await ADM.call('/api/admin/assistant/status')).ai; } catch { S.ai = false; } }
    if (!S.mode) S.mode = S.ai ? 'ai' : 'fast';
    if (!S.chat.length) say('bot', `Xin chào! Mình giúp bạn nhập phòng vào kho của <b>${esc(ADM.ST.site.settings.site_name)}</b> từ thư mục trên máy tính.
      <ol class="as-steps"><li>Bấm <b>Chọn thư mục</b> (hoặc kéo thả thư mục vào đây). Thư mục nên có tệp thông tin – Excel, Word, PDF, ghi chú – và ảnh phòng. Mỗi phòng một thư mục con là dễ nhận nhất.</li>
      <li>Mình đọc tệp, lập danh sách phòng và ghép ảnh theo mã phòng / thư mục con.</li><li>Bạn kiểm tra, nhắn mình sửa (VD: <i>“giá phòng P302 là 5tr2”</i>, <i>“tất cả là căn hộ mini, quận Bình Thạnh”</i>), rồi bấm <b>Lưu vào kho</b>.</li></ol>
      ${S.ai ? '' : `<span class="muted">${icon('info')} Chưa có khoá Claude nên đang dùng <b>Đọc nhanh</b> (nhận dạng bảng Excel & tin đăng). Thêm khoá ở ${D.URLS.admin ? `<a href="${D.URLS.admin}#/settings" target="_blank">Trang Admin → Cài đặt website</a>` : '<b>Trang Admin → Cài đặt website</b> (nhờ Admin)'} để đọc tài liệu tự do và sửa bằng lời nhắn.</span>`}`);
    render();
  };

  function render() {
    const view = $('#view'); if (!view || !location.hash.startsWith('#/assistant')) return;
    const has = S.files.length > 0, nInfo = S.files.filter((f) => f.text || f.pdf).length;
    const used = new Set(S.rooms.flatMap((r) => r.images));
    const sel = S.rooms.filter((r) => r.include).length;
    const scroll = $('#asChat')?.scrollTop, tblScroll = $('.as-table-wrap')?.scrollTop, imgScroll = $('.as-imgs')?.scrollTop;
    view.innerHTML = `<div class="as-grid">
      <section class="as-chat-col box">
        <div class="as-chat-head"><span class="as-avatar">${icon('bot')}</span><div><b>Trợ lý nhập phòng</b><small>${S.mode === 'ai' ? 'Claude AI' : 'Đọc nhanh – không dùng AI'}</small></div>
          <div class="seg" style="margin-left:auto">${S.ai ? `<button data-mode="ai" class="${S.mode === 'ai' ? 'on' : ''}">${icon('sparkle')} AI</button>` : ''}<button data-mode="fast" class="${S.mode === 'fast' ? 'on' : ''}">${icon('zap')} Đọc nhanh</button></div></div>
        <div class="as-chat" id="asChat">${S.chat.map((m) => `<div class="as-msg ${m.role}">${m.html}</div>`).join('')}</div>
        <div class="as-drop" id="asDrop">
          <input type="file" id="asDir" webkitdirectory directory multiple hidden>
          <input type="file" id="asFiles" multiple hidden accept=".xlsx,.xlsm,.docx,.csv,.tsv,.txt,.md,.json,.pdf,image/*">
          <button class="btn btn-primary btn-sm" id="asPickDir" ${S.busy ? 'disabled' : ''}>${icon('folder')} ${has ? 'Chọn thư mục khác' : 'Chọn thư mục'}</button>
          <button class="btn btn-ghost btn-sm" id="asPickFiles" ${S.busy ? 'disabled' : ''}>${icon('upload')} Chọn tệp lẻ</button>
          ${has ? `<button class="btn btn-accent btn-sm" id="asRun" ${S.busy || !nInfo ? 'disabled' : ''}>${icon(S.mode === 'ai' ? 'sparkle' : 'zap')} ${S.mode === 'ai' ? 'Đọc bằng AI' : 'Đọc nhanh'}</button>` : '<small class="muted">hoặc kéo thả thư mục vào khung này</small>'}
        </div>
        <form class="as-input" id="asForm"><textarea class="input" name="msg" rows="2" placeholder="${S.mode === 'ai' ? 'Nhắn yêu cầu sửa, VD: phòng P201 giá 4tr5, có ban công; đặt tên dự án là DACOPO Văn Lang…' : 'Bật chế độ AI để sửa bằng lời nhắn'}" ${S.busy ? 'disabled' : ''}></textarea>
          <button class="btn btn-primary btn-icon" ${S.busy ? 'disabled' : ''} aria-label="Gửi">${icon('send')}</button></form>
      </section>
      <section class="as-draft-col">
        ${S.rooms.length ? `<div class="box as-draft">
          <div class="box-head"><h3>${icon('grid')} Danh sách phòng sẽ nhập <span class="muted" style="font-weight:500">(${sel}/${S.rooms.length} được chọn)</span></h3>
            <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" id="asAll">${sel === S.rooms.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}</button><button class="btn btn-ghost btn-sm" id="asAdd">${icon('plus')} Thêm phòng trống</button></div></div>
          <div class="as-table-wrap"><table class="tbl as-tbl"><thead><tr><th>Ảnh</th><th>Mã · Loại</th><th>Tiêu đề · Địa chỉ</th><th>Giá · m²</th><th>Quận · Kiểm tra</th><th></th></tr></thead><tbody>
          ${S.rooms.map((r) => rowHtml(r)).join('')}</tbody></table></div>
          ${(() => { const r = S.rooms.find((x) => x._id === S.open); return r ? `<div class="as-detail" data-r="${r._id}"><div class="box-head" style="margin:0 0 8px"><h3>${icon('edit')} Chi tiết: ${esc(r.code || r.title || 'phòng mới')}</h3><button type="button" class="btn btn-ghost btn-sm" data-open>${icon('x')} Đóng</button></div>${detailHtml(r)}</div>` : ''; })()}
          <form class="as-commit" id="asOpts">
            <label class="field"><span>Trạng thái khi lưu</span><select class="input" name="status"><option value="keep">Theo từng phòng (mặc định Còn trống)</option><option value="hidden">Đang ẩn – kiểm tra rồi mới hiện lên web</option><option value="available">Còn trống – hiện ngay lên web</option></select></label>
            <label class="field"><span>Nếu trùng mã phòng đã có</span><select class="input" name="dup"><option value="skip">Bỏ qua phòng trùng</option><option value="update">Cập nhật thông tin & thêm ảnh vào phòng cũ</option></select></label>
            <button type="button" class="btn btn-primary btn-lg" id="asSave" ${!sel || S.busy ? 'disabled' : ''}>${icon('check')} Lưu ${sel} phòng vào kho</button>
          </form>
          ${S.files.some((f) => f.kind === 'image') ? `<p class="hint2" style="margin:10px 0 0">${S.files.filter((f) => f.kind === 'image' && !used.has(f.path)).length} ảnh trong thư mục chưa gắn với phòng nào – bấm vào phòng để chọn ảnh.</p>` : ''}
        </div>` : `<div class="box as-empty"><div class="ic">${icon('folder')}</div><h3>${has ? (S.busy ? 'Đang đọc thư mục…' : 'Sẵn sàng đọc thư mục') : 'Chưa chọn thư mục'}</h3>
          <p class="muted">${has ? `${nInfo} tệp thông tin · ${S.files.filter((f) => f.kind === 'image').length} ảnh. Bấm <b>${S.mode === 'ai' ? 'Đọc bằng AI' : 'Đọc nhanh'}</b> ở khung trò chuyện.` : 'Gợi ý cách sắp xếp thư mục:'}</p>
          ${has ? '' : `<pre class="as-tree">📁 Toà nhà Văn Lang/
   📄 bang-gia.xlsx        ← mã phòng, giá, diện tích…
   📄 gioi-thieu.docx      ← địa chỉ, tiện ích, quy định
   📁 P201/  🖼 1.jpg 2.jpg …
   📁 P302/  🖼 …</pre>`}</div>`}
      </section></div>`;
    const chat = $('#asChat'); chat.scrollTop = scroll !== undefined && S.chatLen === S.chat.length ? scroll : chat.scrollHeight;
    S.chatLen = S.chat.length;
    if (tblScroll) $('.as-table-wrap').scrollTop = tblScroll;
    if (imgScroll && $('.as-imgs')) $('.as-imgs').scrollTop = imgScroll;
    bind();
  }
  const chk = (r) => { const iss = issues(r), n = iss.length + r.ai_warnings.length; return n ? `<span class="pill warn" title="${esc([...iss, ...r.ai_warnings].join('\n'))}">${n} lưu ý</span>` : '<span class="pill ok">Đủ</span>'; };
  function rowHtml(r) {
    const open = S.open === r._id;
    return `<tr data-r="${r._id}" class="${r.include ? '' : 'off'} ${open ? 'sel' : ''}">
      <td><div class="as-pick"><input type="checkbox" data-inc ${r.include ? 'checked' : ''} aria-label="Chọn phòng">
        <button class="as-thumb" data-open title="Xem & chọn ảnh">${r.images[0] ? `<img src="${esc(imgUrl(r.images[0]))}" alt="" loading="lazy">` : icon('image')}<small>${r.images.length}</small></button></div></td>
      <td class="as-stack"><input class="input as-in" data-k="code" value="${esc(r.code)}" placeholder="Mã: tự tạo" aria-label="Mã phòng" style="text-transform:uppercase">
        <select class="input as-in" data-k="category" aria-label="Loại phòng">${cats().map((c) => `<option ${c.name === r.category ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></td>
      <td class="as-stack as-wide"><input class="input as-in" data-k="title" value="${esc(r.title)}" placeholder="Tiêu đề" aria-label="Tiêu đề">
        <input class="input as-in" data-k="address" value="${esc(r.address)}" placeholder="Số nhà, tên đường" aria-label="Địa chỉ"></td>
      <td class="as-stack"><input class="input as-in" data-k="price" type="number" min="0" step="50000" value="${r.price || ''}" placeholder="Giá/tháng" aria-label="Giá thuê"><small class="muted as-money">${r.price ? priceShort(r.price) : ''}</small>
        <input class="input as-in" data-k="area" type="number" min="0" step="0.5" value="${r.area || ''}" placeholder="m²" aria-label="Diện tích"></td>
      <td class="as-stack"><input class="input as-in" data-k="district" value="${esc(r.district)}" placeholder="Quận" aria-label="Quận / Huyện"><span class="as-chk">${chk(r)}</span></td>
      <td><div class="actions"><button class="btn btn-ghost btn-icon" data-open title="Chi tiết & ảnh">${icon(open ? 'x' : 'edit')}</button><button class="btn btn-ghost btn-icon" data-del title="Bỏ phòng này">${icon('trash')}</button></div></td></tr>`;
  }
  function detailHtml(r) {
    const inp = (k, label, attrs = '') => `<label class="field"><span>${label}</span><input class="input as-in" data-k="${k}" value="${esc(r[k] || '')}" ${attrs}></label>`;
    const imgs = S.files.filter((f) => f.kind === 'image');
    const near = imgs.filter((f) => r.images.includes(f.path) || (f.dir && r.images.some((p) => p.startsWith(f.dir + '/'))) || f.dir === S.files.find((x) => x.path === r.source)?.dir);
    const shown = S.imgAll ? imgs : (near.length ? near : imgs);
    return `<div class="as-detail-in">
      ${r.ai_warnings.length || issues(r).length ? `<div class="as-warn">${icon('alert')} ${esc([...issues(r), ...r.ai_warnings].join(' · '))}</div>` : ''}
      <div class="grid-4">
        ${inp('project', 'Dự án / Toà nhà')}${inp('ward', 'Phường / Xã')}${inp('city', 'Tỉnh / Thành phố')}
        <label class="field"><span>Tình trạng</span><select class="input as-in" data-k="status">${Object.entries(STATUS).map(([k, t]) => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        ${inp('deposit', 'Tiền cọc', 'type="number" min="0" step="50000"')}${inp('bedrooms', 'Phòng ngủ', 'type="number" min="0"')}${inp('bathrooms', 'WC', 'type="number" min="0"')}${inp('max_people', 'Số người tối đa', 'type="number" min="0"')}
        ${inp('electricity_price', 'Tiền điện')}${inp('water_price', 'Tiền nước')}${inp('internet_fee', 'Internet')}${inp('service_fee', 'Phí dịch vụ')}
        ${inp('parking_fee', 'Gửi xe')}${inp('floor', 'Tầng')}${inp('available_from', 'Trống từ ngày', 'type="date"')}${inp('video_url', 'Link video')}
        ${inp('owner_name', 'Chủ nhà (nội bộ)')}${inp('owner_phone', 'SĐT chủ nhà (nội bộ)')}${inp('commission', 'Hoa hồng (nội bộ)')}${inp('note', 'Ghi chú nội bộ')}
      </div>
      ${inp('highlights', 'Điểm nổi bật')}
      <label class="field"><span>Mô tả</span><textarea class="input as-in" data-k="description" rows="4">${esc(r.description)}</textarea></label>
      <div class="field"><span>Tiện ích</span><div class="amen-pick">${amens().map((a) => `<label><input type="checkbox" data-am="${esc(a.name)}" ${r.amenities.includes(a.name) ? 'checked' : ''}>${icon(a.icon)} ${esc(a.name)}</label>`).join('')}</div></div>
      <div class="field"><span>Ảnh của phòng (${r.images.length}/${MAX_IMG}) – bấm để chọn / bỏ, ảnh có số 1 là ảnh bìa
        ${near.length && near.length < imgs.length ? `<button type="button" class="btn btn-ghost btn-sm" data-imgall style="margin-left:8px">${S.imgAll ? 'Chỉ ảnh gần phòng này' : `Xem tất cả ${imgs.length} ảnh`}</button>` : ''}
        ${r.images.length ? '<button type="button" class="btn btn-ghost btn-sm" data-imgnone>Bỏ chọn hết</button>' : ''}</span>
        <div class="as-imgs">${shown.map((f) => { const i = r.images.indexOf(f.path); return `<button type="button" class="as-img ${i >= 0 ? 'on' : ''}" data-img="${esc(f.path)}" title="${esc(f.path)}"><img src="${esc(imgUrl(f.path))}" alt="" loading="lazy">${i >= 0 ? `<b>${i + 1}</b>` : ''}<small>${esc(f.dir ? f.dir.split('/').pop() + '/' : '')}${esc(f.name)}</small></button>`; }).join('') || '<span class="muted">Thư mục không có ảnh.</span>'}</div></div>
      ${r.source ? `<p class="hint2" style="margin:0">Nguồn: ${esc(r.source)}</p>` : ''}
    </div>`;
  }
  function bind() {
    const view = $('#view');
    const pickDir = $('#asDir'), pickFiles = $('#asFiles');
    $('#asPickDir').onclick = () => pickDir.click();
    $('#asPickFiles').onclick = () => pickFiles.click();
    pickDir.onchange = () => { const l = [...pickDir.files].map((file) => ({ file, path: file.webkitRelativePath || file.name })); pickDir.value = ''; if (S.rooms.length && !confirm('Chọn thư mục mới sẽ xoá danh sách phòng đang soạn. Tiếp tục?')) return; loadFiles(l); };
    pickFiles.onchange = () => { const l = [...pickFiles.files].map((file) => ({ file, path: file.name })); pickFiles.value = ''; if (S.rooms.length && !confirm('Chọn tệp mới sẽ xoá danh sách phòng đang soạn. Tiếp tục?')) return; loadFiles(l); };
    const col = $('.as-chat-col');
    col.ondragover = (e) => { e.preventDefault(); col.classList.add('over'); };
    col.ondragleave = (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('over'); };
    col.ondrop = async (e) => { e.preventDefault(); col.classList.remove('over'); if (S.busy) return; if (S.rooms.length && !confirm('Thư mục mới sẽ thay danh sách phòng đang soạn. Tiếp tục?')) return; loadFiles(await fromDrop(e.dataTransfer)); };
    $('#asRun')?.addEventListener('click', runParse);
    $$('[data-mode]').forEach((b) => (b.onclick = () => { S.mode = b.dataset.mode; render(); }));
    const form = $('#asForm');
    form.onsubmit = (e) => { e.preventDefault(); const t = form.msg.value.trim(); if (!t || S.busy) return; form.msg.value = ''; sendInstruction(t); };
    form.msg.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } };
    if (!S.rooms.length) return;
    $('#asAll').onclick = () => { const all = S.rooms.every((r) => r.include); S.rooms.forEach((r) => (r.include = !all)); render(); };
    $('#asAdd').onclick = () => { const r = normalize({}, ''); S.rooms.push(r); S.open = r._id; render(); };
    $('#asSave').onclick = commit;
    const tbl = $('.as-draft');
    const find = (el) => S.rooms.find((r) => r._id === +el.closest('[data-r]')?.dataset.r);
    tbl.oninput = (e) => {
      const k = e.target.dataset.k; if (!k) return;
      const r = find(e.target); if (!r) return;
      r[k] = NUM.has(k) ? Number(e.target.value) || 0 : e.target.value;
      if (k === 'price') { const s = e.target.parentElement.querySelector('.as-money'); if (s) s.textContent = r.price ? priceShort(r.price) : ''; }
      ADM.ST.dirty = true;
    };
    tbl.onchange = (e) => {
      const r = find(e.target); if (!r) return;
      if (e.target.matches('[data-inc]')) { r.include = e.target.checked; render(); }
      else if (e.target.dataset.am) { const n = e.target.dataset.am; r.amenities = e.target.checked ? [...new Set([...r.amenities, n])] : r.amenities.filter((x) => x !== n); }
      else if (['price', 'area', 'district', 'address'].includes(e.target.dataset.k)) {
        const cell = $(`tr[data-r="${r._id}"] .as-chk`, tbl);
        if (cell) cell.innerHTML = chk(r);
      }
    };
    tbl.onclick = (e) => {
      const r = find(e.target); if (!r) return;
      if (e.target.closest('[data-open]')) { S.open = S.open === r._id ? null : r._id; S.imgAll = false; render(); if (S.open) $('.as-detail')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      else if (e.target.closest('[data-del]')) { S.rooms = S.rooms.filter((x) => x !== r); render(); }
      else if (e.target.closest('[data-imgall]')) { S.imgAll = !S.imgAll; render(); }
      else if (e.target.closest('[data-imgnone]')) { r.images = []; render(); }
      else if (e.target.closest('[data-img]')) {
        const p = e.target.closest('[data-img]').dataset.img;
        if (r.images.includes(p)) r.images = r.images.filter((x) => x !== p);
        else if (r.images.length >= MAX_IMG) return toast(`Mỗi phòng tối đa ${MAX_IMG} ảnh`, 'error');
        else r.images.push(p);
        ADM.ST.dirty = true; render();
      }
    };
  }
  ADM._assistant = { unzip, readXlsx, readDocx, matchImages, normalize, offlineParse, loadFiles, S };
})();
