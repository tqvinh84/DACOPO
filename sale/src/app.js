(function () {
  'use strict';
  const { icon, esc, priceShort, timeAgo, dateTime, api, toast, debounce, $, $$ } = D;
  const root = $('#root');
  const MARKS = new RegExp('[' + String.fromCharCode(0x300) + '-' + String.fromCharCode(0x36f) + ']', 'g');
  const fold = (s) => String(s ?? '').normalize('NFD').replace(MARKS, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
  const SPEC_RE = /\d[\d.,]*\s*(tr(?![\p{L}])|tr\d|triệu|trieu|củ|k(?![\p{L}])|đ(?![\p{L}])|đồng|vnđ|vnd|m2|m²|mét|người|ng(?![\p{L}])|pn(?![\p{L}])|phòng ngủ)/iu;
  const LOCK = '<svg class="icon" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  const HOOKS = ['🔥 PHÒNG ĐẸP VỪA TRỐNG – XEM LÀ ƯNG!', '✨ Còn vài phòng xinh cho anh chị em đang tìm chỗ ở', '🏡 Dọn vào ở ngay, hình thật 100%', '📢 Cập nhật phòng trống mới nhất hôm nay', '💯 Phòng sạch đẹp, chủ thân thiện, hỗ trợ xem phòng miễn phí'];
  const S = { boot: null, tab: 'rooms', sel: [], draft: null, specs: '', posts: null, tips: null, tipPf: '', filter: { q: '', removed: new Set(), dist: new Set(), proj: new Set(), cat: new Set(), amen: new Set(), tier: new Set(),
    pmin: '', pmax: '', people: '', status: 'open', sort: 'tier', view: 'grid', open: innerWidth > 860 } };
  const TONES = [['friendly', 'Thân thiện'], ['pro', 'Chuyên nghiệp'], ['short', 'Ngắn gọn'], ['hot', 'Thu hút, gấp'], ['student', 'Sinh viên / đi làm'], ['family', 'Cặp đôi / gia đình']];
  const PLATFORMS = [['facebook', 'Hội nhóm Facebook'], ['zalo', 'Zalo'], ['tiktok', 'TikTok / Reels'], ['chotot', 'Chợ Tốt / rao vặt']];
  const PARTS = ['intro', 'body', 'outro'];
  let lsKey = 'dacopo_sale_draft';

  async function call(url, opts) {
    try { return await api(url, opts); } catch (e) {
      if (e.status === 401) { toast(e.message, 'error'); D.track(false); renderLogin(); }
      else if (e.code === 'must_change_pw' || e.code === 'page_off') boot();
      throw e;
    }
  }
  const user = () => S.boot.user;

  function renderLogin() {
    document.title = 'Đăng nhập Sale – DACOPO';
    root.innerHTML = `<div class="login-wrap"><form class="login-card" id="lf">
      <a class="logo" href="/">${D.logo('DACOPO', 'Nhân viên sale')}</a>
      <p class="sub">Trang nhân viên sale · lấy hàng & đăng tin</p>
      <label class="field"><span>Tên đăng nhập</span><input class="input" name="username" autocomplete="username" required autofocus></label>
      <label class="field"><span>Mật khẩu</span><input class="input" name="password" type="password" autocomplete="current-password" required></label>
      <div id="loginNote"></div>
      <button class="btn btn-primary btn-block btn-lg">Đăng nhập ${icon('arrow')}</button>
      <p style="text-align:center;margin:16px 0 0;font-size:.85rem;color:var(--muted)">Chưa có tài khoản? Liên hệ quản trị viên để được cấp.<br><a href="/huong-dan#sale" style="color:var(--primary)">Hướng dẫn cho sale</a></p></form></div>`;
    $('#lf').onsubmit = async (e) => {
      e.preventDefault(); const b = $('button', e.target); b.disabled = true;
      try {
        const r = await api('/api/auth/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
        if (r.need_otp && !(await D.askOtp(e.target, r.ticket).catch((e2) => { if (e2) toast(e2.message, 'error'); renderLogin(); return null; }))) return;
        boot();
      } catch (err) {
        b.disabled = false;
        if (err.code === 'wrong_app' || err.code === 'page_off') { $('#loginNote').innerHTML = `<div class="banner bad" style="margin:0 0 12px"><p>${icon('alert')} ${esc(err.message)}</p></div>`; return; }
        toast(err.message, 'error');
      }
    };
  }

  function shell() {
    const u = user();
    root.innerHTML = `<header class="s-top"><div class="in">
        <a class="logo" href="#rooms">${D.logo(S.boot.settings.site_name, 'Nhân viên sale')}</a>
        <nav class="s-tabs" id="tabs">
          <a href="#rooms" data-t="rooms">${icon('grid')} Kho phòng</a>
          <a href="#compose" data-t="compose">${icon('edit')} Soạn bài <span class="nb" id="selN" hidden></span></a>
          <a href="#posts" data-t="posts">${icon('book')} Bài của tôi</a>
          <a href="#groups" data-t="groups">${icon('users')} Hội nhóm</a>
          <a href="#tips" data-t="tips">${icon('bulb')} Tips đăng bài <span class="nb" id="tipN" hidden>Mới</span></a>
        </nav>
        <div class="me"><span class="nm">${icon('user')} ${esc(u.display_name || u.username)}</span>
          <button class="btn btn-sm btn-icon" id="themeBtn" title="Sáng / tối">${icon('star2')}</button>
          <button class="btn btn-sm" id="pwBtn" title="Đổi mật khẩu">${icon('key')}</button>
          <button class="btn btn-sm" id="outBtn">${icon('logout')}<span class="nm">Thoát</span></button></div>
      </div></header>
      <main class="s-main" id="view"></main>
      <div class="sbar" id="sbar" hidden></div>`;
    $('#outBtn').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); D.track(false); renderLogin(); };
    $('#pwBtn').onclick = pwDialog;
    $('#themeBtn').onclick = () => { const d = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = d; try { localStorage.setItem('dacopo_theme', d); } catch {} };
  }
  addEventListener('hashchange', () => S.boot && route());
  function route() {
    const t = (location.hash.slice(1) || 'rooms');
    S.tab = ['rooms', 'compose', 'posts', 'groups', 'tips'].includes(t.split('-')[0]) ? t.split('-')[0] : 'rooms';
    $$('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.t === S.tab));
    const v = $('#view'); v.onclick = null; v.oninput = null; v.onchange = null;
    $('#sbar').hidden = true;
    ({ rooms: vRooms, compose: vCompose, posts: vPosts, groups: vGroups, tips: vTips })[S.tab]();
    if (S.tab !== 'tips' || t === 'tips') scrollTo(0, 0);
  }
  const updateSelN = () => { const n = $('#selN'); if (n) { n.textContent = S.sel.length; n.hidden = !S.sel.length; } };
  const roomById = (id) => S.boot.rooms.find((r) => r.id === id);
  const streetOnly = (a) => String(a || '').replace(/^\s*(số\s*)?\d[\w/\-.]*\s+/i, '').trim();
  const amenName = (id) => S.boot.amenities.find((a) => a.id === id)?.name || '';

  const defaultOutro = () => {
    const u = user(), st = S.boot.settings;
    const phone = u.phone || st.hotline;
    return [`📞 Liên hệ xem phòng: ${u.display_name || u.username}${phone ? ' – ' + phone + ' (Zalo)' : ''}`, st.post_signature, st.post_hashtags].filter(Boolean).join('\n');
  };
  function newDraft() { return { id: null, intro: HOOKS[0], body: '', outro: defaultOutro(), images: [], emoji: true, tone: 'friendly', platform: 'facebook' }; }
  function saveLocal() { try { localStorage.setItem(lsKey, JSON.stringify({ sel: S.sel, draft: S.draft })); } catch {} }
  function loadLocal() {
    try {
      const d = JSON.parse(localStorage.getItem(lsKey) || 'null');
      if (d) { S.sel = (d.sel || []).filter((id) => roomById(id)); S.draft = { ...newDraft(), ...(d.draft || {}) }; }
    } catch {}
    if (!S.draft) S.draft = newDraft();
  }
  function toggleRoom(id) {
    const i = S.sel.indexOf(id);
    if (i >= 0) { S.sel.splice(i, 1); const r = roomById(id); const fs = new Set((r?.images || []).map((x) => x.f)); S.draft.images = S.draft.images.filter((f) => !fs.has(f)); }
    else {
      if (S.sel.length >= 20) return toast('Mỗi bài tối đa 20 phòng', 'error');
      S.sel.push(id);
      const r = roomById(id); (r.images || []).slice(0, 3).forEach((x) => { if (!S.draft.images.includes(x.f) && S.draft.images.length < 30) S.draft.images.push(x.f); });
    }
    S.specs = ''; saveLocal(); updateSelN();
  }

  const FD = Finder.create({ cats: () => S.boot.categories, amens: () => S.boot.amenities });
  const { TIER_META, tierBadge, daysText, fmtDate } = Finder;
  const projOf = (name) => (name ? S.boot.projects.find((p) => p.name === name) : null);
  const SORTS = { tier: 'Ưu tiên theo cấp dự án', checked: 'Mới kiểm tra', price_asc: 'Giá thấp → cao', price_desc: 'Giá cao → thấp', area_desc: 'Diện tích lớn' };
  const zaloHref = (p) => 'https://zalo.me/' + String(p || '').replace(/\D/g, '').replace(/^84/, '0');
  const telHref = (p) => 'tel:' + String(p || '').replace(/[^\d+]/g, '');
  const daysAgo = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 864e5));
  const hasGeo = (r) => r.lat != null && r.lng != null && !r.geo_approx;
  let leafletP = null;
  const loadLeaflet = () => leafletP || (leafletP = new Promise((res, rej) => {
    if (window.L) return res(window.L);
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/shared/vendor/leaflet/leaflet.css'; document.head.appendChild(css);
    const sc = document.createElement('script'); sc.src = '/shared/vendor/leaflet/leaflet.js'; sc.onload = () => res(window.L); sc.onerror = () => { leafletP = null; rej(new Error('Không tải được bản đồ')); };
    document.head.appendChild(sc);
  }));
  const tiles = (L, map) => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);

  function vRooms() {
    document.title = 'Kho phòng – Sale';
    const B = S.boot, F = S.filter, rooms = B.rooms;
    const tiered = B.projects.filter((p) => p.tier !== 'maintain' && p.available + p.soon > 0);
    const v = $('#view');
    v.innerHTML = `
      <section class="s-hero"><div><h2>Chào ${esc(user().display_name || user().username)} 👋</h2><p>Gõ nhu cầu của khách để lọc · bấm <b>Chi tiết</b> để xem đủ thông tin, số chủ nhà, vị trí chính xác · chọn phòng → soạn bài → đăng hội nhóm.</p></div>
        <div class="kp"><div><b>${rooms.filter((r) => r.status === 'available').length}</b><small>Còn trống</small></div><div><b>${rooms.filter((r) => r.status === 'soon').length}</b><small>Sắp trống</small></div><div><b>${B.stats.today}</b><small>Bài đăng hôm nay</small></div></div></section>
      ${tiered.length ? `<section class="prio"><div class="prio-head"><h2>${icon('crown')} Dự án ưu tiên</h2><span class="muted">Ưu tiên tư vấn & đăng bài theo thứ tự này</span></div>
        <div class="prio-row">${tiered.map((p) => `<button class="prio-card t-${p.tier} ${F.proj.has(p.name) ? 'on' : ''}" data-pj="${esc(p.name)}" title="Lọc phòng của dự án này">
          <span class="pc-top">${tierBadge(p.tier)}${p.tier === 'exclusive' ? `<span class="pc-days ${p.days_left != null && p.days_left <= 7 ? 'ending' : ''}">${icon('clock')} ${daysText(p.days_left)}</span>` : ''}</span>
          <b class="pc-name">${esc(p.name)}</b>
          <span class="pc-rooms"><span><b>${p.available}</b> trống</span><span><b>${p.soon}</b> sắp trống</span>${p.tier === 'exclusive' && p.exclusive_until ? `<span class="muted">độc quyền đến ${fmtDate(p.exclusive_until)}</span>` : ''}</span>
          ${p.note ? `<span class="pc-note">${icon('info')} ${esc(p.note)}</span>` : ''}</button>`).join('')}</div></section>` : ''}
      <section class="qbox">
        <label class="qlabel" for="sq"><span class="ic">${icon('search')}</span> Khách cần gì?</label>
        <div class="qrow"><input id="sq" type="search" autocomplete="off" placeholder="VD: phòng trọ bình thạnh dưới 4tr máy lạnh 2 người, hoặc mã BT-001" value="${esc(F.q)}">
          <button class="btn btn-ghost" id="qClear" title="Xoá bộ lọc">${icon('x')}<span class="hide-sm">Xoá lọc</span></button></div>
        <p class="hint">Hiểu được: khu vực (q7, bình thạnh, BT), giá (dưới 5tr, 3-5tr, tầm 4tr), số người, m², loại phòng, tiện ích (máy lạnh, ban công, nuôi mèo…), dự án, mã phòng, free xe.</p>
        <div class="achips" id="achips"></div>
      </section>
      <details class="filters" id="fbox" ${F.open ? 'open' : ''}><summary>${icon('filter')} Bộ lọc chi tiết</summary><div class="fbody" id="fbody"></div></details>
      <div class="reshead"><h2 id="cnt"></h2><span class="spacer"></span>
        <label class="mini">Sắp xếp <select id="sortSel">${Object.entries(SORTS).map(([k, l]) => `<option value="${k}" ${k === F.sort ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <div class="seg" id="viewSeg"><button data-v="grid" class="${F.view === 'grid' ? 'on' : ''}" title="Dạng thẻ">${icon('grid')}</button><button data-v="map" class="${F.view === 'map' ? 'on' : ''}" title="Bản đồ (vị trí chính xác)">${icon('map')}</button></div>
        <span class="lockbadge">${LOCK} Chỉ xem · thông tin do Admin quản lý</span></div>
      <div id="results"></div><div id="near"></div>`;

    let map = null, layer = null, list = [];
    const draw = () => {
      const P = FD.parseQuery(F.q, rooms);
      const rm = F.removed;
      P.districts = P.districts.filter((x) => !rm.has('d:' + x)); P.projects = P.projects.filter((x) => !rm.has('p:' + x));
      P.cats = P.cats.filter((x) => !rm.has('c:' + x)); P.amen = P.amen.filter((x) => !rm.has('a:' + x)); P.keywords = P.keywords.filter((x) => !rm.has('k:' + x));
      P.codes = P.codes.filter((x) => !rm.has('m:' + x));
      ['pmin', 'pmax', 'people', 'area', 'bedrooms', 'freePark'].forEach((k) => { if (rm.has(k)) P[k] = k === 'freePark' ? false : 0; });
      const u = (a, s) => [...new Set([...a, ...s])], n = (x) => +String(x).replace(',', '.') || 0;
      const Fx = { codes: P.codes, districts: u(P.districts, F.dist), projects: u(P.projects, F.proj), cats: u(P.cats, F.cat), amen: u(P.amen, F.amen),
        keywords: P.keywords, freePark: P.freePark, bedrooms: P.bedrooms, area: P.area, pmin: Math.max(P.pmin, n(F.pmin) * 1e6),
        pmax: [P.pmax, n(F.pmax) * 1e6].filter(Boolean).reduce((a, b) => Math.min(a, b), Infinity), people: Math.max(P.people, n(F.people)) };
      const ch = [];
      P.codes.forEach((x) => ch.push(['m:' + x, 'Mã ' + x])); P.districts.forEach((x) => ch.push(['d:' + x, x])); P.projects.forEach((x) => ch.push(['p:' + x, 'Dự án ' + x]));
      P.cats.forEach((x) => ch.push(['c:' + x, FD.catName(x)]));
      if (P.pmin && P.pmax) { ch.push(['pmin', 'Từ ' + priceShort(P.pmin)]); ch.push(['pmax', 'Đến ' + priceShort(P.pmax)]); } else if (P.pmax) ch.push(['pmax', 'Dưới ' + priceShort(P.pmax)]); else if (P.pmin) ch.push(['pmin', 'Từ ' + priceShort(P.pmin)]);
      if (P.people) ch.push(['people', P.people + ' người']); if (P.area) ch.push(['area', 'Từ ' + P.area + 'm²']); if (P.bedrooms) ch.push(['bedrooms', P.bedrooms + ' phòng ngủ']);
      if (P.freePark) ch.push(['freePark', 'Free gửi xe']);
      P.amen.forEach((x) => ch.push(['a:' + x, FD.amenName(x)])); P.keywords.forEach((x) => ch.push(['k:' + x, '“' + x + '”']));
      $('#achips').innerHTML = ch.length ? '<span class="muted">Đang lọc:</span>' + ch.map(([k, l]) => `<span class="achip">${esc(l)}<button data-rm="${esc(k)}" aria-label="Bỏ">×</button></span>`).join('') : '';

      const pool = rooms.filter((r) => (F.status === 'open' || r.status === F.status) && (!F.tier.size || F.tier.has(r.tier || 'maintain')));
      const exact = [], near = [];
      for (const r of pool) { const m = FD.misses(r, Fx); if (m === null) continue; if (!m.length) exact.push(r); else if (m.length === 1) near.push([r, m[0]]); }
      const ck = (r) => new Date(r.checked_at || r.updated_at).getTime();
      const fns = { tier: (a, b) => a.tier_rank - b.tier_rank || (projOf(a.project)?.days_left ?? 1e9) - (projOf(b.project)?.days_left ?? 1e9) || (a.status === 'available' ? 0 : 1) - (b.status === 'available' ? 0 : 1) || ck(b) - ck(a),
        checked: (a, b) => ck(b) - ck(a), price_asc: (a, b) => a.price - b.price, price_desc: (a, b) => b.price - a.price, area_desc: (a, b) => b.area - a.area };
      list = exact.sort(fns[F.sort] || fns.tier);
      drawFilters(pool);
      $('#cnt').textContent = `${list.length} phòng phù hợp`;
      if (F.view === 'map') { $('#near').innerHTML = ''; return drawMap(); }
      $('#results').innerHTML = list.length ? `<div class="rgrid">${list.map((r) => card(r)).join('')}</div>`
        : `<div class="empty" style="box-shadow:none;border:1px dashed var(--line)"><div class="ic tone-0">${icon('search')}</div><h3>Không có phòng khớp hoàn toàn</h3><p>Thử bỏ bớt tiêu chí (bấm × trên chip) hoặc xem các phòng gần khớp bên dưới.</p></div>`;
      const nearSorted = near.sort((a, b) => a[0].tier_rank - b[0].tier_rank).slice(0, 12);
      $('#near').innerHTML = nearSorted.length && list.length < 8 ? `<div class="reshead" style="margin:8px 0 10px"><h2>Gần khớp</h2><span class="muted">Lệch 1 tiêu chí – có thể gợi ý thêm cho khách</span></div>
        <div class="rgrid">${nearSorted.map(([r, why]) => card(r, why)).join('')}</div>` : '';
      drawBar();
    };

    function drawFilters(pool) {
      const cnt = (fn) => { const m = new Map(); pool.forEach((r) => { const k = fn(r); if (k !== '' && k != null) m.set(k, (m.get(k) || 0) + 1); }); return m; };
      const dC = cnt((r) => r.district), pC = cnt((r) => r.project), cC = cnt((r) => r.category_id);
      const aC = new Map(); pool.forEach((r) => (r.amenities || []).forEach((a) => aC.set(a, (aC.get(a) || 0) + 1)));
      const tC = new Map(); rooms.forEach((r) => { const t = r.tier || 'maintain'; tC.set(t, (tC.get(t) || 0) + 1); });
      const chips = (set, entries, key, label) => entries.map(([val, c]) => `<button class="chip ${set.has(val) ? 'on' : ''}" aria-pressed="${set.has(val)}" data-f="${key}" data-v="${esc(val)}">${label(val)} <span class="n">${c}</span></button>`).join('');
      const sortE = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]);
      const projE = [...pC.entries()].sort((a, b) => (projOf(a[0])?.rank || 4) - (projOf(b[0])?.rank || 4) || b[1] - a[1]);
      $('#fbody').innerHTML = `
        <div class="frow"><span class="flabel">Tình trạng</span><div class="inline"><div class="seg" id="stSeg">${[['open', 'Còn & sắp trống'], ['available', 'Còn trống'], ['soon', 'Sắp trống']].map(([k, l]) => `<button data-st="${k}" class="${F.status === k ? 'on' : ''}">${l}</button>`).join('')}</div>
          <label class="mini">Giá từ <input id="fpmin" inputmode="decimal" placeholder="tr" value="${esc(F.pmin)}"> đến <input id="fpmax" inputmode="decimal" placeholder="tr" value="${esc(F.pmax)}"> triệu</label>
          <label class="mini">Số người <input id="fpeople" inputmode="numeric" value="${esc(F.people)}" style="width:52px"></label></div></div>
        <div class="frow"><span class="flabel">Cấp dự án</span><div class="inline" style="gap:6px">${chips(F.tier, Object.keys(TIER_META).filter((k) => tC.has(k)).map((k) => [k, tC.get(k)]), 'tier', (k) => `${icon(TIER_META[k].icon)} ${esc(TIER_META[k].label)}`)}</div></div>
        <div class="frow"><span class="flabel">Khu vực</span><div class="inline" style="gap:6px">${chips(F.dist, sortE(dC), 'dist', esc) || '<span class="muted">—</span>'}</div></div>
        ${pC.size ? `<div class="frow"><span class="flabel">Dự án</span><div class="inline" style="gap:6px">${chips(F.proj, projE, 'proj', (p) => { const t = projOf(p)?.tier; return (t && t !== 'maintain' ? icon(TIER_META[t].icon) + ' ' : '') + esc(p); })}</div></div>` : ''}
        <div class="frow"><span class="flabel">Loại phòng</span><div class="inline" style="gap:6px">${chips(F.cat, sortE(cC), 'cat', (id) => esc(FD.catName(id)))}</div></div>
        <div class="frow"><span class="flabel">Tiện ích</span><div class="inline" style="gap:6px">${chips(F.amen, B.amenities.filter((a) => aC.has(a.id)).map((a) => [a.id, aC.get(a.id)]), 'amen', (id) => esc(FD.amenName(id)))}</div></div>`;
    }

    const card = (r, why) => {
      const on = S.sel.includes(r.id);
      const am = (r.amenities || []).map(amenName).filter(Boolean);
      const pj = projOf(r.project);
      const t = r.tier && r.tier !== 'maintain' ? r.tier : '';
      return `<article class="rcard ${on ? 'added' : ''} ${t ? 'tier-' + t : ''}" data-id="${r.id}">
        <div class="rthumb" style="--hue:${(r.id * 47) % 360}" data-detail>${r.cover ? `<img src="${esc(r.cover.thumb)}" alt="" loading="lazy">` : esc(r.code)}
          ${t ? `<span class="tier-on-thumb">${tierBadge(t)}</span>` : ''}
          ${r.image_count ? `<span class="count">${icon('image')} ${r.image_count} ảnh</span>` : ''}${(r.videos || []).length ? `<span class="vcount">${icon('play')} Video</span>` : ''}</div>
        ${t === 'exclusive' && pj ? `<div class="xstrip ${pj.days_left != null && pj.days_left <= 7 ? 'ending' : ''}">${icon('clock')} <span>${daysText(pj.days_left)} độc quyền · dự án còn ${pj.available} trống, ${pj.soon} sắp trống</span></div>` : ''}
        <div class="rbody">
          <div class="row1"><span class="pill ${r.status === 'soon' ? 'warn' : 'ok'}">${r.status === 'soon' ? 'Sắp trống' + (r.available_from ? ' ' + r.available_from.split('-').reverse().slice(0, 2).join('/') : '') : 'Còn trống'}</span></div>
          ${D.roomHead(r, 'data-detail')}
          <div class="nums"><span class="rprice">${priceShort(r.price)}</span><span>· ${r.area}m²</span>${r.max_people ? `<span>· ${r.max_people} người</span>` : ''}${r.bedrooms > 1 ? `<span>· ${r.bedrooms}PN</span>` : ''}</div>
          ${am.length ? `<div class="tags">${am.slice(0, 4).map((a) => `<span class="tag">${esc(a)}</span>`).join('')}${am.length > 4 ? `<span class="tag">+${am.length - 4}</span>` : ''}</div>` : ''}
          ${why ? `<div class="note" style="padding:5px 9px;font-size:.78rem">${icon('info')} Lệch: ${esc(why)}</div>` : ''}
          <div class="meta">${r.commission ? `<span class="hh">${icon('money')} HH ${esc(r.commission)}</span>` : ''}${r.project ? `<span>${icon('building')} ${esc(r.project)}</span>` : ''}
            ${r.owner_phone ? `<a href="${telHref(r.owner_phone)}" class="own" title="Gọi chủ nhà">${icon('phone')} ${esc(r.owner_name || 'Chủ nhà')}</a>` : ''}</div>
        </div>
        <div class="ract"><button class="btn btn-ghost btn-sm" data-detail>${icon('eye')} Chi tiết</button><button class="btn btn-ghost btn-sm btn-icon" data-gal title="Xem ảnh">${icon('image')}</button><span class="spacer"></span>
          <button class="btn btn-sm ${on ? 'btn-accent' : 'btn-primary'}" data-add>${on ? icon('check') + ' Đã thêm' : icon('plus') + ' Thêm vào bài'}</button></div></article>`;
    };

    async function drawMap() {
      const box = $('#results');
      if (!$('#smap')) box.innerHTML = `<div class="smap-wrap"><div id="smap" class="smap"></div><p class="muted smap-note">${icon('pin')} Vị trí <b>chính xác</b> do Admin ghim – chỉ dùng nội bộ, không gửi cho khách. Phòng chưa ghim vị trí sẽ không hiện trên bản đồ.</p></div>`;
      let L;
      try { L = await loadLeaflet(); } catch (e) { box.innerHTML = `<div class="box">${icon('alert')} ${esc(e.message)}</div>`; return; }
      if (F.view !== 'map' || !$('#smap')) return;
      if (!map || map.getContainer() !== $('#smap')) {
        map = L.map('smap', { scrollWheelZoom: true }).setView([10.78, 106.69], 12); tiles(L, map); layer = L.layerGroup().addTo(map);
      }
      layer.clearLayers();
      const pts = list.filter(hasGeo);
      for (const r of pts) {
        const ic = L.divIcon({ className: '', html: `<span class="price-pin st-${r.status} ${r.tier && r.tier !== 'maintain' ? 'pt-' + r.tier : ''}">${r.tier === 'exclusive' ? '👑 ' : ''}${priceShort(r.price)}</span>`, iconSize: null, iconAnchor: [0, 0] });
        L.marker([r.lat, r.lng], { icon: ic, title: r.code + ' – ' + (r.address || r.title), riseOnHover: true, zIndexOffset: (5 - (r.tier_rank || 4)) * 100 })
          .bindPopup(`<div class="spop"><b>${esc(r.code)}</b> ${tierBadge(r.tier, { short: true })}<br><b>${esc(r.address || '')}</b><br><small>${esc(r.title)}</small><br><small>${priceShort(r.price)} · ${r.area}m² · ${esc(r.district || '')}</small><br><button class="btn btn-primary btn-sm" data-pop="${r.id}">${icon('eye')} Chi tiết</button></div>`).addTo(layer);
      }
      setTimeout(() => { map.invalidateSize(); if (pts.length) map.fitBounds(L.latLngBounds(pts.map((r) => [r.lat, r.lng])).pad(0.15), { maxZoom: 16 }); }, 30);
      $('#cnt').textContent = `${list.length} phòng phù hợp · ${pts.length} có vị trí trên bản đồ`;
      drawBar();
    }

    const drawBar = () => {
      const bar = $('#sbar'); bar.hidden = !S.sel.length;
      bar.innerHTML = `<span>Đã chọn <b>${S.sel.length}</b> phòng</span><button class="btn btn-ghost btn-sm" data-clear>Bỏ chọn</button><a class="btn btn-accent btn-sm" href="#compose">${icon('edit')} Soạn bài</a>`;
      bar.onclick = (e) => { if (e.target.closest('[data-clear]')) { S.sel = []; S.draft.images = []; S.specs = ''; saveLocal(); updateSelN(); draw(); } };
    };
    const num = (s) => String(s).replace(/[^\d.,]/g, '');
    $('#sq').oninput = debounce((e) => { F.q = e.target.value; F.removed.clear(); draw(); }, 120);
    $('#qClear').onclick = () => { Object.assign(F, { q: '', pmin: '', pmax: '', people: '', status: 'open' }); ['removed', 'dist', 'proj', 'cat', 'amen', 'tier'].forEach((k) => F[k].clear()); $('#sq').value = ''; $$('.prio-card').forEach((x) => x.classList.remove('on')); draw(); };
    $('#fbox').ontoggle = (e) => { F.open = e.target.open; };
    $('#sortSel').onchange = (e) => { F.sort = e.target.value; draw(); };
    v.oninput = debounce((e) => {
      const id = e.target.id; if (!['fpmin', 'fpmax', 'fpeople'].includes(id)) return;
      F[{ fpmin: 'pmin', fpmax: 'pmax', fpeople: 'people' }[id]] = num(e.target.value);
      const pos = e.target.selectionStart; draw(); const el = $('#' + id); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch {} }
    }, 300);
    v.onclick = (e) => {
      const t = e.target;
      const rmb = t.closest('[data-rm]'); if (rmb) { F.removed.add(rmb.dataset.rm); return draw(); }
      const st = t.closest('[data-st]'); if (st) { F.status = st.dataset.st; return draw(); }
      const vs = t.closest('[data-v]'); if (vs && vs.closest('#viewSeg')) { F.view = vs.dataset.v; $$('#viewSeg button').forEach((b) => b.classList.toggle('on', b === vs)); if (F.view === 'grid') { map = null; $('#results').innerHTML = ''; } return draw(); }
      const fc = t.closest('[data-f]');
      if (fc) { const k = fc.dataset.f, set = F[k], val = ['cat', 'amen'].includes(k) ? +fc.dataset.v : fc.dataset.v; set.has(val) ? set.delete(val) : set.add(val); if (k === 'proj') $$('.prio-card').forEach((x) => x.classList.toggle('on', F.proj.has(x.dataset.pj))); return draw(); }
      const pj = t.closest('[data-pj]');
      if (pj) { const n = pj.dataset.pj; F.proj.has(n) ? F.proj.delete(n) : F.proj.add(n); pj.classList.toggle('on', F.proj.has(n)); draw(); $('#achips').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      const pop = t.closest('[data-pop]'); if (pop) return roomDetail(roomById(+pop.dataset.pop), draw);
      const c = t.closest('[data-id]'); if (!c) return; const r = roomById(+c.dataset.id);
      if (t.closest('[data-add]')) { toggleRoom(r.id); draw(); }
      else if (t.closest('[data-gal]')) gallery(r.images || [], 0, r);
      else if (t.closest('[data-detail]')) roomDetail(r, draw);
    };
    draw();
    if (F.q && innerWidth > 700) { const q = $('#sq'); q.focus(); q.selectionStart = q.selectionEnd = q.value.length; }
  }

  function roomDetail(r, onChange) {
    if (!r) return;
    const pj = projOf(r.project);
    const t = r.tier && r.tier !== 'maintain' ? r.tier : '';
    const imgs = r.images || [];
    const amen = S.boot.amenities.filter((a) => (r.amenities || []).includes(a.id));
    const fullAddr = [r.address, r.ward, r.district, r.city].filter(Boolean).join(', ');
    const geo = hasGeo(r);
    const dir = geo ? `https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddr)}`;
    const row = (k, val) => (val || val === 0 ? `<tr><td>${k}</td><td>${esc(String(val))}</td></tr>` : '');
    const on = () => S.sel.includes(r.id);
    const m = modal(`<div class="rd">
      <div class="rd-head">
        <div><div class="rd-tags"><span class="pill ${r.status === 'soon' ? 'warn' : 'ok'}">${r.status === 'soon' ? 'Sắp trống' + (r.available_from ? ' từ ' + fmtDate(r.available_from) : '') : 'Còn trống'}</span>${t ? tierBadge(t) : ''}<span class="lockbadge">${LOCK} Chỉ xem</span></div>
          <h2 class="rhead"><span class="code">${esc(r.code)}</span> <span class="rh-addr">${esc(r.address || fullAddr)}</span></h2>${r.address ? `<p class="muted">${icon('pin')} ${esc([r.ward, r.district, r.city].filter(Boolean).join(', '))}</p>` : ''}${r.title ? `<p class="rfeat">${icon('sparkle')}<span>${esc(r.title)}</span></p>` : ''}</div>
        <button class="btn btn-ghost btn-icon" data-close aria-label="Đóng">${icon('x')}</button></div>
      ${t === 'exclusive' && pj ? `<div class="xstrip big ${pj.days_left != null && pj.days_left <= 7 ? 'ending' : ''}">${icon('crown')}<span>Dự án độc quyền <b>${esc(pj.name)}</b> · ${daysText(pj.days_left)}${pj.exclusive_until ? ' (đến ' + fmtDate(pj.exclusive_until) + ')' : ''} · còn <b>${pj.available}</b> phòng trống, <b>${pj.soon}</b> sắp trống</span></div>` : ''}
      ${imgs.length ? `<div class="rd-gal">${imgs.slice(0, 8).map((im, i) => `<button data-i="${i}" aria-label="Ảnh ${i + 1}"><img src="${esc(im.thumb)}" alt="" loading="lazy">${i === 7 && imgs.length > 8 ? `<span>+${imgs.length - 8}</span>` : ''}</button>`).join('')}</div>` : ''}
      <div class="rd-cols">
        <div class="rd-main">
          <div class="rd-price"><b>${priceShort(r.price)}</b><span>/tháng</span>${r.deposit ? `<em>Cọc ${priceShort(r.deposit)}</em>` : ''}</div>
          <div class="rd-facts"><span>${icon('area')} ${r.area}m²</span>${r.max_people ? `<span>${icon('users')} Tối đa ${r.max_people} người</span>` : ''}<span>${icon('bed')} ${r.bedrooms || 1} PN · ${r.bathrooms || 1} WC</span>${r.floor ? `<span>${icon('building')} Tầng ${esc(r.floor)}</span>` : ''}${r.category ? `<span>${icon('home')} ${esc(r.category)}</span>` : ''}</div>
          <h4>Chi phí hằng tháng</h4>
          <table class="rd-table"><tbody>${row('Điện', r.electricity_price)}${row('Nước', r.water_price)}${row('Internet', r.internet_fee)}${row('Dịch vụ', r.service_fee)}${row('Gửi xe', r.parking_fee)}${row('Dọn vào từ', r.available_from ? fmtDate(r.available_from) : '')}</tbody></table>
          ${amen.length ? `<h4>Tiện ích</h4><div class="rd-amen">${amen.map((a) => `<span>${icon(a.icon || 'check')} ${esc(a.name)}</span>`).join('')}</div>` : ''}
          ${r.highlights ? `<h4>Điểm nổi bật</h4><p>${esc(r.highlights)}</p>` : ''}
          ${r.description ? `<h4>Mô tả</h4><div class="rd-desc">${esc(r.description)}</div>` : ''}
        </div>
        <aside class="rd-side">
          <div class="rd-box own"><h4>${icon('user')} Chủ nhà</h4>
            ${r.owner_name || r.owner_phone ? `<p class="rd-owner"><b>${esc(r.owner_name || 'Chưa có tên')}</b>${r.owner_phone ? `<span>${esc(r.owner_phone)}</span>` : ''}</p>
            ${r.owner_phone ? `<div class="rd-act"><a class="btn btn-primary btn-sm" href="${telHref(r.owner_phone)}">${icon('phone')} Gọi</a><a class="btn btn-sm" href="${zaloHref(r.owner_phone)}" target="_blank" rel="noopener">${icon('chat')} Zalo</a><button class="btn btn-sm btn-ghost" data-cp="${esc(r.owner_phone)}">${icon('copy')} Chép số</button></div>` : ''}` : '<p class="muted">Admin chưa nhập thông tin chủ nhà.</p>'}
            <p class="muted rd-small">${icon('clock')} Kiểm tra với chủ ${daysAgo(r.checked_at) ? daysAgo(r.checked_at) + ' ngày trước' : 'hôm nay'}</p></div>
          ${r.commission || r.note || pj?.note || r.album_url ? `<div class="rd-box"><h4>${icon('money')} Thông tin nội bộ</h4>
            ${r.commission ? `<p><span class="muted">Hoa hồng:</span> <b class="hh">${esc(r.commission)}</b></p>` : ''}
            ${r.project ? `<p><span class="muted">Dự án:</span> <b>${esc(r.project)}</b> ${t ? tierBadge(t, { short: true }) : ''}</p>` : ''}
            ${pj?.note ? `<p class="rd-note">${icon('info')} ${esc(pj.note)}</p>` : ''}
            ${r.note ? `<p class="rd-note">${icon('edit')} ${esc(r.note)}</p>` : ''}
            ${r.album_url ? `<a class="btn btn-sm btn-ghost" href="${esc(r.album_url)}" target="_blank" rel="noopener">${icon('external')} Album ảnh gốc</a>` : ''}</div>` : ''}
          ${(r.videos || []).length ? `<div class="rd-box"><h4>${icon('play')} Video phòng (${r.videos.length})</h4>
            ${r.videos.map((v) => `<div class="rd-vid"><a href="${esc(v.url)}" target="_blank" rel="noopener">${icon('play')} ${esc(v.label)}</a><button class="btn btn-ghost btn-sm" data-cp="${esc(v.url)}">${icon('copy')} Chép link</button></div>`).join('')}
            <p class="muted rd-small">Gửi link video cho khách qua Zalo/Messenger để khách xem trước khi đi xem phòng.</p></div>` : ''}
          <div class="rd-box"><h4>${icon('map')} Vị trí chính xác</h4>
            ${geo ? '<div class="rd-map" id="rdMap"></div>' : '<p class="muted">Admin chưa ghim vị trí trên bản đồ – dùng địa chỉ để tìm đường.</p>'}
            <p class="rd-small">${esc(fullAddr)}</p>
            <div class="rd-act"><a class="btn btn-sm btn-primary" href="${esc(dir)}" target="_blank" rel="noopener">${icon('send')} Chỉ đường</a>${geo ? `<button class="btn btn-sm btn-ghost" data-cp="${r.lat},${r.lng}">${icon('copy')} Chép toạ độ</button>` : ''}<button class="btn btn-sm btn-ghost" data-cp="${esc(fullAddr)}">${icon('copy')} Chép địa chỉ</button></div>
            <p class="muted rd-small">${icon('alert')} Vị trí thật chỉ dùng nội bộ. Trang khách chỉ hiện vị trí tương đối (lệch 50–100m).</p></div>
        </aside>
      </div>
      <div class="rd-foot"><button class="btn btn-ghost btn-sm" data-specs>${icon('copy')} Chép thông số gửi khách</button><span class="spacer"></span>
        <button class="btn btn-sm ${on() ? 'btn-accent' : 'btn-primary'}" data-add>${on() ? icon('check') + ' Đã thêm vào bài' : icon('plus') + ' Thêm vào bài'}</button></div>
    </div>`, 'wide rd-modal');
    m.addEventListener('click', async (e) => {
      const g = e.target.closest('[data-i]'); if (g) return gallery(imgs, +g.dataset.i, r);
      const cp = e.target.closest('[data-cp]'); if (cp) { await copyText(cp.dataset.cp); return toast('Đã sao chép', 'success'); }
      if (e.target.closest('[data-specs]')) {
        try { const x = await call('/api/sale/specs', { method: 'POST', body: { listing_ids: [r.id], emoji: true } }); await copyText(x.specs); toast('Đã chép thông số – dán vào Zalo/Messenger cho khách', 'success'); } catch (err) { toast(err.message, 'error'); }
        return;
      }
      const ad = e.target.closest('[data-add]');
      if (ad) { toggleRoom(r.id); ad.className = `btn btn-sm ${on() ? 'btn-accent' : 'btn-primary'}`; ad.innerHTML = on() ? icon('check') + ' Đã thêm vào bài' : icon('plus') + ' Thêm vào bài'; onChange?.(); }
    });
    if (geo) loadLeaflet().then((L) => {
      const el = $('#rdMap', m); if (!el) return;
      const mp = L.map(el, { scrollWheelZoom: false }).setView([r.lat, r.lng], 17); tiles(L, mp);
      L.marker([r.lat, r.lng], { title: r.code }).addTo(mp).bindPopup(`<b>${esc(r.code)}</b><br>${esc(r.address || '')}`);
      setTimeout(() => mp.invalidateSize(), 50);
    }).catch(() => { const el = $('#rdMap', m); if (el) el.outerHTML = `<p class="muted">Không tải được bản đồ.</p>`; });
  }

  async function vCompose() {
    document.title = 'Soạn bài – Sale';
    const v = $('#view');
    if (!S.sel.length) {
      v.innerHTML = `<div class="empty"><div class="ic tone-1">${icon('edit')}</div><h3>Chưa chọn phòng nào</h3><p>Vào <b>Kho phòng</b>, bấm “Thêm vào bài” trên các phòng muốn đăng.</p><a class="btn btn-primary" href="#rooms">${icon('grid')} Mở kho phòng</a></div>`;
      return;
    }
    const D0 = S.draft;
    const rooms = S.sel.map(roomById).filter(Boolean);
    v.innerHTML = `<div class="compose">
      <div style="display:flex;flex-direction:column;gap:14px">
        <div class="box"><div class="box-head"><h3>${icon('home')} Phòng trong bài (${rooms.length})</h3><a class="btn btn-ghost btn-sm" href="#rooms">${icon('plus')} Thêm phòng</a></div>
          <div class="sel-rooms">${rooms.map((r) => `<span>${esc(r.code)} · ${priceShort(r.price)}<button data-unsel="${r.id}" title="Bỏ khỏi bài">×</button></span>`).join('')}</div>
          ${D0.id ? `<p class="hint2" style="margin:10px 0 0">Đang sửa bài đã lưu #${D0.id}. <a href="#" data-new style="color:var(--primary)">Soạn bài mới</a></p>` : ''}</div>

        <div class="box ai-box">
          <div class="box-head" style="margin-bottom:8px"><h3>${icon('sparkle')} Trợ lý soạn bài</h3>
            <span class="muted" style="font-size:.78rem">${S.boot.ai ? `AI học giọng văn từ ${S.boot.samples} bài mẫu của công ty` : 'Chưa bật AI – dùng mẫu soạn sẵn'}</span></div>
          <div class="ai-row">
            <label class="field"><span>Đăng lên</span><select class="input" id="aiPf">${PLATFORMS.map(([k, l]) => `<option value="${k}" ${D0.platform === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
            <label class="field"><span>Giọng văn</span><select class="input" id="aiTone">${TONES.map(([k, l]) => `<option value="${k}" ${D0.tone === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          </div>
          <label class="field" style="margin:8px 0 0"><span>Yêu cầu thêm cho AI (không bắt buộc)</span><input class="input" id="aiIns" maxlength="500" placeholder="VD: nhấn mạnh gần trường ĐH, viết vui hơn, ngắn thôi…" ${S.boot.ai ? '' : 'disabled'}></label>
          <div class="ai-actions">
            <button type="button" class="btn btn-primary" id="aiGo" ${S.boot.ai ? '' : 'disabled title="Quản trị viên chưa cài khoá AI"'}>${icon('sparkle')} Viết bằng AI</button>
            <button type="button" class="btn btn-soft" id="tplGo">${icon('zap')} Soạn nhanh theo mẫu</button>
            <button type="button" class="btn btn-ghost btn-sm" id="undoGo" hidden>↶ Hoàn tác</button>
          </div>
          <p class="ai-note" id="aiNote">Bấm nhiều lần để có phiên bản khác – mỗi nhóm nên đăng một phiên bản riêng để tránh bị Facebook coi là spam.</p>
        </div>

        <div class="box">
          <div class="part-label">① Mở bài <span class="tag2">Sale được sửa</span></div>
          <textarea class="edit-ta" id="intro" maxlength="3000" placeholder="Câu mở đầu thu hút, VD: 🔥 PHÒNG ĐẸP VỪA TRỐNG…">${esc(D0.intro)}</textarea>
          <p class="warn-line" id="w-intro"></p>
          <div class="sugg">${HOOKS.map((h) => `<button type="button" data-hook="${esc(h)}">${esc(h)}</button>`).join('')}</div>

          <div class="part-label" style="margin-top:16px">② Thân bài – mô tả <span class="tag2">Sale được sửa</span></div>
          <textarea class="edit-ta" id="body" maxlength="3000" placeholder="Cảm nhận về phòng, vị trí thuận tiện, tiện ích nổi bật, hợp với ai… (không ghi giá, diện tích – đã có trong khung thông số bên dưới)">${esc(D0.body || '')}</textarea>
          <p class="warn-line" id="w-body"></p>
          <div class="part-label" style="margin-top:10px">Thân bài – thông số phòng <span class="tag2 lock">${LOCK} Khoá – lấy từ dữ liệu Admin</span>
            <label class="mini" style="margin-left:auto"><input type="checkbox" id="emoji" ${D0.emoji ? 'checked' : ''} style="width:auto"> Biểu tượng</label></div>
          <div class="locked" id="specs" title="Phần này do hệ thống tạo từ dữ liệu phòng của Admin, sale không sửa được">Đang tải…</div>
          <p class="hint2" style="margin:6px 0 0">Giá, diện tích, chi phí, tiện ích luôn đúng theo dữ liệu công ty. Thấy sai? Báo quản trị viên sửa – bài sẽ tự cập nhật.</p>

          <div class="part-label" style="margin-top:16px">③ Kết bài <span class="tag2">Sale được sửa</span><button type="button" class="btn btn-ghost btn-sm" id="resetOutro" style="margin-left:auto">Khôi phục mặc định</button></div>
          <textarea class="edit-ta" id="outro" maxlength="3000" placeholder="Liên hệ, lời kêu gọi, hashtag…">${esc(D0.outro)}</textarea>
          <p class="warn-line" id="w-outro"></p>
        </div>

        <div class="box"><div class="box-head"><h3>${icon('image')} Ảnh đăng kèm <span class="muted" id="imgN" style="font-weight:500"></span></h3>
          <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" id="imgAll">Chọn tất cả</button><button class="btn btn-ghost btn-sm" id="imgNone">Bỏ chọn</button><button class="btn btn-soft btn-sm" id="imgDl">${icon('download')} Tải ảnh đã chọn</button></div></div>
          <p class="hint2" style="margin-top:-6px">Chỉ dùng ảnh công ty đã tải lên. Bấm vào ảnh để chọn / bỏ – số trên ảnh là thứ tự đăng. Nên chọn 6–10 ảnh đẹp nhất (Facebook tối đa ~30 ảnh).</p>
          <div id="imgBox"></div></div>
      </div>

      <div class="side">
        <div class="box" style="padding:14px"><h3 style="margin-bottom:10px">${icon('eye')} Xem trước bài đăng</h3>
          <div class="fbprev"><div class="h"><span class="av">${esc((user().display_name || 'S').trim().charAt(0).toUpperCase())}</span><div><b>${esc(user().display_name || user().username)}</b><small>Đăng trong hội nhóm · 🌐</small></div></div>
            <div class="t" id="pv"></div><div class="col" id="pvImg"></div></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px">
            <button class="btn btn-ghost" id="saveBtn">${icon('check')} Lưu bài</button><button class="btn btn-primary" id="copyBtn">${icon('copy')} Sao chép nội dung</button></div>
        </div>
        ${S.boot.tips.pinned.length ? `<div class="box tip-side" style="padding:14px"><h3 style="margin-bottom:8px">${icon('bulb')} Nhớ trước khi đăng</h3>
          ${S.boot.tips.pinned.map((t) => `<a href="#tips-${t.id}"><span class="pill">${esc(t.platform)}</span> ${esc(t.title)}</a>`).join('')}</div>` : ''}
        <div class="box" style="padding:14px"><h3 style="margin-bottom:4px">${icon('share')} Đăng vào hội nhóm</h3>
          <p class="hint2" style="margin:0 0 10px">Bấm “Đăng” → nội dung được sao chép, nhóm mở ở tab mới → dán bài, thêm ảnh, đăng → quay lại xác nhận.</p>
          <div class="glist" id="glist"></div></div>
      </div></div>`;

    const content = () => [S.draft.intro, S.draft.body, S.specs, S.draft.outro].map((x) => String(x || '').trim()).filter(Boolean).join('\n\n');
    const loadSpecs = async () => {
      try { const r = await call('/api/sale/specs', { method: 'POST', body: { listing_ids: S.sel, emoji: S.draft.emoji } }); S.specs = r.specs; } catch (e) { S.specs = ''; toast(e.message, 'error'); }
      $('#specs').textContent = S.specs || '(Không có phòng hợp lệ – phòng có thể đã được cho thuê)';
      drawPreview();
    };
    const check = (k) => {
      const bad = SPEC_RE.test(S.draft[k]);
      $('#' + k).classList.toggle('bad', bad);
      $('#w-' + k).textContent = bad ? '⚠ Không ghi giá, diện tích, số người… ở đây – thông số đã có trong khung khoá của thân bài.' : '';
      return !bad;
    };
    const drawPreview = () => {
      $('#pv').textContent = content();
      const imgs = S.draft.images.slice(0, 4);
      const more = S.draft.images.length - 4;
      $('#pvImg').innerHTML = imgs.map((f, i) => `<div class="${i === 3 && more > 0 ? 'more' : ''}" data-more="+${more}"><img src="/uploads/${esc(thumbOf(f))}" alt=""></div>`).join('');
      $('#imgN').textContent = `(${S.draft.images.length} ảnh đã chọn)`;
    };
    const thumbOf = (f) => { for (const r of rooms) { const x = (r.images || []).find((i) => i.f === f); if (x) return x.t || x.f; } return f; };
    const drawImgs = () => {
      $('#imgBox').innerHTML = rooms.map((r) => `<div class="img-room"><span class="code">${esc(r.code)}</span> ${esc(r.address || r.title)}</div>
        ${(r.images || []).length ? `<div class="imgs">${r.images.map((im) => { const n = S.draft.images.indexOf(im.f); return `<button type="button" class="im ${n >= 0 ? 'on' : ''}" data-img="${esc(im.f)}" data-room="${r.id}"><img src="${esc(im.thumb)}" alt="" loading="lazy"><span class="no">${n >= 0 ? n + 1 : ''}</span><span class="zoom" data-zoom>${icon('search')}</span></button>`; }).join('')}</div>` : '<p class="muted">Phòng này chưa có ảnh.</p>'}`).join('');
      drawPreview();
    };
    const drawGroups = () => {
      const gs = S.boot.groups;
      const posted = new Set((S.draft.shares || []).map((x) => x.group_id));
      $('#glist').innerHTML = gs.length ? gs.map((g) => `<div class="gitem ${posted.has(g.id) ? 'posted' : ''}" data-g="${g.id}"><span class="gi">f</span>
          <div class="gt"><b title="${esc(g.name)}">${esc(g.name)}</b><small>${esc([g.area, g.members && g.members + ' thành viên'].filter(Boolean).join(' · ') || 'Hội nhóm cho thuê')}</small>
            ${posted.has(g.id) ? '<small class="done">✓ Bài này đã đăng vào nhóm</small>' : g.today ? `<small>Hôm nay công ty đã có ${g.today} bài trong nhóm</small>` : ''}
            ${g.note ? `<small style="color:var(--warn)">⚑ ${esc(g.note)}</small>` : ''}</div>
          <button class="btn btn-sm ${posted.has(g.id) ? 'btn-ghost' : 'btn-primary'}" data-post>${posted.has(g.id) ? 'Đăng lại' : 'Đăng'}</button></div>`).join('')
        : '<p class="muted">Quản trị viên chưa thêm hội nhóm nào. Bạn vẫn có thể “Sao chép nội dung” và tự đăng.</p>';
    };
    const persist = debounce(saveLocal, 300);
    for (const k of PARTS) $('#' + k).oninput = (e) => { S.draft[k] = e.target.value; check(k); drawPreview(); persist(); };
    $('#aiPf').onchange = (e) => { S.draft.platform = e.target.value; saveLocal(); };
    $('#aiTone').onchange = (e) => { S.draft.tone = e.target.value; saveLocal(); };
    const fill = (vals) => { for (const k of PARTS) { S.draft[k] = vals[k] || ''; $('#' + k).value = S.draft[k]; check(k); } drawPreview(); saveLocal(); };
    let undo = null;
    const compose = async (mode, btn) => {
      const old = btn.innerHTML; btn.disabled = true; btn.innerHTML = mode === 'ai' ? '<span class="spin"></span> AI đang viết…' : '<span class="spin"></span> Đang soạn…';
      try {
        const prev = Object.fromEntries(PARTS.map((k) => [k, S.draft[k]]));
        const r = await call('/api/sale/compose', { method: 'POST', body: { listing_ids: S.sel, mode, tone: S.draft.tone, platform: S.draft.platform, emoji: S.draft.emoji, instruction: $('#aiIns').value.trim(), previous: prev } });
        undo = prev; $('#undoGo').hidden = false; fill(r);
        $('#aiNote').innerHTML = (r.note ? `💡 ${esc(r.note)}` : 'Đã soạn xong – đọc lại, sửa cho tự nhiên rồi đăng.') + (r.removed ? ` <span class="muted">(Đã tự bỏ ${r.removed} câu có ghi thông số.)</span>` : '');
        toast(mode === 'ai' ? 'AI đã viết xong bài – kiểm tra lại trước khi đăng' : 'Đã soạn theo mẫu', 'success');
      } catch (e) { toast(e.message, 'error'); } finally { btn.disabled = false; btn.innerHTML = old; }
    };
    $('#aiGo').onclick = (e) => compose('ai', e.currentTarget);
    $('#tplGo').onclick = (e) => compose('template', e.currentTarget);
    $('#undoGo').onclick = () => { if (undo) { fill(undo); undo = null; $('#undoGo').hidden = true; toast('Đã khôi phục nội dung trước đó'); } };
    $('#emoji').onchange = (e) => { S.draft.emoji = e.target.checked; saveLocal(); loadSpecs(); };
    $('#resetOutro').onclick = () => { S.draft.outro = defaultOutro(); $('#outro').value = S.draft.outro; check('outro'); drawPreview(); saveLocal(); };
    $('#imgAll').onclick = () => { S.draft.images = rooms.flatMap((r) => (r.images || []).map((i) => i.f)).slice(0, 30); saveLocal(); drawImgs(); };
    $('#imgNone').onclick = () => { S.draft.images = []; saveLocal(); drawImgs(); };
    $('#imgDl').onclick = () => downloadImages(S.draft.images);
    $('#copyBtn').onclick = () => { if (PARTS.map(check).every(Boolean)) copyText(content()).then(() => toast('Đã sao chép nội dung bài đăng', 'success')); };
    $('#saveBtn').onclick = () => savePost().then((ok) => ok && toast('Đã lưu bài vào “Bài của tôi”', 'success'));
    const v2 = $('#view');
    v2.onclick = (e) => {
      const t = e.target;
      const h = t.closest('[data-hook]'); if (h) { S.draft.intro = h.dataset.hook; $('#intro').value = S.draft.intro; check('intro'); drawPreview(); saveLocal(); return; }
      const un = t.closest('[data-unsel]'); if (un) { toggleRoom(+un.dataset.unsel); vCompose(); return; }
      if (t.closest('[data-new]')) { e.preventDefault(); S.draft = newDraft(); S.sel = []; saveLocal(); updateSelN(); location.hash = '#rooms'; return; }
      const im = t.closest('[data-img]');
      if (im) {
        if (t.closest('[data-zoom]')) { const r = roomById(+im.dataset.room); const imgs = r.images || []; return gallery(imgs, imgs.findIndex((x) => x.f === im.dataset.img), r); }
        const f = im.dataset.img, i = S.draft.images.indexOf(f);
        if (i >= 0) S.draft.images.splice(i, 1); else if (S.draft.images.length >= 30) return toast('Tối đa 30 ảnh mỗi bài', 'error'); else S.draft.images.push(f);
        saveLocal(); drawImgs(); return;
      }
      const g = t.closest('[data-g]'); if (g && t.closest('[data-post]')) postToGroup(S.boot.groups.find((x) => x.id === +g.dataset.g), content);
    };
    PARTS.forEach(check); drawImgs(); drawGroups(); S.drawGroups = drawGroups;
    await loadSpecs();
  }

  async function savePost() {
    const d = S.draft;
    if (PARTS.some((k) => SPEC_RE.test(d[k] || ''))) { toast('Mở bài / thân bài / kết bài đang chứa giá, diện tích hoặc số người – hãy xoá đi', 'error'); return false; }
    const body = { listing_ids: S.sel, intro: d.intro, body: d.body || '', outro: d.outro, images: d.images, emoji: d.emoji };
    try {
      const p = await call(d.id ? '/api/sale/posts/' + d.id : '/api/sale/posts', { method: d.id ? 'PUT' : 'POST', body });
      d.id = p.id; d.shares = p.shares; S.posts = null; saveLocal(); return p;
    } catch (e) { toast(e.message, 'error'); return false; }
  }

  async function postToGroup(g, content) {
    const p = await savePost(); if (!p) return;
    const text = content();
    const m = modal(`<div class="mhead"><h2>${icon('share')} Đăng vào “${esc(g.name)}”</h2><button class="xbtn" data-close>×</button></div>
      <div class="mbody">
        ${g.note ? `<div class="note">⚑ Lưu ý của nhóm: ${esc(g.note)}</div>` : ''}
        <ol class="steps">
          <li id="st1"><div><b>Tải ảnh về máy</b> (${S.draft.images.length} ảnh) – Facebook cần bạn tự đính kèm ảnh.<br><button class="btn btn-soft btn-sm" id="mDl" style="margin-top:6px">${icon('download')} Tải ${S.draft.images.length} ảnh</button></div></li>
          <li id="st2"><div><b>Sao chép nội dung & mở nhóm</b><br><button class="btn btn-primary btn-sm" id="mGo" style="margin-top:6px">${icon('external')} Sao chép & mở nhóm Facebook</button></div></li>
          <li><div>Trong nhóm bấm <b>“Bạn viết gì đi…”</b> → <b>dán</b> (Ctrl+V / giữ ngón tay → Dán) → bấm <b>Ảnh/video</b> thêm ảnh vừa tải → <b>Đăng</b>.</div></li>
          <li><div><b>Quay lại đây xác nhận.</b> Dán link bài đăng (không bắt buộc – giúp quản lý kiểm tra):<input class="input" id="mUrl" placeholder="https://www.facebook.com/groups/…/posts/…" style="margin-top:6px"></div></li>
        </ol></div>
      <div class="mfoot"><span class="muted">Chưa đăng được? Đóng lại, bài vẫn được lưu.</span><span class="spacer"></span><button class="btn btn-ghost" data-close>Để sau</button><button class="btn btn-accent" id="mOk">${icon('check')} Tôi đã đăng xong</button></div>`, 'wide');
    $('#mDl', m).onclick = () => { downloadImages(S.draft.images); $('#st1', m).classList.add('ok'); };
    $('#mGo', m).onclick = () => {
      copyText(text).then(() => toast('Đã sao chép nội dung – dán vào bài viết trong nhóm', 'success'));
      window.open(g.url, '_blank', 'noopener'); $('#st2', m).classList.add('ok');
    };
    $('#mOk', m).onclick = async () => {
      try {
        const r = await call(`/api/sale/posts/${p.id}/share`, { method: 'POST', body: { group_id: g.id, post_url: $('#mUrl', m).value.trim() } });
        S.draft.shares = r.shares; saveLocal(); S.posts = null; g.today = (g.today || 0) + 1; S.boot.stats.today++;
        m.close(); toast(`Đã ghi nhận bài đăng vào “${g.name}”`, 'success'); S.drawGroups?.();
      } catch (e) { toast(e.message, 'error'); }
    };
  }

  async function vPosts() {
    document.title = 'Bài của tôi – Sale';
    const v = $('#view');
    v.innerHTML = '<div class="skeleton" style="height:240px"></div>';
    if (!S.posts) S.posts = await call('/api/sale/posts');
    const P = S.posts;
    v.innerHTML = `<div class="box"><div class="box-head"><h3>${icon('book')} Bài của tôi (${P.length})</h3><a class="btn btn-primary btn-sm" href="#rooms" data-new>${icon('plus')} Soạn bài mới</a></div>
      ${P.length ? P.map((p) => `<div class="post-row" data-p="${p.id}"><div style="min-width:0">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${p.codes.map((c) => `<span class="code">${esc(c)}</span>`).join('')}<span class="muted">· ${p.images.length} ảnh · sửa ${timeAgo(p.updated_at)}</span></div>
          ${p.removed ? `<p class="note" style="margin:6px 0;padding:5px 9px;font-size:.8rem">${p.removed} phòng đã cho thuê / tạm ẩn nên được tự bỏ khỏi bài.</p>` : ''}
          <div class="ex">${esc(p.content)}</div>
          <div class="shared">${p.shares.length ? p.shares.map((s) => s.post_url ? `<a href="${esc(s.post_url)}" target="_blank" rel="noopener">✓ ${esc(s.group_name)} · ${dateTime(s.created_at)}</a>` : `<span>✓ ${esc(s.group_name)} · ${dateTime(s.created_at)}</span>`).join('') : '<span style="background:var(--surface-2);color:var(--muted)">Chưa đăng nhóm nào</span>'}</div></div>
        <div style="display:flex;flex-direction:column;gap:6px"><button class="btn btn-primary btn-sm" data-open>${icon('edit')} Mở & đăng</button><button class="btn btn-ghost btn-sm" data-copy>${icon('copy')} Sao chép</button><button class="btn btn-danger btn-sm" data-del>${icon('trash')}</button></div></div>`).join('')
        : `<div class="empty" style="box-shadow:none"><div class="ic tone-0">${icon('book')}</div><h3>Chưa có bài nào</h3><p>Chọn phòng trong Kho phòng rồi soạn bài đầu tiên.</p></div>`}</div>`;
    v.onclick = async (e) => {
      if (e.target.closest('[data-new]')) { S.draft = newDraft(); S.sel = []; saveLocal(); updateSelN(); return; }
      const row = e.target.closest('[data-p]'); if (!row) return; const p = P.find((x) => x.id === +row.dataset.p);
      if (e.target.closest('[data-copy]')) return copyText(p.content).then(() => toast('Đã sao chép', 'success'));
      if (e.target.closest('[data-open]')) {
        S.sel = p.listing_ids.filter((id) => roomById(id)); S.draft = { ...newDraft(), id: p.id, intro: p.intro, body: p.body || '', outro: p.outro, images: p.images, emoji: p.emoji, shares: p.shares };
        S.specs = ''; saveLocal(); updateSelN(); location.hash = '#compose'; return;
      }
      if (e.target.closest('[data-del]')) {
        if (!confirm('Xoá bài viết này? (Nhật ký đã đăng vẫn được giữ cho quản lý)')) return;
        try { await call('/api/sale/posts/' + p.id, { method: 'DELETE' }); if (S.draft.id === p.id) S.draft.id = null; S.posts = null; saveLocal(); vPosts(); } catch (err) { toast(err.message, 'error'); }
      }
    };
  }

  function vGroups() {
    document.title = 'Hội nhóm – Sale';
    const gs = S.boot.groups;
    $('#view').innerHTML = `<div class="box"><h3>${icon('users')} Hội nhóm cho thuê được phép đăng (${gs.length})</h3>
      <p class="hint2" style="margin-top:-6px">Danh sách do quản trị viên quản lý. Hãy <b>tham gia nhóm</b> bằng tài khoản Facebook của bạn trước khi đăng, và tuân thủ luật từng nhóm để tránh bị chặn.</p>
      <div class="glist">${gs.map((g) => `<div class="gitem"><span class="gi">f</span><div class="gt"><b>${esc(g.name)}</b>
        <small>${esc([g.area, g.members && g.members + ' thành viên'].filter(Boolean).join(' · '))}</small>
        <small>${g.my_last ? 'Bạn đăng gần nhất: ' + timeAgo(g.my_last) : 'Bạn chưa đăng vào nhóm này'}${g.today ? ` · Hôm nay công ty có ${g.today} bài` : ''}</small>
        ${g.note ? `<small style="color:var(--warn)">⚑ ${esc(g.note)}</small>` : ''}</div>
        <a class="btn btn-ghost btn-sm" href="${esc(g.url)}" target="_blank" rel="noopener">${icon('external')} Mở nhóm</a></div>`).join('') || '<p class="muted">Chưa có hội nhóm nào.</p>'}</div></div>`;
  }

  const tipSeenKey = () => 'dacopo_tips_seen_' + user().id;
  function updateTipN() {
    const n = $('#tipN'); if (!n) return;
    let seen = ''; try { seen = localStorage.getItem(tipSeenKey()) || ''; } catch {}
    n.hidden = !(S.boot.tips.latest && S.boot.tips.latest > seen);
  }
  function tipHtml(t) {
    const link = (x) => esc(x).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
    const out = []; let list = [];
    const flush = () => { if (list.length) out.push(`<ul>${list.map((l) => `<li>${link(l)}</li>`).join('')}</ul>`); list = []; };
    for (const line of String(t || '').split('\n')) {
      const m = line.match(/^\s*[-•*✔]\s+(.*)$/);
      if (m) list.push(m[1]); else { flush(); if (line.trim()) out.push(`<p>${link(line)}</p>`); }
    }
    flush(); return out.join('');
  }
  async function vTips() {
    document.title = 'Tips đăng bài – Sale';
    const v = $('#view');
    if (!S.tips) { v.innerHTML = '<div class="skeleton" style="height:240px"></div>'; S.tips = await call('/api/sale/tips'); }
    try { localStorage.setItem(tipSeenKey(), S.boot.tips.latest || new Date().toISOString()); } catch {}
    updateTipN();
    const T = S.tips;
    const pfs = [...new Set(T.map((t) => t.platform))];
    const fresh = (t) => Date.now() - new Date(t.updated_at) < 7 * 864e5;
    const draw = () => {
      const list = T.filter((t) => !S.tipPf || t.platform === S.tipPf);
      $('#tipList').innerHTML = list.map((t) => `<article class="tip" id="tip-${t.id}">
          <div class="tip-h">${t.pinned ? '<span title="Quan trọng">📌</span>' : ''}<h3>${esc(t.title)}</h3><span class="pill">${esc(t.platform)}</span>${fresh(t) ? '<span class="pill ok">Mới</span>' : ''}</div>
          <div class="tip-c">${tipHtml(t.content)}</div>
          ${t.images.length ? `<div class="tip-imgs">${t.images.map((im, i) => `<figure data-tip="${t.id}" data-i="${i}"><img src="${esc(im.thumb)}" alt="" loading="lazy">${im.caption ? `<figcaption>${esc(im.caption)}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}
          <small class="muted">Cập nhật ${timeAgo(t.updated_at)}</small></article>`).join('')
        || `<div class="empty" style="box-shadow:none"><div class="ic tone-2">${icon('bulb')}</div><h3>Chưa có tip nào</h3><p>Quản trị viên sẽ chia sẻ mẹo đăng bài tại đây.</p></div>`;
    };
    v.innerHTML = `<section class="s-hero"><div><h2>${icon('bulb')} Tips đăng bài</h2><p>Kinh nghiệm đăng bài, né spam và cách làm từng bước do quản lý chia sẻ. Đọc kỹ trước khi đăng nhé!</p></div></section>
      ${pfs.length > 1 ? `<div class="chips-row" id="tpf"><button class="chip ${!S.tipPf ? 'on' : ''}" data-pf="">Tất cả <span class="n">${T.length}</span></button>${pfs.map((p) => `<button class="chip ${S.tipPf === p ? 'on' : ''}" data-pf="${esc(p)}">${esc(p)} <span class="n">${T.filter((t) => t.platform === p).length}</span></button>`).join('')}</div>` : ''}
      <div class="tip-list" id="tipList"></div>`;
    draw();
    v.onclick = (e) => {
      const b = e.target.closest('[data-pf]');
      if (b) { S.tipPf = b.dataset.pf; $$('#tpf .chip').forEach((x) => x.classList.toggle('on', x === b)); draw(); return; }
      const fg = e.target.closest('[data-tip]');
      if (fg) { const t = T.find((x) => x.id === +fg.dataset.tip); gallery(t.images, +fg.dataset.i, { code: t.title }); }
    };
    const id = location.hash.match(/^#tips-(\d+)$/)?.[1];
    if (id) { S.tipPf = ''; draw(); const el = $('#tip-' + id); if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('flash'); } }
  }

  function modal(html, cls = '') {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="modal-card ${cls}" role="dialog" aria-modal="true">${html}</div>`;
    const close = () => { m.remove(); removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) close(); });
    addEventListener('keydown', onKey); m.close = close; document.body.appendChild(m); return m;
  }
  function pwDialog() {
    const m = modal(`<h3>Đổi mật khẩu</h3><form id="pf"><label class="field"><span>Mật khẩu hiện tại</span><input class="input" name="current" type="password" required></label>
      <label class="field"><span>Mật khẩu mới (ít nhất 6 ký tự)</span><input class="input" name="next" type="password" minlength="6" required></label>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary">Lưu</button></div></form>`);
    $('#pf', m).onsubmit = async (e) => { e.preventDefault(); try { await call('/api/sale/password', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); m.close(); toast('Đã đổi mật khẩu', 'success'); } catch (err) { toast(err.message, 'error'); } };
  }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); } catch {
      const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } finally { ta.remove(); }
    }
  }
  async function downloadImages(files) {
    if (!files.length) return toast('Chưa chọn ảnh nào', 'error');
    toast(`Đang tải ${files.length} ảnh… (trình duyệt có thể hỏi “cho phép tải nhiều tệp”)`);
    for (const [i, f] of files.entries()) {
      const a = document.createElement('a'); a.href = '/uploads/' + encodeURIComponent(f); a.download = `dacopo-${String(i + 1).padStart(2, '0')}${f.slice(f.lastIndexOf('.'))}`;
      document.body.appendChild(a); a.click(); a.remove();
      await new Promise((r) => setTimeout(r, 350));
    }
  }
  async function copyImage(url) {
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      toast('Đã sao chép ảnh – dán (Ctrl+V) vào bài viết', 'success');
    } catch { toast('Trình duyệt không hỗ trợ sao chép ảnh, hãy dùng “Tải ảnh”', 'error'); }
  }
  function gallery(imgs, i, r) {
    if (!imgs.length) return toast('Phòng chưa có ảnh', 'error');
    const lb = document.createElement('div'); lb.className = 'lb';
    const show = () => {
      const im = imgs[i];
      lb.innerHTML = `<img src="${esc(im.url || '/uploads/' + im.f)}" alt="">
        <div class="bar"><span style="color:#fff;align-self:center;font-weight:600">${esc(r.code)} · ${i + 1}/${imgs.length}</span>
          <a class="btn btn-sm" href="${esc(im.url || '/uploads/' + im.f)}" download="${esc(r.code)}-${i + 1}${im.f.slice(im.f.lastIndexOf('.'))}">${icon('download')} Tải ảnh</a>
          <button class="btn btn-sm" data-cp>${icon('copy')} Sao chép ảnh</button><button class="btn btn-sm" data-x>${icon('x')} Đóng</button></div>
        ${imgs.length > 1 ? `<button class="nav l" data-p>${icon('left')}</button><button class="nav r" data-n>${icon('arrow')}</button>` : ''}`;
    };
    const close = () => { lb.remove(); removeEventListener('keydown', key); };
    const key = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') { i = (i + 1) % imgs.length; show(); } if (e.key === 'ArrowLeft') { i = (i - 1 + imgs.length) % imgs.length; show(); } };
    lb.onclick = (e) => {
      if (e.target === lb || e.target.closest('[data-x]')) close();
      else if (e.target.closest('[data-n]')) { i = (i + 1) % imgs.length; show(); }
      else if (e.target.closest('[data-p]')) { i = (i - 1 + imgs.length) % imgs.length; show(); }
      else if (e.target.closest('[data-cp]')) copyImage(imgs[i].url || '/uploads/' + imgs[i].f);
    };
    addEventListener('keydown', key); show(); document.body.appendChild(lb);
  }

  async function boot() {
    try {
      S.boot = await api('/api/sale/bootstrap');
    } catch (e) {
      if (e.status === 401) return renderLogin();
      if (e.code === 'must_change_pw') { const me = await api('/api/auth/me').catch(() => null); if (me) return D.forcePw(root, me.user, boot); }
      if (e.code === 'page_off') { await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); renderLogin(); $('#loginNote').innerHTML = `<div class="banner bad" style="margin:0 0 12px"><p>${icon('alert')} ${esc(e.message)}</p></div>`; return; }
      root.innerHTML = `<div class="login-wrap"><div class="login-card"><h3>Không kết nối được</h3><p>${esc(e.message)}</p><button class="btn btn-primary" id="retryBtn">Thử lại</button></div></div>`; $('#retryBtn').onclick = () => location.reload(); return; }
    if (S.boot.user.must_change_pw) return D.forcePw(root, S.boot.user, boot);
    lsKey = 'dacopo_sale_draft_' + S.boot.user.id;
    S.sel = []; S.draft = null; S.posts = null; loadLocal();
    document.title = 'Sale – ' + S.boot.settings.site_name;
    shell(); updateSelN(); updateTipN(); route(); D.track();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
