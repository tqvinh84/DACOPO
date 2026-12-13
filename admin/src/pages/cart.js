(function () {
  'use strict';
  const { icon, esc, priceShort, timeAgo, toast, debounce, $, $$, telHref } = D;
  const ADM = window.ADM = window.ADM || {};
  ADM.views = ADM.views || {};
  const A = () => ADM;

  const { fold, fz, money, CAT_ALIAS, AMEN_ALIAS, DISTRICT_NAMES, DISTRICT_ABBR, EMOJI } = Finder;
  const nf = new Intl.NumberFormat('vi-VN');
  const trieu = (n) => (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  const vnd = (n) => (n ? priceShort(n) : '0đ');
  const hueOf = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const cats = () => A().ST.site.categories;
  const amens = () => A().ST.site.amenities;
  const FD = Finder.create({ cats, amens });
  const tierOf = (n) => (n ? (A().ST.projects || []).find((p) => p.name === n)?.tier || 'maintain' : '');
  const { parseQuery, misses, hay, freePark } = FD;

  const CS = ADM.cartState = {
    q: '', removed: new Set(), dist: new Set(), proj: new Set(), cat: new Set(), amen: new Set(),
    pmin: '', pmax: '', people: '', status: 'open', sort: 'checked', stale: false, view: localStorage.getItem('dacopo_cartview') || 'grid', sel: new Set(), filtersOpen: innerWidth > 860,
  };
  ADM.openStale = () => { CS.stale = true; CS.status = 'open'; if (location.hash === '#/' || location.hash === '') ADM.views.cart(); else location.hash = '#/'; };
  ADM.openProject = (p) => { Object.assign(CS, { q: '', stale: false, status: 'all' }); CS.proj = new Set([p]); CS.dist.clear(); CS.cat.clear(); CS.amen.clear(); location.hash = '#/'; };

  const STATUS_PILL = { available: ['ok', 'Còn trống'], soon: ['warn', 'Sắp trống'], rented: ['off', 'Đã thuê'], hidden: ['hid', 'Đang ẩn'] };
  const SORTS = { checked: 'Mới kiểm tra', updated: 'Mới cập nhật', price_asc: 'Giá thấp → cao', price_desc: 'Giá cao → thấp', area_desc: 'Diện tích lớn', code: 'Theo mã phòng' };
  const amenName = (id) => amens().find((a) => a.id === id)?.name || '';
  const catName = (id) => cats().find((c) => c.id === id)?.name || '';

  function filtersFrom(P) {
    const u = (a, s) => [...new Set([...a, ...s])];
    const n = (x) => +x || 0;
    return {
      codes: P.codes, districts: u(P.districts, CS.dist), projects: u(P.projects, CS.proj), cats: u(P.cats, CS.cat), amen: u(P.amen, CS.amen),
      keywords: P.keywords, freePark: P.freePark, bedrooms: P.bedrooms, area: P.area,
      pmin: Math.max(P.pmin, n(CS.pmin) * 1e6), pmax: [P.pmax, n(CS.pmax) * 1e6].filter(Boolean).reduce((a, b) => Math.min(a, b), Infinity),
      people: Math.max(P.people, n(CS.people)),
    };
  }
  const statusOk = (r) => CS.status === 'all' ? true : CS.status === 'open' ? r.status === 'available' || r.status === 'soon' : r.status === CS.status;

  function sortRooms(list) {
    const k = CS.sort, c = (r) => ADM.checkedAt(r);
    const fns = { checked: (a, b) => c(b) - c(a), updated: (a, b) => new Date(b.updated_at) - new Date(a.updated_at), price_asc: (a, b) => a.price - b.price,
      price_desc: (a, b) => b.price - a.price, area_desc: (a, b) => b.area - a.area, code: (a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }) };
    const st = { available: 0, soon: 1, rented: 2, hidden: 3 };
    return list.sort((a, b) => (CS.status === 'all' ? st[a.status] - st[b.status] : 0) || fns[k](a, b));
  }

  ADM.views.cart = async function () {
    const { setTitle } = A();
    setTitle('Giỏ hàng phòng', 'Gõ nhu cầu của khách để lọc tức thì · chọn phòng để tạo bài đăng');
    const rooms = await A().loadRooms();
    const view = $('#view');
    view.innerHTML = `
      <div id="remindBar"></div>
      <section class="qbox">
        <label class="qlabel" for="q"><span class="ic">${icon('search')}</span> Khách cần gì?</label>
        <div class="qrow"><input id="q" type="search" autocomplete="off" placeholder="VD: phòng trọ bình thạnh dưới 4tr máy lạnh 2 người, hoặc mã BT-001" value="${esc(CS.q)}">
          <button class="btn btn-ghost" id="qClear" title="Xoá bộ lọc">${icon('x')}<span class="hide-sm">Xoá lọc</span></button></div>
        <p class="hint">Hiểu được: khu vực (q7, bình thạnh, BT), giá (dưới 5tr, 3-5tr, tầm 4tr), số người, m², loại phòng, tiện ích (máy lạnh, ban công, nuôi mèo…), dự án, mã phòng, free xe.</p>
        <div class="achips" id="achips"></div>
      </section>
      <details class="filters" id="fbox" ${CS.filtersOpen ? 'open' : ''}><summary>${icon('filter')} Bộ lọc chi tiết</summary><div class="fbody" id="fbody"></div></details>
      <div class="sstats" id="sstats"></div>
      <div class="reshead"><h2 id="resTitle"></h2><span class="spacer"></span>
        <label class="mini">Sắp xếp <select id="sortSel">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}" ${k === CS.sort ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <div class="seg" id="viewSeg"><button data-v="grid" class="${CS.view === 'grid' ? 'on' : ''}" title="Dạng thẻ">${icon('grid')}</button><button data-v="table" class="${CS.view === 'table' ? 'on' : ''}" title="Dạng bảng">${icon('menu')}</button></div>
        <button class="btn btn-ghost btn-sm" id="selAll">${icon('check')} Chọn tất cả</button>
        <button class="btn btn-ghost btn-sm" id="exportBtn">${icon('download')} Xuất</button></div>
      <div id="results"></div>
      <div id="near"></div>`;
    A().remindBar?.();
    let bar = $('#selbar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'selbar'; bar.className = 'selbar'; bar.hidden = true; document.body.appendChild(bar); }

    let shown = [];
    const render = () => {
      const P = parseQuery(CS.q, rooms);
      const rm = CS.removed;
      P.districts = P.districts.filter((x) => !rm.has('d:' + x)); P.projects = P.projects.filter((x) => !rm.has('p:' + x));
      P.cats = P.cats.filter((x) => !rm.has('c:' + x)); P.amen = P.amen.filter((x) => !rm.has('a:' + x)); P.keywords = P.keywords.filter((x) => !rm.has('k:' + x));
      P.codes = P.codes.filter((x) => !rm.has('m:' + x));
      ['pmin', 'pmax', 'people', 'area', 'bedrooms', 'freePark'].forEach((k) => { if (rm.has(k)) P[k] = k === 'freePark' ? false : 0; });
      const F = filtersFrom(P);
      const ch = [];
      P.codes.forEach((x) => ch.push(['m:' + x, 'Mã ' + x]));
      P.districts.forEach((x) => ch.push(['d:' + x, x])); P.projects.forEach((x) => ch.push(['p:' + x, 'Dự án ' + x]));
      P.cats.forEach((x) => ch.push(['c:' + x, catName(x)]));
      if (P.pmin && P.pmax) { ch.push(['pmin', 'Từ ' + priceShort(P.pmin)]); ch.push(['pmax', 'Đến ' + priceShort(P.pmax)]); } else if (P.pmax) ch.push(['pmax', 'Dưới ' + priceShort(P.pmax)]); else if (P.pmin) ch.push(['pmin', 'Từ ' + priceShort(P.pmin)]);
      if (P.people) ch.push(['people', P.people + ' người']); if (P.area) ch.push(['area', 'Từ ' + P.area + 'm²']); if (P.bedrooms) ch.push(['bedrooms', P.bedrooms + ' phòng ngủ']);
      if (P.freePark) ch.push(['freePark', 'Free gửi xe']);
      P.amen.forEach((x) => ch.push(['a:' + x, amenName(x)])); P.keywords.forEach((x) => ch.push(['k:' + x, '“' + x + '”']));
      $('#achips').innerHTML = ch.length ? '<span class="muted">Đang lọc:</span>' + ch.map(([k, l]) => `<span class="achip">${esc(l)}<button data-rm="${esc(k)}" aria-label="Bỏ">×</button></span>`).join('') : '';

      const pool = rooms.filter((r) => statusOk(r) && (!CS.stale || ADM.isStale(r)));
      const exact = [], near = [];
      for (const r of pool) { const m = misses(r, F); if (m === null) continue; if (!m.length) exact.push(r); else if (m.length === 1) near.push([r, m[0]]); }
      shown = sortRooms(exact);
      drawFilters(F, pool);
      drawStats();
      $('#resTitle').innerHTML = `${shown.length} phòng phù hợp${CS.stale ? ` <span class="pill warn">Cần gọi chủ kiểm tra</span>` : ''}`;
      const box = $('#results');
      box.innerHTML = shown.length ? (CS.view === 'table' ? table(shown) : `<div class="rgrid">${shown.map((r) => card(r)).join('')}</div>`)
        : `<div class="empty" style="box-shadow:none;border:1px dashed var(--line)"><div class="ic tone-0">${icon('search')}</div><h3>Không có phòng khớp hoàn toàn</h3><p>Thử bỏ bớt tiêu chí (bấm × trên chip) hoặc xem các phòng gần khớp bên dưới.</p>${rooms.length ? '' : `<a class="btn btn-primary" href="#/listings/new">${icon('plus')} Thêm phòng đầu tiên</a>`}</div>`;
      const nb = $('#near');
      const nearSorted = near.sort((a, b) => Math.abs(a[0].price - (F.pmax === Infinity ? a[0].price : F.pmax)) - Math.abs(b[0].price - (F.pmax === Infinity ? b[0].price : F.pmax))).slice(0, 12);
      nb.innerHTML = nearSorted.length && (shown.length < 8) ? `<div class="reshead" style="margin:8px 0 10px"><h2>Gần khớp</h2><span class="muted">Lệch 1 tiêu chí – có thể gợi ý thêm cho khách</span></div>
        <div class="rgrid">${nearSorted.map(([r, why]) => card(r, why)).join('')}</div>` : '';
      drawSel();
    };
    ADM.rerenderCart = render;

    function drawFilters(F, pool) {
      const cnt = (fn) => { const m = new Map(); pool.forEach((r) => { const k = fn(r); if (k !== '' && k != null) m.set(k, (m.get(k) || 0) + 1); }); return m; };
      const dC = cnt((r) => r.district), pC = cnt((r) => r.project), cC = cnt((r) => r.category_id);
      const aC = new Map(); pool.forEach((r) => r.amenities.forEach((a) => aC.set(a, (aC.get(a) || 0) + 1)));
      const chips = (set, entries, key, label) => entries.map(([v, n]) => `<button class="chip ${set.has(v) ? 'on' : ''}" aria-pressed="${set.has(v)}" data-f="${key}" data-v="${esc(v)}">${esc(label(v))} <span class="n">${n}</span></button>`).join('');
      const sortE = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]);
      $('#fbody').innerHTML = `
        <div class="frow"><span class="flabel">Tình trạng</span><div class="inline"><div class="seg" id="stSeg">${[['open', 'Còn / sắp trống'], ['all', 'Tất cả'], ['rented', 'Đã thuê'], ['hidden', 'Đang ẩn']].map(([k, l]) => `<button data-st="${k}" class="${CS.status === k ? 'on' : ''}">${l}</button>`).join('')}</div>
          <label class="mini">Giá từ <input id="fpmin" inputmode="decimal" placeholder="tr" value="${esc(CS.pmin)}"> đến <input id="fpmax" inputmode="decimal" placeholder="tr" value="${esc(CS.pmax)}"> triệu</label>
          <label class="mini">Số người <input id="fpeople" inputmode="numeric" value="${esc(CS.people)}" style="width:52px"></label></div></div>
        <div class="frow"><span class="flabel">Khu vực</span><div class="inline" style="gap:6px">${chips(CS.dist, sortE(dC), 'dist', (v) => v) || '<span class="muted">—</span>'}</div></div>
        ${pC.size ? `<div class="frow"><span class="flabel">Dự án</span><div class="inline" style="gap:6px">${chips(CS.proj, sortE(pC), 'proj', (v) => v)}</div></div>` : ''}
        <div class="frow"><span class="flabel">Loại phòng</span><div class="inline" style="gap:6px">${chips(CS.cat, sortE(cC).map(([k, n]) => [k, n]), 'cat', catName)}</div></div>
        <div class="frow"><span class="flabel">Tiện ích</span><div class="inline" style="gap:6px">${chips(CS.amen, amens().filter((a) => aC.has(a.id)).map((a) => [a.id, aC.get(a.id)]), 'amen', amenName)}</div></div>`;
    }
    function drawStats() {
      const c = { available: 0, soon: 0, rented: 0, hidden: 0 }; let stale = 0;
      rooms.forEach((r) => { c[r.status]++; if (ADM.isStale(r)) stale++; });
      $('#sstats').innerHTML = `<span class="sstat"><b>${rooms.length}</b> phòng trong giỏ</span>
        <span class="sstat ok"><i style="background:var(--mint)"></i><b>${c.available}</b> còn trống</span>
        <span class="sstat warn"><i style="background:var(--sun)"></i><b>${c.soon}</b> sắp trống</span>
        <span class="sstat off"><i style="background:var(--primary)"></i><b>${c.rented}</b> đã thuê</span>
        <span class="sstat"><b>${c.hidden}</b> đang ẩn</span>
        <button class="sstat bad ${CS.stale ? 'on' : ''}" id="staleBtn" title="Phòng còn/sắp trống chưa xác nhận lại với chủ nhà quá ${ADM.ST.staleDays} ngày"><b>${stale}</b> cần gọi chủ kiểm tra ${CS.stale ? '×' : '›'}</button>`;
    }

    function card(r, why) {
      const [pc, pl] = STATUS_PILL[r.status];
      const stale = ADM.isStale(r);
      const am = r.amenities.map(amenName).filter(Boolean);
      const costs = [r.electricity_price && 'Điện ' + r.electricity_price, r.water_price && 'Nước ' + r.water_price, r.parking_fee && 'Xe ' + r.parking_fee].filter(Boolean).join(' · ');
      return `<article class="rcard ${CS.sel.has(r.id) ? 'sel' : ''} ${r.is_sample ? 'sample' : ''} st-${r.status}" data-id="${r.id}">
        <div class="rthumb" style="--hue:${hueOf(r.project || r.district)}" data-open>${r.cover ? `<img src="${esc(r.cover.thumb)}" alt="" loading="lazy">` : esc(r.code)}
          ${r.image_count ? `<span class="count">${icon('image')} ${r.image_count}</span>` : ''}${r.video_count ? `<span class="vcount">${icon('play')} Video</span>` : ''}${r.is_sample ? '<span class="samp">MẪU</span>' : ''}
          <label class="pick" data-stop><input type="checkbox" data-pick ${CS.sel.has(r.id) ? 'checked' : ''}> Chọn</label>
          <button class="rstar ${r.featured ? 'on' : ''}" data-star title="Nổi bật trên trang chủ">${icon('star')}</button></div>
        <div class="rbody">
          <div class="row1"><span class="pill ${pc}">${pl}${r.status === 'soon' && r.available_from ? ' ' + new Date(r.available_from).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : ''}</span></div>
          ${D.roomHead(r, 'data-open')}
          ${r.project ? `<span class="projrow"><span class="proj">${icon('building')} ${esc(r.project)}</span>${Finder.tierBadge(tierOf(r.project), { short: true })}</span>` : ''}
          <div class="nums"><span class="rprice">${priceShort(r.price)}</span><span>· ${r.area}m²</span>${r.max_people ? `<span>· ${r.max_people} người</span>` : ''}${r.bedrooms > 1 ? `<span>· ${r.bedrooms}PN</span>` : ''}</div>
          ${am.length ? `<div class="tags">${am.slice(0, 5).map((a) => `<span class="tag">${esc(a)}</span>`).join('')}${am.length > 5 ? `<span class="tag">+${am.length - 5}</span>` : ''}</div>` : ''}
          ${costs ? `<div class="costs">${esc(costs)}</div>` : ''}
          ${why ? `<div class="note" style="padding:5px 9px;font-size:.78rem">${icon('info')} Lệch: ${esc(why)}</div>` : ''}
          <div class="meta"><span class="${stale ? 'bad' : ''}">${icon('clock')} Kiểm tra ${ADM.daysAgo(r.checked_at) ? ADM.daysAgo(r.checked_at) + ' ngày trước' : 'hôm nay'}</span>
            ${r.owner_name || r.owner_phone ? `<span>${icon('user')} ${esc(r.owner_name)} ${r.owner_phone ? `<a href="${telHref(r.owner_phone)}" style="color:var(--primary)">${esc(r.owner_phone)}</a>` : ''}</span>` : ''}
            ${r.commission ? `<span>${icon('money')} HH ${esc(r.commission)}</span>` : ''}</div>
        </div>
        <div class="ract">
          <select class="sel-st ${r.status}" data-status aria-label="Tình trạng">${Object.entries(STATUS_PILL).map(([k, [, l]]) => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${l}</option>`).join('')}</select>
          ${r.status === 'available' || r.status === 'soon' ? `<button class="btn btn-sm ${stale ? 'btn-accent' : 'btn-ghost'}" data-confirm title="Đã gọi chủ, phòng vẫn còn">${icon('check')} Vẫn còn</button>` : ''}
          <span class="spacer"></span>
          <button class="btn btn-ghost btn-icon" data-compose title="Tạo bài đăng / tin gửi khách">${icon('share')}</button>
          <a class="btn btn-ghost btn-icon" href="#/listings/${r.id}" title="Sửa">${icon('edit')}</a>
        </div></article>`;
    }
    function table(list) {
      return `<div class="table-wrap"><table class="tbl"><thead><tr><th><input type="checkbox" id="tblAll" ${list.every((r) => CS.sel.has(r.id)) ? 'checked' : ''}></th><th></th><th>Mã</th><th>Địa chỉ</th><th class="hide-md">Dự án</th><th>Giá</th><th class="hide-md">DT</th><th>Tình trạng</th><th class="hide-md">Kiểm tra</th><th></th></tr></thead><tbody>
        ${list.map((r) => `<tr data-id="${r.id}" class="${CS.sel.has(r.id) ? 'sel' : ''}"><td><input type="checkbox" data-pick ${CS.sel.has(r.id) ? 'checked' : ''}></td>
          <td>${r.cover ? `<img class="thumb" src="${esc(r.cover.thumb)}" alt="" loading="lazy">` : `<span class="thumb" style="background:hsl(${hueOf(r.project || r.district)} 70% 62%)"></span>`}</td>
          <td><span class="code">${esc(r.code)}</span></td>
          <td><div class="ttl" data-open>${esc(r.address || [r.ward, r.district].filter(Boolean).join(', ') || '—')}</div><div class="sub">${esc([r.address ? [r.ward, r.district].filter(Boolean).join(', ') : '', r.title].filter(Boolean).join(' · '))}</div></td>
          <td class="hide-md">${esc(r.project || '—')}</td><td><b style="color:var(--accent)">${priceShort(r.price)}</b></td><td class="hide-md">${r.area}m²</td>
          <td><select class="sel-st ${r.status}" data-status>${Object.entries(STATUS_PILL).map(([k, [, l]]) => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
          <td class="hide-md ${ADM.isStale(r) ? '' : ''}"><span style="${ADM.isStale(r) ? 'color:var(--bad);font-weight:700' : ''}">${ADM.daysAgo(r.checked_at)} ngày</span></td>
          <td><div class="actions">${r.status === 'available' || r.status === 'soon' ? `<button class="btn btn-ghost btn-icon" data-confirm title="Vẫn còn">${icon('check')}</button>` : ''}
            <button class="btn btn-ghost btn-icon" data-compose title="Tạo bài">${icon('share')}</button><a class="btn btn-ghost btn-icon" href="#/listings/${r.id}" title="Sửa">${icon('edit')}</a>
            <button class="btn btn-ghost btn-icon" data-dup title="Nhân bản">${icon('copy')}</button><button class="btn btn-danger btn-icon" data-del title="Xoá">${icon('trash')}</button></div></td></tr>`).join('')}
        </tbody></table></div>`;
    }

    function drawSel() {
      const n = CS.sel.size;
      bar.hidden = !n;
      if (!n) return;
      bar.innerHTML = `<span>Đã chọn <b>${n}</b> phòng</span>
        <button class="btn btn-accent btn-sm" data-act="post">${icon('share')} Tạo bài đăng nhóm</button>
        <button class="btn btn-sm" data-act="msg">${icon('chat')} Tin gửi khách</button>
        <button class="btn btn-ghost btn-sm" data-act="copy">${icon('copy')} Sao chép bảng</button>
        <button class="btn btn-ghost btn-sm" data-act="clear">${icon('x')} Bỏ chọn</button>`;
    }
    bar.onclick = (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const sel = rooms.filter((r) => CS.sel.has(r.id));
      if (b.dataset.act === 'post') openCompose(sel, 'group');
      if (b.dataset.act === 'msg') openCompose(sel, 'customer');
      if (b.dataset.act === 'copy') copyText(toTable(sel, '\t')).then(() => toast(`Đã sao chép ${sel.length} phòng – dán vào Excel/Google Sheets`, 'success'));
      if (b.dataset.act === 'clear') { CS.sel.clear(); render(); }
    };

    const rerender = debounce(render, 120);
    $('#q').addEventListener('input', (e) => { CS.q = e.target.value; CS.removed.clear(); rerender(); });
    $('#qClear').onclick = () => { Object.assign(CS, { q: '', pmin: '', pmax: '', people: '', stale: false, status: 'open' }); ['removed', 'dist', 'proj', 'cat', 'amen'].forEach((k) => CS[k].clear()); $('#q').value = ''; render(); $('#q').focus(); };
    $('#fbox').addEventListener('toggle', (e) => { CS.filtersOpen = e.target.open; });
    $('#sortSel').onchange = (e) => { CS.sort = e.target.value; render(); };
    $('#viewSeg').onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; CS.view = b.dataset.v; localStorage.setItem('dacopo_cartview', CS.view); $$('#viewSeg button').forEach((x) => x.classList.toggle('on', x === b)); render(); };
    $('#selAll').onclick = () => { const all = shown.every((r) => CS.sel.has(r.id)); shown.forEach((r) => all ? CS.sel.delete(r.id) : CS.sel.add(r.id)); render(); };
    $('#exportBtn').onclick = () => exportMenu(shown);
    view.oninput = debounce((e) => {
      const id = e.target.id; if (!['fpmin', 'fpmax', 'fpeople'].includes(id)) return;
      CS[{ fpmin: 'pmin', fpmax: 'pmax', fpeople: 'people' }[id]] = e.target.value.replace(',', '.'); render();
      const el = $('#' + id); if (el) { el.focus(); el.selectionStart = el.selectionEnd = el.value.length; }
    }, 350);
    view.onclick = async (e) => {
      const t = e.target;
      const rmb = t.closest('[data-rm]'); if (rmb) { CS.removed.add(rmb.dataset.rm); return render(); }
      const fb = t.closest('[data-f]'); if (fb) { const set = CS[fb.dataset.f]; const v = fb.dataset.f === 'cat' || fb.dataset.f === 'amen' ? +fb.dataset.v : fb.dataset.v; set.has(v) ? set.delete(v) : set.add(v); return render(); }
      const sb = t.closest('[data-st]'); if (sb) { CS.status = sb.dataset.st; return render(); }
      if (t.closest('#staleBtn')) { CS.stale = !CS.stale; if (CS.stale) CS.status = 'open'; return render(); }
      if (t.closest('#tblAll')) { const on = t.checked; shown.forEach((r) => on ? CS.sel.add(r.id) : CS.sel.delete(r.id)); return render(); }
      const item = t.closest('[data-id]'); if (!item) return;
      const id = +item.dataset.id; const r = rooms.find((x) => x.id === id);
      if (t.closest('[data-pick]')) { CS.sel.has(id) ? CS.sel.delete(id) : CS.sel.add(id); item.classList.toggle('sel', CS.sel.has(id)); return drawSel(); }
      if (t.closest('[data-stop]')) return;
      if (t.closest('[data-open]')) { location.hash = '#/listings/' + id; return; }
      if (t.closest('[data-compose]')) return openCompose([r], 'group');
      if (t.closest('[data-star]')) return patch(r, { featured: !r.featured }, () => { r.featured = !r.featured; }, r.featured ? 'Đã bỏ nổi bật' : 'Đã đánh dấu nổi bật');
      if (t.closest('[data-confirm]')) return patch(r, { confirm: true }, () => { r.checked_at = new Date().toISOString(); }, `Đã xác nhận ${r.code} vẫn còn`);
      if (t.closest('[data-dup]')) { try { const x = await A().call(`/api/admin/listings/${id}/duplicate`, { method: 'POST' }); A().invalidate(); toast('Đã nhân bản (đang ẩn)', 'success'); location.hash = '#/listings/' + x.id; } catch (err) { toast(err.message, 'error'); } return; }
      if (t.closest('[data-del]')) {
        if (!(await A().confirmBox('Xoá phòng?', `Phòng ${r.code} – ${r.address || r.title} và toàn bộ ảnh sẽ bị xoá vĩnh viễn.`, 'Xoá vĩnh viễn'))) return;
        try { await A().call('/api/admin/listings/' + id, { method: 'DELETE' }); rooms.splice(rooms.indexOf(r), 1); CS.sel.delete(id); toast('Đã xoá', 'success'); render(); A().refreshBadges(); } catch (err) { toast(err.message, 'error'); }
      }
    };
    view.onchange = (e) => {
      if (!e.target.matches('[data-status]')) return;
      const r = rooms.find((x) => x.id === +e.target.closest('[data-id]').dataset.id); const st = e.target.value;
      if (st === 'soon') return soonDialog(r);
      patch(r, { status: st }, () => { r.status = st; r.checked_at = new Date().toISOString(); }, `${r.code}: ${STATUS_PILL[st][1]}`, true);
    };
    async function patch(r, body, apply, msg, redraw) {
      try { await A().call('/api/admin/listings/' + r.id, { method: 'PATCH', body }); apply(); sessionStorage.removeItem('dacopo_site'); toast(msg, 'success'); render(); if (redraw) A().refreshBadges(); } catch (err) { toast(err.message, 'error'); render(); }
    }
    function soonDialog(r) {
      const d = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
      const m = A().modal(`<h3>${esc(r.code)} sắp trống từ ngày nào?</h3><form id="sf"><label class="field"><span>Ngày trống</span><input class="input" type="date" name="d" required value="${esc(r.available_from || d)}"></label>
        <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary">${icon('check')} Lưu</button></div></form>`);
      m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) render(); });
      $('#sf', m).onsubmit = (e) => { e.preventDefault(); const v = e.target.d.value; m.close(); patch(r, { status: 'soon', available_from: v }, () => { r.status = 'soon'; r.available_from = v; r.checked_at = new Date().toISOString(); }, `${r.code}: sắp trống từ ${new Date(v).toLocaleDateString('vi-VN')}`, true); };
    }
    render();
    if (CS.q) { const q = $('#q'); q.focus(); q.selectionStart = q.selectionEnd = q.value.length; }
  };

  ADM.views.projects = async function () {
    A().setTitle('Dự án / toà nhà', 'Thêm toà nhà & phòng · xếp cấp (độc quyền › hoa hồng cao › nổi bật › duy trì) · lấp đầy, doanh thu');
    const rooms = await A().loadRooms();
    const TI = new Map((A().ST.projects || []).map((t) => [t.name, t]));
    const { TIER_META, tierBadge, daysText, fmtDate } = Finder;
    const groups = new Map();
    for (const r of rooms) { const k = r.project || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
    for (const t of TI.keys()) if (t && !groups.has(t)) groups.set(t, []);
    const P = [...groups.entries()].map(([name, list]) => {
      const c = { available: 0, soon: 0, rented: 0, hidden: 0 }; list.forEach((r) => c[r.status]++);
      const active = list.filter((r) => r.status !== 'hidden');
      const prices = active.map((r) => r.price).filter(Boolean);
      const dist = Object.entries(list.reduce((m, r) => { m[r.district] = (m[r.district] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).map(([d]) => d).filter(Boolean);
      return { name, list, c, base: c.available + c.soon + c.rented, revenue: list.filter((r) => r.status === 'rented').reduce((s, r) => s + r.price, 0),
        vacant: list.filter((r) => r.status === 'available').reduce((s, r) => s + r.price, 0), min: Math.min(...prices), max: Math.max(...prices),
        stale: list.filter(ADM.isStale).length, dist: dist.length ? dist : [TI.get(name)?.info?.district].filter(Boolean), addr: TI.get(name)?.info?.address || list.find((r) => r.address)?.address || '', cover: list.find((r) => r.cover)?.cover,
        t: TI.get(name) || { tier: 'maintain', set_tier: 'maintain', rank: name ? 4 : 9 } };
    });
    const tierCount = (k) => P.filter((p) => p.name && p.t.tier === k).length;
    const alerts = P.filter((p) => p.t.set_tier === 'exclusive' && (p.t.expired || p.t.ending));
    const tot = P.reduce((a, p) => ({ rooms: a.rooms + p.list.length, base: a.base + p.base, rented: a.rented + p.c.rented, revenue: a.revenue + p.revenue, vacant: a.vacant + p.vacant }), { rooms: 0, base: 0, rented: 0, revenue: 0, vacant: 0 });
    const st = { q: '', sort: 'tier', tier: 'all' };
    const view = $('#view');
    view.innerHTML = `
      <div class="stat-grid">
        <div class="stat"><span class="ic tone-0">${icon('building')}</span><div><small>Dự án / toà nhà</small><b>${P.filter((p) => p.name).length}</b><br><em>${groups.has('') ? groups.get('').length + ' phòng chưa gán dự án' : 'Tất cả phòng đã gán'}</em></div></div>
        <div class="stat"><span class="ic tone-2">${icon('key')}</span><div><small>Tỉ lệ lấp đầy chung</small><b>${tot.base ? Math.round((tot.rented / tot.base) * 100) : 0}%</b><br><em>${tot.rented}/${tot.base} phòng đã thuê</em></div></div>
        <div class="stat"><span class="ic tone-1">${icon('money')}</span><div><small>Doanh thu/tháng</small><b>${vnd(tot.revenue)}</b><br><em>Từ phòng đã thuê</em></div></div>
        <div class="stat"><span class="ic tone-4">${icon('alert')}</span><div><small>Đang bỏ trống</small><b>${vnd(tot.vacant)}</b><br><em>Doanh thu chờ lấp đầy/tháng</em></div></div>
      </div>
      ${alerts.map((p) => `<div class="banner ${p.t.expired ? 'bad' : ''}"><p>${icon('crown')} Dự án <b>${esc(p.name)}</b> ${p.t.expired ? `đã <b>hết độc quyền ${p.t.expired_days} ngày</b> (từ ${fmtDate(p.t.exclusive_until)}) – sale đang thấy như dự án duy trì.` : `${p.t.days_left ? `chỉ còn <b>${p.t.days_left} ngày</b> độc quyền` : '<b>hôm nay là ngày cuối</b> độc quyền'} (đến ${fmtDate(p.t.exclusive_until)}) · còn ${p.c.available} phòng trống, ${p.c.soon} sắp trống.`}</p><button class="btn btn-sm btn-accent" data-tier-of="${esc(p.name)}">${icon('crown')} ${p.t.expired ? 'Xếp lại cấp' : 'Gia hạn / đổi cấp'}</button></div>`).join('')}
      <div class="tier-seg" id="tierSeg">${[['all', 'Tất cả', P.filter((p) => p.name).length], ...Object.entries(TIER_META).map(([k, m]) => [k, m.label, tierCount(k)])].map(([k, l, n]) => `<button data-tf="${k}" class="t-${k} ${st.tier === k ? 'on' : ''}">${k !== 'all' ? icon(TIER_META[k].icon) : ''}${l} <span class="n">${n}</span></button>`).join('')}</div>
      <div class="reshead"><input class="input" id="pq" type="search" placeholder="Tìm dự án…" style="max-width:280px"><span class="spacer"></span>
        <label class="mini">Sắp xếp <select id="ps"><option value="tier">Theo phân cấp</option><option value="rooms">Nhiều phòng nhất</option><option value="vacant">Trống nhiều nhất</option><option value="stale">Cần kiểm tra</option><option value="occ">Lấp đầy thấp</option><option value="name">Tên A→Z</option></select></label>
        <a class="btn btn-ghost btn-sm" href="#/listings/new">${icon('plus')} Phòng lẻ</a><button class="btn btn-primary btn-sm" id="pNew">${icon('building')} Thêm dự án / toà nhà</button></div>
      <div class="pgrid" id="pgrid"></div>
      <div class="banner info"><p>${icon('info')} Bấm <b>Thêm dự án / toà nhà</b> để nhập thông tin chung (địa chỉ, chủ nhà, chi phí, tiện ích, ảnh chung) một lần, rồi <b>Thêm phòng</b> – mỗi phòng tự kế thừa, chỉ cần gõ mã, tầng, giá, diện tích. Phòng nhập ô “Dự án / Toà nhà” trùng tên cũng tự vào dự án.</p></div>`;
    const draw = () => {
      const q = fz(st.q);
      const occ = (p) => p.base ? p.c.rented / p.base : 0;
      const sorters = { tier: (a, b) => a.t.rank - b.t.rank || (a.t.days_left ?? 1e9) - (b.t.days_left ?? 1e9) || (b.c.available + b.c.soon) - (a.c.available + a.c.soon), rooms: (a, b) => b.list.length - a.list.length, vacant: (a, b) => (b.c.available + b.c.soon) - (a.c.available + a.c.soon), stale: (a, b) => b.stale - a.stale, occ: (a, b) => occ(a) - occ(b), name: (a, b) => a.name.localeCompare(b.name, 'vi') };
      const list = P.filter((p) => (st.tier === 'all' || (p.name && p.t.tier === st.tier)) && (!q || fz(p.name + ' ' + p.dist.join(' ')).includes(q))).sort((a, b) => (!a.name) - (!b.name) || sorters[st.sort](a, b));
      $('#pgrid').innerHTML = list.map((p) => {
        const w = (n) => p.base ? (n / p.base) * 100 : 0;
        const t = p.t;
        const xbar = t.tier === 'exclusive' ? (() => {
          const span = t.exclusive_from ? Math.max(1, (Date.parse(t.exclusive_until) - Date.parse(t.exclusive_from)) / 864e5) : 0;
          const pct = span ? Math.min(100, Math.max(4, ((t.days_left + 1) / (span + 1)) * 100)) : 100;
          return `<div class="xcount ${t.days_left <= 7 ? 'ending' : ''}"><div class="xc-top"><b>${icon('clock')} ${daysText(t.days_left)} độc quyền</b><span>đến ${fmtDate(t.exclusive_until)}</span></div>
            <div class="xc-bar"><i style="width:${pct}%"></i></div><div class="xc-rooms"><span><b>${p.c.available}</b> phòng trống</span><span><b>${p.c.soon}</b> sắp trống</span><span><b>${p.list.length}</b> tổng</span></div></div>`;
        })() : '';
        return `<article class="pcard ${p.name ? 'tier-' + t.tier : ''}" data-p="${esc(p.name)}">
          ${p.name && t.tier !== 'maintain' ? `<div class="tier-ribbon">${tierBadge(t.tier)}<span class="spacer"></span>${t.note ? `<span class="tnote" title="${esc(t.note)}">${icon('info')}</span>` : ''}</div>` : ''}
          <div class="phead"><span class="pic" style="--hue:${hueOf(p.name || 'x')}">${icon(p.name ? 'building' : 'layers')}</span>
            <div style="min-width:0;flex:1"><h3>${esc(p.name || 'Chưa gán dự án')}</h3><div class="muted">${p.list.length} phòng · ${esc(p.dist.slice(0, 2).join(', ') || '—')}${p.addr && p.name ? ' · ' + esc(p.addr) : ''}</div>
              ${t.expired ? `<span class="pill bad" style="margin-top:6px">${icon('alert')} Hết độc quyền ${t.expired_days} ngày</span>` : ''}</div>
            ${p.stale ? `<span class="pill warn" title="Cần gọi chủ kiểm tra">${icon('phone')} ${p.stale}</span>` : ''}</div>
          <div class="pbody">${xbar}
            <div><div class="row1" style="font-size:.8rem;margin-bottom:5px"><span class="muted">Lấp đầy</span><b>${p.base ? Math.round(occ(p) * 100) : 0}%</b></div>
              <div class="occ" title="Đã thuê ${p.c.rented} · Sắp trống ${p.c.soon} · Còn trống ${p.c.available}"><i class="o-rented" style="width:${w(p.c.rented)}%"></i><i class="o-soon" style="width:${w(p.c.soon)}%"></i><i class="o-av" style="width:${w(p.c.available)}%"></i></div></div>
            <div class="pnums"><div><b style="color:var(--ok)">${p.c.available}</b><small>Còn trống</small></div><div><b style="color:var(--warn)">${p.c.soon}</b><small>Sắp trống</small></div><div><b style="color:var(--primary)">${p.c.rented}</b><small>Đã thuê</small></div><div><b>${p.c.hidden}</b><small>Đang ẩn</small></div></div>
            <div class="nums" style="justify-content:space-between"><span>Giá ${isFinite(p.min) ? (p.min === p.max ? priceShort(p.min) : priceShort(p.min) + ' – ' + priceShort(p.max)) : '—'}</span><span>Doanh thu <b style="color:var(--accent)">${vnd(p.revenue)}</b>/th</span></div>
          </div>
          <div class="pfoot">${p.name ? `<button class="btn btn-primary btn-sm" data-add title="Thêm phòng vào dự án">${icon('plus')} Thêm phòng</button>` : ''}
            ${p.list.length ? `<button class="btn ${p.name ? 'btn-soft' : 'btn-primary'} btn-sm" data-go>${icon('grid')} Xem phòng</button>` : ''}
            ${p.c.available + p.c.soon ? `<button class="btn btn-ghost btn-sm" data-post title="Tạo bài đăng cho ${p.c.available + p.c.soon} phòng còn/sắp trống">${icon("share")} Đăng bài</button>` : ''}
            ${p.name ? `<span class="pfoot-ic"><button class="btn btn-ghost btn-icon tier-btn" data-tier title="Xếp cấp dự án">${icon('crown')}</button><button class="btn btn-ghost btn-icon" data-edit title="Sửa thông tin dự án (địa chỉ, chủ nhà, chi phí, ảnh chung…)">${icon('edit')}</button><button class="btn btn-ghost btn-icon" data-rename title="Đổi tên / gộp dự án">${icon('layers')}</button></span>` : ''}</div>
        </article>`;
      }).join('') || `<div class="empty" style="grid-column:1/-1"><div class="ic tone-0">${icon('building')}</div><h3>Chưa có dự án</h3><p>Bấm <b>Thêm dự án / toà nhà</b> ở trên để bắt đầu.</p></div>`;
    };
    $('#pNew').onclick = () => ADM.projectModal('', { onDone: () => ADM.views.projects() });
    $('#pq').oninput = debounce((e) => { st.q = e.target.value; draw(); }, 150);
    $('#ps').onchange = (e) => { st.sort = e.target.value; draw(); };
    view.onclick = async (e) => {
      const tf = e.target.closest('[data-tf]');
      if (tf) { st.tier = tf.dataset.tf; $$('#tierSeg button').forEach((b) => b.classList.toggle('on', b === tf)); return draw(); }
      const to = e.target.closest('[data-tier-of]');
      if (to) return tierModal(P.find((x) => x.name === to.dataset.tierOf));
      const card = e.target.closest('[data-p]'); if (!card) return;
      const p = P.find((x) => x.name === card.dataset.p);
      if (e.target.closest('[data-tier]')) return tierModal(p);
      if (e.target.closest('[data-go]')) return ADM.openProject(p.name);
      if (e.target.closest('[data-post]')) return openCompose(p.list.filter((r) => r.status === 'available' || r.status === 'soon'), 'group');
      if (e.target.closest('[data-add]')) return ADM.addRoomsModal(p.name, { onDone: () => ADM.views.projects() });
      if (e.target.closest('[data-edit]')) return ADM.projectModal(p.name, { onDone: () => ADM.views.projects() });
      if (e.target.closest('[data-rename]')) {
        const m = A().modal(`<h3>Đổi tên dự án</h3><form id="rf"><label class="field"><span>Tên mới</span><input class="input" name="to" required maxlength="120" value="${esc(p.name)}" list="dlP"></label>
          <datalist id="dlP">${P.filter((x) => x.name && x !== p).map((x) => `<option value="${esc(x.name)}">`).join('')}</datalist>
          <p class="muted">Áp dụng cho ${p.list.length} phòng. Nhập trùng tên một dự án khác để <b>gộp</b> hai dự án.</p>
          <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary">${icon('check')} Lưu</button></div></form>`);
        $('[name=to]', m).select();
        $('#rf', m).onsubmit = async (ev) => {
          ev.preventDefault();
          try { const r = await A().call('/api/admin/projects/rename', { method: 'POST', body: { from: p.name, to: ev.target.to.value.trim() } }); m.close(); A().invalidate(); toast(`Đã cập nhật ${r.changed} phòng`, 'success'); ADM.views.projects(); } catch (err) { toast(err.message, 'error'); }
        };
      }
    };
    function tierModal(p) {
      const t = p.t, cur = t.set_tier || 'maintain';
      const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
      const m = A().modal(`<h3>${icon('crown')} Xếp cấp dự án “${esc(p.name)}”</h3>
        <form id="tierF" class="tier-form">
          <div class="tier-pick">${Object.entries(TIER_META).map(([k, mm], i) => `<label class="tier-opt t-${k}"><input type="radio" name="tier" value="${k}" ${k === cur ? 'checked' : ''}>
            <span class="ic">${icon(mm.icon)}</span><span><b>${i + 1}. ${mm.label}</b><small>${['Ưu tiên nhất · nổi bật mạnh nhất · đếm ngược ngày độc quyền', 'Nổi bật mức 2', 'Nổi bật mức 3', 'Bình thường, không làm nổi bật'][i]}</small></span></label>`).join('')}</div>
          <div class="xfields" id="xf">
            <label class="field"><span>Bắt đầu độc quyền</span><input class="input" type="date" name="exclusive_from" value="${esc(t.exclusive_from || (cur === 'exclusive' ? '' : iso(new Date())))}"></label>
            <label class="field"><span>Hết hạn độc quyền *</span><input class="input" type="date" name="exclusive_until" value="${esc(t.exclusive_until || '')}"></label>
            <div class="xquick"><span class="muted">Nhanh:</span>${[30, 60, 90].map((d) => `<button type="button" class="chip" data-plus="${d}">+${d} ngày</button>`).join('')}</div>
          </div>
          <label class="field"><span>Ghi chú cho sale <small class="muted">(hiện trên kho phòng của sale)</small></span><textarea class="input" name="note" rows="2" maxlength="500" placeholder="VD: Chủ nhà ưu tiên khách đi làm · hoa hồng 60% · dẫn khách báo trước 30 phút">${esc(t.note || '')}</textarea></label>
          <p class="muted" style="margin:0">${p.list.length} phòng · ${p.c.available} còn trống · ${p.c.soon} sắp trống. Hết hạn độc quyền, dự án tự về cấp “Duy trì” trên trang sale và bạn sẽ được nhắc trước 7 ngày.</p>
          <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary">${icon('check')} Lưu phân cấp</button></div></form>`, 'mid');
      const f = $('#tierF', m);
      const sync = () => { $('#xf', m).hidden = f.tier.value !== 'exclusive'; };
      f.onchange = sync; sync();
      m.addEventListener('click', (e) => {
        const b = e.target.closest('[data-plus]'); if (!b) return;
        const base = f.exclusive_from.value ? new Date(f.exclusive_from.value + 'T00:00') : new Date();
        f.exclusive_until.value = iso(new Date(base.getTime() + +b.dataset.plus * 864e5));
      });
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        try {
          await A().call('/api/admin/projects/tier', { method: 'POST', body: { name: p.name, tier: f.tier.value, exclusive_from: f.exclusive_from.value, exclusive_until: f.exclusive_until.value, note: f.note.value.trim() } });
          m.close(); A().invalidate(); toast('Đã lưu phân cấp dự án', 'success'); ADM.views.projects();
        } catch (err) { toast(err.message, 'error'); }
      };
    }
    draw();
  };

  const streetOnly = (a) => String(a || '').replace(/^\s*(số\s*)?[\d][\w/\-.]*\s+/i, '').trim();
  async function openCompose(list, mode = 'group') {
    if (!list.length) return toast('Hãy chọn ít nhất 1 phòng', 'error');
    const S = await ADM.postSettings().catch(() => ({}));
    const site = A().ST.site.settings;
    const O = { mode, price: true, addr: false, costs: true, amen: true, contact: true, tags: mode === 'group', link: mode === 'customer', emoji: true, mine: !!S.post_template, v: 0 };
    const m = A().modal(`<div class="mhead"><h2>${icon('share')} Tạo bài từ ${list.length} phòng</h2><button class="xbtn" data-close aria-label="Đóng">×</button></div>
      <div class="mbody">
        <div class="seg" id="cMode"><button data-m="group">${icon('users')} Bài đăng hội nhóm</button><button data-m="customer">${icon('chat')} Tin gửi khách (Zalo)</button></div>
        <div class="opts" id="cOpts">${[['price', 'Giá'], ['addr', 'Số nhà chi tiết'], ['costs', 'Điện / nước / xe'], ['amen', 'Tiện ích'], ['link', 'Link xem ảnh'], ['contact', 'Liên hệ'], ['tags', 'Hashtag'], ['emoji', 'Biểu tượng cảm xúc'], ['mine', 'Dùng “Mẫu của tôi”']].map(([k, l]) => `<label><input type="checkbox" data-o="${k}"> ${l}</label>`).join('')}</div>
        <textarea id="cOut" spellcheck="false"></textarea>
        <div class="foot"><span id="cCount"></span><span class="spacer"></span><a href="#/templates" data-close style="color:var(--primary)">Sửa tên, SĐT, hashtag, mẫu của tôi ›</a></div>
      </div>
      <div class="mfoot"><button class="btn btn-ghost" id="cVar">${icon('zap')} Đổi cách viết khác</button><span class="spacer"></span>
        <button class="btn btn-ghost" data-close>Đóng</button><button class="btn btn-primary" id="cCopy">${icon('copy')} Sao chép</button></div>`, 'wide');
    const out = $('#cOut', m);
    const sync = () => {
      $$('#cMode button', m).forEach((b) => b.classList.toggle('on', b.dataset.m === O.mode));
      $$('[data-o]', m).forEach((c) => { c.checked = !!O[c.dataset.o]; c.parentElement.hidden = c.dataset.o === 'mine' && !S.post_template; });
      out.value = buildPost(list, O, S, site);
      $('#cCount', m).textContent = `${out.value.length.toLocaleString('vi-VN')} ký tự · ${list.length} phòng${O.mine ? ' · mẫu của tôi' : ' · cách viết ' + (O.v + 1) + '/3'}`;
    };
    $('#cMode', m).onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b) return; O.mode = b.dataset.m; O.tags = O.mode === 'group'; O.link = O.mode === 'customer'; sync(); };
    $('#cOpts', m).onchange = (e) => { const c = e.target.closest('[data-o]'); if (c) { O[c.dataset.o] = c.checked; sync(); } };
    $('#cVar', m).onclick = () => { O.mine = false; O.v = (O.v + 1) % 3; sync(); };
    $('#cCopy', m).onclick = () => copyText(out.value).then(() => toast('Đã sao chép – dán vào Zalo / Facebook', 'success'));
    sync();
  }
  ADM.openCompose = (list, mode) => openCompose(list, mode);

  function fillTemplate(tpl, r, site) {
    const map = {
      ma: r.code, tieu_de: r.title, loai: r.category || catName(r.category_id), gia: priceShort(r.price), dien_tich: r.area + 'm²', nguoi: r.max_people ? r.max_people + ' người' : '',
      dia_chi: [r.address, r.ward, r.district].filter(Boolean).join(', '), duong: streetOnly(r.address), phuong: r.ward, quan: r.district, du_an: r.project,
      tien_ich: (r.amenities || []).map(amenName).filter(Boolean).join(', '), noi_bat: r.highlights, dien: r.electricity_price, nuoc: r.water_price, xe: r.parking_fee,
      dich_vu: r.service_fee, coc: r.deposit ? priceShort(r.deposit) : '', trong_tu: r.status === 'soon' && r.available_from ? new Date(r.available_from).toLocaleDateString('vi-VN') : 'Ngay',
      link: location.origin + '/phong/' + r.slug, album: r.album_url || location.origin + '/phong/' + r.slug,
    };
    return tpl.split('\n').map((line) => {
      let empty = false;
      const s = line.replace(/\{(\w+)\}/g, (_, k) => { const v = map[k]; if (v === undefined) return '{' + k + '}'; if (!v) empty = true; return v || ''; });
      return empty && !s.replace(EMOJI, '').replace(/[\s,.:·\-–|]/g, '') ? null : s;
    }).filter((x) => x !== null).join('\n').trim();
  }

  function buildPost(list, O, S, site) {
    const E = (e) => O.emoji ? e + ' ' : '';
    const phone = S.post_phone || site.hotline || '';
    const name = S.post_name || site.site_name || '';
    const contact = phone ? `${name ? name + ' – ' : ''}${phone}${S.post_zalo !== '0' ? ' (Zalo)' : ''}` : name;
    const areas = [...new Set(list.map((r) => r.district).filter(Boolean))];
    const minP = Math.min(...list.map((r) => r.price));
    const addr = (r) => [O.addr ? r.address : streetOnly(r.address), r.ward, r.district].filter(Boolean).join(', ');
    const costs = (r) => [r.electricity_price && 'Điện ' + r.electricity_price, r.water_price && 'Nước ' + r.water_price, r.internet_fee && 'Wifi ' + r.internet_fee, r.service_fee && 'DV ' + r.service_fee, r.parking_fee && 'Xe ' + r.parking_fee].filter(Boolean).join(' · ');
    const am = (r) => (r.amenities || []).map(amenName).filter(Boolean).slice(0, 8).join(', ');
    const soon = (r) => r.status === 'soon' && r.available_from ? `${E('🗓')}Trống từ ${new Date(r.available_from).toLocaleDateString('vi-VN')}` : '';
    const link = (r) => r.album_url || location.origin + '/phong/' + r.slug;
    const many = list.length > 1;
    const lines = [];

    if (O.mine && S.post_template) {
      if (O.mode === 'customer') lines.push(`Chào anh/chị, em gửi ${many ? list.length + ' phòng' : 'phòng'} phù hợp với nhu cầu của mình ạ:`, '');
      else if (many) lines.push(`${E('🏠')}CHO THUÊ ${list.length} PHÒNG${areas.length ? ' – ' + areas.slice(0, 3).join(', ').toUpperCase() : ''}`, '');
      list.forEach((r, i) => { lines.push((many ? `${i + 1}) ` : '') + fillTemplate(S.post_template, r, site)); if (O.link && !/\{(link|album)\}/.test(S.post_template)) lines.push(`${E('🔗')}${link(r)}`); lines.push(''); });
    } else if (O.mode === 'customer') {
      const opener = ['Chào anh/chị, em gửi mình ' + (many ? list.length + ' phòng' : 'phòng') + ' đang trống phù hợp nhé:', 'Dạ em gửi anh/chị thông tin ' + (many ? list.length + ' phòng' : 'phòng') + ' bên em ạ:', 'Anh/chị tham khảo ' + (many ? list.length + ' phòng' : 'phòng') + ' này giúp em nha:'][O.v];
      lines.push(opener, '');
      list.forEach((r, i) => {
        const head = `${many ? i + 1 + '. ' : ''}${O.v === 2 ? '' : '[' + r.code + '] '}${r.title}`;
        lines.push(head);
        lines.push(`${E('📍')}${addr(r)}`);
        if (O.price) lines.push(`${E('💰')}${priceShort(r.price)}/tháng · ${r.area}m²${r.max_people ? ' · tối đa ' + r.max_people + ' người' : ''}${r.deposit ? ' · cọc ' + priceShort(r.deposit) : ''}`);
        else lines.push(`${E('📐')}${r.area}m²${r.max_people ? ' · tối đa ' + r.max_people + ' người' : ''}`);
        if (O.costs && costs(r)) lines.push(`${E('⚡')}${costs(r)}`);
        if (O.amen && am(r)) lines.push(`${E('✨')}${am(r)}`);
        if (r.highlights) lines.push(`${E('⭐')}${r.highlights}`);
        if (soon(r)) lines.push(soon(r));
        if (O.link) lines.push(`${E('🔗')}Ảnh: ${link(r)}`);
        lines.push('');
      });
      lines.push(['Anh/chị ưng phòng nào em sắp xếp dẫn đi xem ngay ạ.', 'Mình muốn xem phòng nào cứ nhắn em, em hẹn giờ phù hợp nha.', 'Phòng đẹp đi nhanh lắm ạ, anh/chị xem được hôm nay không?'][O.v]);
      if (O.contact && contact) lines.push(`${E('📞')}${contact}`);
    } else {
      const head = [
        `${E('🏠')}CHO THUÊ ${many ? list.length + ' PHÒNG' : (list[0].category || catName(list[0].category_id) || 'phòng').toUpperCase()}${areas.length ? ' – ' + areas.slice(0, 3).join(', ').toUpperCase() : ''}`,
        `${E('🔥')}${many ? 'GIỎ HÀNG ' + list.length + ' PHÒNG TRỐNG' : 'PHÒNG ĐẸP VỪA TRỐNG'}${O.price ? ' – CHỈ TỪ ' + priceShort(minP).toUpperCase() : ''}`,
        `${E('✨')}${many ? 'Tổng hợp phòng trống mới nhất' : 'Phòng mới trống'}${areas.length ? ' khu ' + areas.slice(0, 3).join(', ') : ''}${O.price ? ', giá từ ' + priceShort(minP) : ''}`,
      ][O.v];
      lines.push(head, O.emoji ? '━━━━━━━━━━━━' : '------------');
      list.forEach((r, i) => {
        if (O.v === 1 && many) {
          lines.push(`${E('🔹')}${r.code} | ${O.price ? priceShort(r.price) + ' | ' : ''}${r.area}m² | ${[r.ward, r.district].filter(Boolean).join(' ')} – ${r.title}`);
          if (O.amen && am(r)) lines.push(`   ${am(r)}`);
          if (soon(r)) lines.push('   ' + soon(r));
          if (O.link) lines.push(`   ${link(r)}`);
          return;
        }
        lines.push(`${many ? (i + 1) + ') ' : ''}${r.title}${O.v === 2 ? '' : ' [' + r.code + ']'}`);
        lines.push(`${E('📍')}${addr(r)}`);
        lines.push(`${O.price ? E('💰') + priceShort(r.price) + '/tháng · ' : E('📐')}${r.area}m²${r.max_people ? ' · ' + r.max_people + ' người' : ''}`);
        if (O.costs && costs(r)) lines.push(`${E('⚡')}${costs(r)}`);
        if (O.amen && am(r)) lines.push(`${E('✅')}${am(r)}`);
        if (r.highlights) lines.push(`${E('⭐')}${r.highlights}`);
        if (soon(r)) lines.push(soon(r));
        if (O.link) lines.push(`${E('🔗')}${link(r)}`);
        lines.push('');
      });
      if (lines[lines.length - 1] !== '') lines.push('');
      if (O.contact && contact) lines.push(`${E('📞')}Liên hệ xem phòng: ${contact}`);
    }
    if (S.post_signature && O.contact) lines.push(S.post_signature);
    if (O.tags && O.mode === 'group' && S.post_hashtags) lines.push('', S.post_hashtags);
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); } catch {
      const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } finally { ta.remove(); }
    }
  }
  const STATUS_TXT = { available: 'Còn trống', soon: 'Sắp trống', rented: 'Đã thuê', hidden: 'Đang ẩn' };
  const COLS = [['Mã phòng', (r) => r.code], ['Tiêu đề', (r) => r.title], ['Loại', (r) => r.category || catName(r.category_id)], ['Dự án', (r) => r.project], ['Trạng thái', (r) => STATUS_TXT[r.status]],
    ['Trống từ', (r) => r.available_from], ['Giá', (r) => r.price], ['Cọc', (r) => r.deposit || ''], ['Diện tích', (r) => r.area], ['Số người', (r) => r.max_people], ['Phòng ngủ', (r) => r.bedrooms],
    ['Địa chỉ', (r) => r.address], ['Phường', (r) => r.ward], ['Quận', (r) => r.district], ['Thành phố', (r) => r.city], ['Điện', (r) => r.electricity_price], ['Nước', (r) => r.water_price],
    ['Internet', (r) => r.internet_fee], ['Phí dịch vụ', (r) => r.service_fee], ['Gửi xe', (r) => r.parking_fee], ['Tiện ích', (r) => (r.amenities || []).map(amenName).join(', ')],
    ['Điểm nổi bật', (r) => r.highlights], ['Chủ nhà', (r) => r.owner_name], ['SĐT chủ', (r) => r.owner_phone], ['Hoa hồng', (r) => r.commission], ['Link album', (r) => r.album_url],
    ['Ghi chú', (r) => r.note], ['Kiểm tra lần cuối', (r) => (r.checked_at || '').slice(0, 10)], ['Link', (r) => location.origin + '/phong/' + r.slug]];
  function toTable(list, sep) {
    const cell = (v) => { v = String(v ?? '').replace(/\r?\n/g, ' '); return sep === ',' && /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v.replace(/\t/g, ' '); };
    return [COLS.map((c) => c[0]), ...list.map((r) => COLS.map((c) => c[1](r)))].map((row) => row.map(cell).join(sep)).join('\r\n');
  }
  function exportMenu(list) {
    if (!list.length) return toast('Không có phòng nào để xuất', 'error');
    const m = A().modal(`<h3>${icon('download')} Xuất ${list.length} phòng đang hiển thị</h3>
      <p class="muted">Tệp xuất có thể sửa trong Excel rồi <b>Nhập lại</b> – phòng trùng mã sẽ được cập nhật.</p>
      <div style="display:grid;gap:8px;margin:14px 0"><button class="btn btn-primary" data-x="csv">${icon('download')} Tải tệp Excel (CSV)</button><button class="btn btn-soft" data-x="copy">${icon('copy')} Sao chép bảng (dán vào Excel / Google Sheets)</button></div>
      <div class="modal-actions"><button class="btn btn-ghost" data-close>Đóng</button></div>`);
    m.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-x]'); if (!b) return;
      if (b.dataset.x === 'copy') { await copyText(toTable(list, '\t')); toast('Đã sao chép bảng', 'success'); }
      else {
        const blob = new Blob([String.fromCharCode(0xFEFF) + toTable(list, ',')], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `dacopo-gio-hang-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('Đã tải tệp CSV', 'success');
      }
      m.close();
    });
  }

  const PHONE_RE = /(?:\+?84|0)[\s.-]?\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}/;
  function normDistrict(raw, known = []) {
    const k = fz(raw).replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim(); if (!k) return '';
    const n = k.match(/^(?:quan|q)\s*(\d{1,2})$/); if (n) return 'Quận ' + n[1];
    const all = [...known, ...DISTRICT_NAMES];
    const hit = all.find((d) => fz(d) === k) || all.find((d) => DISTRICT_ABBR[fz(d)] === k) || all.find((d) => fz(d).replace(/^(quan|huyen|tp|thanh pho)\s+/, '') === k.replace(/^(quan|huyen|tp|thanh pho)\s+/, ''));
    return hit || String(raw).trim().replace(/\s+/g, ' ').replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  }
  function findDistrict(text, known) {
    const t = ' ' + fz(text).replace(/[.,;:()\-–|/]/g, ' ') + ' ';
    const q = t.match(/\s(?:quan|q)\s*(\d{1,2})\s/); if (q) return 'Quận ' + q[1];
    const names = [...new Set([...known, ...DISTRICT_NAMES])].sort((a, b) => b.length - a.length);
    return names.find((d) => t.includes(' ' + fz(d) + ' ')) || '';
  }
  ADM.parseRoomText = function (text) {
    const raw = String(text || '').normalize('NFC');
    const f = fold(raw);
    const rooms = A().ST.rooms || [];
    const known = [...new Set(rooms.map((r) => r.district).filter(Boolean))];
    const o = {};
    const grab = (re) => { const m = re.exec(f); if (!m) return ''; const s = m.index + m[0].length; const rest = raw.slice(s); const end = rest.search(/[\n;|•]|[,.]\s(?=\D)|\s[-–]\s/); return rest.slice(0, end < 0 ? 80 : end).replace(/^[\s:=]+/, '').replace(EMOJI, '').trim().slice(0, 80); };
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const clean = (s) => s.replace(EMOJI, '').replace(/^[\s\-–•*#>+]+/, '').replace(/\s+/g, ' ').trim();
    const first = lines.map(clean).find((l) => l.length >= 8);
    if (first) o.title = first.split(/[.!?](?:\s|$)|\s[-–|]\s/)[0].replace(/[,;:]\s*$/, '').slice(0, 120);
    const pm = /(?:gia(?:\s*thue)?|thue)\s*[:=]?\s*(?:chi\s*)?(\d+(?:[.,]\d+)*)\s*(tr\d{0,3}|trieu|cu|k|d|vnd|dong)?/.exec(f)
      || /(\d+(?:[.,]\d+)?)\s*(tr\d{0,3}|trieu|cu)(?![a-z])/.exec(f) || /(\d{1,2}[.,]\d{3}[.,]\d{3})\s*(d|vnd|dong)?/.exec(f);
    if (pm) { const v = money(pm[1] + (pm[2] || ''), true); if (v >= 3e5) o.price = v; }
    const dm = /coc\s*[:=]?\s*(\d+(?:[.,]\d+)*)\s*(tr\d{0,3}|trieu|k)?/.exec(f);
    if (dm && dm[2]) o.deposit = money(dm[1] + dm[2]); else if (/coc\s*1\s*thang/.test(f) && o.price) o.deposit = o.price;
    const am = /(\d+(?:[.,]\d+)?)\s*(m2|m²|met vuong)/.exec(f); if (am) o.area = parseFloat(am[1].replace(',', '.'));
    const pp = /(?:toi da|o duoc|max)?\s*(\d)\s*(nguoi|ng)\b/.exec(f); if (pp) o.max_people = +pp[1];
    const bd = /\b(\d)\s*(pn|phong ngu)\b/.exec(f); if (bd) o.bedrooms = +bd[1];
    const ph = PHONE_RE.exec(raw); if (ph) o.owner_phone = ph[0].replace(/[\s.-]/g, '');
    const cd = /\b([A-Z]{1,4}\d{0,2}-\d{2,4})\b/.exec(raw); if (cd) o.code = cd[1];
    const al = /(?:dia chi|\bd\/c|\bdc\b)\s*[:=]?\s*/.exec(f);
    let addrLine = al ? raw.slice(al.index + al[0].length).split(/\r?\n/)[0] : (lines.find((l) => /^\D{0,3}\d+[\w/]*\s+[^\d\s]/.test(clean(l)) && !/(tr|triệu|m2|m²|người|k\b)/i.test(l)) || '');
    addrLine = clean(addrLine);
    if (!addrLine) {
      const inl = /(?:^|[\s,(])(\d{1,4}[A-Za-z]?(?:\/\d+[A-Za-z]?)*)\s+((?:\p{Lu}[\p{Ll}]*\s?){2,5})/u.exec(raw.replace(EMOJI, ' '));
      if (inl) addrLine = (inl[1] + ' ' + inl[2]).replace(/\s+\p{Lu}$/u, '').trim();
    }
    if (addrLine) {
      const parts = addrLine.split(/,|\s[-–]\s/).map((s) => s.trim()).filter(Boolean);
      o.address = parts[0].slice(0, 120);
      for (const p of parts.slice(1)) {
        const fp = fz(p);
        if (/^(p|phuong|xa)\.?\s*/.test(fp) && !o.ward) { const w = p.replace(/^\s*(p\.?|phường|phuong|xã)\s*/i, '').trim(); o.ward = /^\d+$/.test(w) ? 'Phường ' + w : (/^(phường|xã)/i.test(p) ? p : 'Phường ' + w); }
        else if (!o.district) { const d = normDistrict(p, known); if (/^(quan|q|huyen|tp|thanh pho)\b/.test(fp) || [...known, ...DISTRICT_NAMES].some((x) => fz(x) === fz(d))) o.district = d; }
      }
    }
    if (o.title) {
      let tt2 = o.title.replace(/^\s*(cần\s+)?cho\s+thuê\s+/i, '');
      if (o.address) { const i = tt2.indexOf(o.address); if (i > 8) tt2 = tt2.slice(0, i); }
      tt2 = tt2.replace(/[\s,;:.\-–]+$/, '');
      if (tt2.length > 80) { const c = tt2.lastIndexOf(',', 80); tt2 = tt2.slice(0, c > 30 ? c : 80); }
      o.title = tt2.charAt(0).toUpperCase() + tt2.slice(1);
    }
    if (!o.ward) { const w = /\b(?:p\.?|phuong)\s*(\d{1,2})\b/.exec(f); if (w) o.ward = 'Phường ' + w[1]; }
    if (!o.district) o.district = findDistrict(raw, known);
    const el = grab(/(?:tien\s*)?dien(?!\s*(tich|thoai|may))\s*[:=]?\s*/g); if (el && /\d|free|mien|nha nuoc|gia dan/i.test(fold(el))) o.electricity_price = el;
    const wa = grab(/(?:tien\s*)?nuoc(?!\s*nong)\s*[:=]?\s*/g); if (wa && /\d|free|mien/i.test(fold(wa))) o.water_price = wa;
    const pk = grab(/(?:gui\s*|giu\s*|phi\s*)?xe(?!\s*(may|dap))\s*[:=]?\s*/g); if (pk && /\d|free|mien/i.test(fold(pk))) o.parking_fee = pk;
    const sv = grab(/(?:phi\s*)?(?:dich vu|dv|quan ly)\s*[:=]?\s*/g); if (sv && /\d|free|mien/i.test(fold(sv))) o.service_fee = sv;
    const ne = grab(/(?:wifi|internet|mang)\s*[:=]?\s*/g); if (ne && /\d|free|mien/i.test(fold(ne))) o.internet_fee = ne;
    const tt = ' ' + fz(raw).replace(/[.,;:()!|/]/g, ' ').replace(/\s+/g, ' ') + ' ';
    for (const [slug, al2] of Object.entries(CAT_ALIAS)) { if (al2.some((a) => tt.includes(' ' + a + ' ')) && catBySlug(slug)) { o.category_id = catBySlug(slug).id; break; } }
    const ids = new Set();
    for (const [ic, al2] of Object.entries(AMEN_ALIAS)) if (al2.some((a) => tt.includes(' ' + a + ' '))) amenByIcon(ic).forEach((x) => ids.add(x));
    amens().forEach((a) => { if (tt.includes(' ' + fz(a.name) + ' ')) ids.add(a.id); });
    o.amenities = [...ids];
    if (/\bsap trong\b/.test(tt)) o.status = 'soon'; else if (/\b(da thue|het phong|da coc)\b/.test(tt)) o.status = 'rented';
    const proj = [...new Set(rooms.map((r) => r.project).filter(Boolean))].sort((a, b) => b.length - a.length).find((p) => tt.includes(' ' + fz(p) + ' '));
    if (proj) o.project = proj;
    return o;
  };

  const HEAD = {
    code: ['ma phong', 'ma can', 'ma', 'code', 'id'], title: ['tieu de', 'ten phong', 'ten', 'title'], price: ['gia thue', 'gia phong', 'gia/thang', 'gia', 'price'],
    area: ['dien tich', 'dt', 'm2', 'area'], address: ['dia chi', 'so nha', 'duong', 'address'], ward: ['phuong/xa', 'phuong', 'xa', 'ward'],
    district: ['quan/huyen', 'quan', 'huyen', 'khu vuc', 'district'], city: ['thanh pho', 'tinh', 'city'], project: ['du an', 'toa nha', 'toa', 'building', 'project'],
    category: ['loai phong', 'loai', 'danh muc', 'category'], status: ['trang thai', 'tinh trang', 'status'], available_from: ['trong tu', 'ngay trong', 'ngay vao', 'sap trong'],
    max_people: ['so nguoi', 'nguoi o', 'toi da', 'nguoi'], bedrooms: ['phong ngu', 'so pn', 'pn'], deposit: ['tien coc', 'coc'],
    electricity_price: ['tien dien', 'gia dien', 'dien'], water_price: ['tien nuoc', 'gia nuoc', 'nuoc'], service_fee: ['phi dich vu', 'phi quan ly', 'phi dv', 'dich vu'],
    internet_fee: ['internet', 'wifi', 'mang'], parking_fee: ['gui xe', 'phi xe', 'giu xe', 'xe'], owner_name: ['chu nha', 'ten chu', 'chu'],
    owner_phone: ['sdt chu nha', 'sdt chu', 'dien thoai chu', 'so dien thoai', 'sdt', 'phone'], commission: ['hoa hong', 'hh', 'commission'],
    album_url: ['link album', 'album', 'link anh', 'drive'], highlights: ['diem noi bat', 'noi bat', 'uu diem'], description: ['mo ta', 'description'],
    note: ['ghi chu', 'note'], amenities: ['tien ich', 'noi that', 'amenities'], floor: ['tang', 'floor'],
  };
  const ALIAS_LIST = Object.entries(HEAD).flatMap(([k, al]) => al.map((a) => [a, k])).sort((a, b) => b[0].length - a[0].length);
  function mapHeader(h) {
    const k = fz(h).replace(/[()*:]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!k) return null;
    if (k === 'link') return null;
    if (/kiem tra/.test(k)) return null;
    for (const [a, f] of ALIAS_LIST) if (k === a) return f;
    for (const [a, f] of ALIAS_LIST) if (a.length > 2 && (' ' + k + ' ').includes(' ' + a + ' ')) return f;
    return null;
  }
  function parseDelimited(text) {
    text = text.replace(/^\s+|\s+$/g, '');
    const first = text.split(/\r?\n/)[0];
    const sep = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
      if (c === '"' && cur === '') q = true;
      else if (c === sep) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    row.push(cur); rows.push(row);
    return rows.filter((r) => r.some((x) => String(x).trim()));
  }
  function excelDate(v) {
    if (v === '' || v == null) return '';
    if (typeof v === 'number' || /^\d{5}$/.test(v)) { const d = new Date(Math.round((+v - 25569) * 864e5)); return isNaN(d) ? '' : d.toISOString().slice(0, 10); }
    const m = String(v).match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const iso = String(v).match(/\d{4}-\d{2}-\d{2}/); return iso ? iso[0] : '';
  }
  function rowsToRooms(rows) {
    const [head, ...body] = rows;
    const map = head.map(mapHeader);
    const known = [...new Set((A().ST.rooms || []).map((r) => r.district).filter(Boolean))];
    const rooms = body.map((cells) => {
      const o = {};
      map.forEach((k, i) => { if (!k) return; const v = String(cells[i] ?? '').trim(); if (v !== '') o[k] = v; });
      if (o.price !== undefined) o.price = money(o.price);
      if (o.deposit !== undefined) { const d = money(o.deposit); if (d) o.deposit = d; else delete o.deposit; }
      ['area', 'max_people', 'bedrooms'].forEach((k) => { if (o[k] !== undefined) { const n = parseFloat(String(o[k]).replace(',', '.')); if (isNaN(n)) delete o[k]; else o[k] = n; } });
      if (o.district) o.district = normDistrict(o.district, known);
      if (o.ward && /^\d+$/.test(o.ward)) o.ward = 'Phường ' + o.ward;
      if (o.status) { const s = fz(o.status); o.status = /sap/.test(s) ? 'soon' : /(da thue|het|full|da coc)/.test(s) ? 'rented' : /\ban\b/.test(s) ? 'hidden' : 'available'; }
      if (o.available_from) o.available_from = excelDate(o.available_from);
      if (o.category) { const c = fz(o.category); const hit = cats().find((x) => fz(x.name) === c) || Object.entries(CAT_ALIAS).map(([slug, al]) => al.some((a) => c.includes(a)) && catBySlug(slug)).find(Boolean); if (hit) o.category_id = hit.id; delete o.category; }
      if (o.amenities) { const parts = String(o.amenities).split(/[,;|+]/).map(fz).filter(Boolean); const ids = new Set(); parts.forEach((p) => { amens().forEach((a) => { if (fz(a.name) === p || fz(a.name).includes(p)) ids.add(a.id); }); Object.entries(AMEN_ALIAS).forEach(([ic, al]) => { if (al.includes(p)) amenByIcon(ic).forEach((x) => ids.add(x)); }); }); o.amenities = [...ids]; }
      return o;
    }).filter((o) => Object.keys(o).length);
    return { rooms, map, head };
  }
  let xlsxLoading = null;
  function loadXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return xlsxLoading || (xlsxLoading = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
      s.onload = () => res(window.XLSX); s.onerror = () => { xlsxLoading = null; rej(new Error('Không tải được bộ đọc Excel (cần Internet). Hãy mở file trong Excel → Lưu thành CSV rồi nhập lại.')); };
      document.head.appendChild(s);
    }));
  }

  ADM.openImport = function () {
    const m = A().modal(`<div class="mhead"><h2>${icon('upload')} Nhập phòng hàng loạt</h2><button class="xbtn" data-close aria-label="Đóng">×</button></div>
      <div class="mbody">
        <div class="seg" id="iTab"><button data-t="paste" class="on">${icon('copy')} Dán bảng Excel</button><button data-t="file">${icon('download')} Chọn tệp Excel / CSV</button><button data-t="zalo">${icon('chat')} Dán tin Zalo</button></div>
        <div id="iBody"></div>
        <div id="iPrev"></div>
      </div>
      <div class="mfoot"><span class="muted" id="iInfo">Phòng trùng <b>mã phòng</b> sẽ được cập nhật (giữ nguyên ảnh). Phòng mới được thêm vào giỏ hàng.</span><span class="spacer"></span>
        <button class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary" id="iGo" disabled>${icon('check')} Nhập vào giỏ hàng</button></div>`, 'wide');
    let parsed = [];
    const tabs = {
      paste: `<p class="muted" style="margin:0">Trong Excel / Google Sheets: bôi đen cả bảng <b>gồm dòng tiêu đề</b> → Ctrl+C → dán vào ô dưới. Cột được nhận tự động: Mã phòng, Tiêu đề, Loại, Dự án, Giá, Diện tích, Địa chỉ, Phường, Quận, Điện, Nước, Gửi xe, Tiện ích, Chủ nhà, SĐT chủ, Hoa hồng, Trạng thái…</p>
        <textarea class="input" id="iTxt" rows="7" placeholder="Mã phòng&#9;Dự án&#9;Giá&#9;Diện tích&#9;Địa chỉ&#9;Quận&#10;BT-101&#9;DACOPO Văn Lang&#9;3.5&#9;25&#9;45 Nguyễn Gia Trí&#9;Bình Thạnh"></textarea>`,
      file: `<label class="dropzone" id="iDz"><input type="file" id="iFile" accept=".csv,.tsv,.txt,.xlsx,.xls" hidden><span class="ic">${icon('upload')}</span><b>Bấm để chọn tệp .xlsx hoặc .csv</b><br><small class="muted">Dòng đầu tiên là tiêu đề cột. Mẹo: bấm “Xuất” trong giỏ hàng để có tệp mẫu đúng định dạng.</small></label>`,
      zalo: `<p class="muted" style="margin:0">Dán một hoặc nhiều tin đăng phòng. <b>Mỗi phòng cách nhau một dòng trống</b> (hoặc dòng “---”). DACOPO sẽ tự nhận giá, diện tích, địa chỉ, quận, tiện ích, SĐT…</p>
        <textarea class="input" id="iZalo" rows="8" placeholder="Phòng 25m2 có gác, 45 Nguyễn Gia Trí, P.25, Bình Thạnh. Giá 3tr5, điện 3.8k, xe free. Máy lạnh, wifi. LH 0909123456&#10;&#10;Studio 30m2 ban công, 12 Hoàng Hoa Thám, Phú Nhuận, giá 5tr8…"></textarea>`,
    };
    const preview = (rooms, info) => {
      parsed = rooms;
      $('#iGo', m).disabled = !rooms.length;
      $('#iGo', m).innerHTML = `${icon('check')} Nhập ${rooms.length} phòng`;
      if (!rooms.length) { $('#iPrev', m).innerHTML = info ? `<div class="note">${info}</div>` : ''; return; }
      const codes = new Set((A().ST.rooms || []).map((r) => r.code));
      const upd = rooms.filter((r) => r.code && codes.has(String(r.code).toUpperCase().replace(/\s+/g, ''))).length;
      const bad = rooms.filter((r) => !r.price || !r.district).length;
      $('#iPrev', m).innerHTML = `${info || ''}
        <p style="margin:0;font-size:.88rem"><b>${rooms.length}</b> phòng: <b style="color:var(--ok)">${rooms.length - upd} thêm mới</b> · <b style="color:var(--primary)">${upd} cập nhật</b>${bad ? ` · <span style="color:var(--warn)">${bad} phòng thiếu giá hoặc quận (vẫn nhập, nên bổ sung sau)</span>` : ''}</p>
        <div class="tblwrap"><table class="tbl"><thead><tr><th>Mã</th><th>Tiêu đề / Địa chỉ</th><th>Quận</th><th>Dự án</th><th>Giá</th><th>DT</th><th>Tiện ích</th></tr></thead><tbody>
        ${rooms.slice(0, 60).map((r) => `<tr><td>${esc(r.code || '(tự tạo)')}</td><td>${esc(r.title || r.address || '')}</td><td style="${r.district ? '' : 'color:var(--bad)'}">${esc(r.district || 'thiếu')}</td><td>${esc(r.project || '')}</td><td style="${r.price ? '' : 'color:var(--bad)'}">${r.price ? priceShort(r.price) : 'thiếu'}</td><td>${r.area ? r.area + 'm²' : ''}</td><td>${(r.amenities || []).length || ''}</td></tr>`).join('')}
        </tbody></table></div>${rooms.length > 60 ? `<p class="muted">… và ${rooms.length - 60} phòng khác</p>` : ''}`;
    };
    const fromRows = (rows) => {
      if (rows.length < 2) return preview([], 'Cần ít nhất 1 dòng tiêu đề và 1 dòng dữ liệu.');
      const { rooms, map, head } = rowsToRooms(rows);
      const info = `<div class="maplist" style="margin-bottom:6px">${head.map((h, i) => `<span class="${map[i] ? '' : 'miss'}" title="${map[i] ? 'Nhận là: ' + map[i] : 'Bỏ qua cột này'}">${esc(String(h).trim() || '(trống)')}</span>`).join('')}</div>`;
      if (!map.some(Boolean)) return preview([], 'Không nhận ra cột nào. Dòng đầu tiên cần là tiêu đề cột (VD: Mã phòng, Giá, Diện tích, Quận…).');
      preview(rooms, info);
    };
    const setTab = (t) => {
      $$('#iTab button', m).forEach((b) => b.classList.toggle('on', b.dataset.t === t));
      $('#iBody', m).innerHTML = tabs[t]; preview([]);
      if (t === 'paste') $('#iTxt', m).oninput = debounce((e) => fromRows(parseDelimited(e.target.value)), 250);
      if (t === 'zalo') $('#iZalo', m).oninput = debounce((e) => {
        const blocks = e.target.value.split(/\n\s*(?:-{3,}|={3,}|_{3,})?\s*\n/).map((b) => b.trim()).filter((b) => b.length > 15);
        preview(blocks.map((b) => { const d = ADM.parseRoomText(b); d.description = b; d.status = d.status || 'available'; return d; }));
      }, 300);
      if (t === 'file') $('#iFile', m).onchange = async (e) => {
        const file = e.target.files[0]; if (!file) return;
        try {
          if (/\.xlsx?$/i.test(file.name)) {
            toast('Đang đọc tệp Excel…');
            const X = await loadXLSX(); const wb = X.read(await file.arrayBuffer(), { type: 'array' });
            fromRows(X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }));
          } else fromRows(parseDelimited((await file.text()).replace(new RegExp('^' + String.fromCharCode(0xFEFF)), '')));
        } catch (err) { toast(err.message, 'error'); }
      };
    };
    $('#iTab', m).onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) setTab(b.dataset.t); };
    $('#iGo', m).onclick = async () => {
      const btn = $('#iGo', m); btn.disabled = true;
      try {
        const r = await A().call('/api/admin/import', { method: 'POST', body: { rooms: parsed } });
        m.close(); A().invalidate(); A().refreshBadges();
        toast(`Đã thêm ${r.created} phòng, cập nhật ${r.updated} phòng`, 'success');
        if (location.hash === '#/' || location.hash === '' || location.hash === '#/projects') { location.hash === '#/projects' ? ADM.views.projects() : ADM.views.cart(); } else location.hash = '#/';
      } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
    };
    setTab('paste');
  };

  ADM._test = { parseQuery, money, fold, parseDelimited, rowsToRooms, buildPost, fillTemplate };
})();
