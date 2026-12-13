(function () {
  'use strict';
  const { icon, esc, priceShort, timeAgo, dateTime, api, toast, debounce, $, $$, telHref, zaloHref } = D;
  const root = $('#root');
  const ST = { user: null, site: null, defaultPw: false, dirty: false, rooms: null, settings: null, prefill: null };
  const STATUS = { available: 'Còn trống', soon: 'Sắp trống', rented: 'Đã thuê', hidden: 'Đang ẩn' };
  const LEAD_STATUS = { new: 'Mới', contacted: 'Đã liên hệ', done: 'Hoàn tất' };
  const ICON_CHOICES = ['home', 'door', 'building', 'sparkle', 'city', 'house', 'users', 'briefcase', 'wifi', 'snow', 'drop', 'fridge', 'wash', 'chef', 'bath', 'window',
    'sofa', 'bike', 'elevator', 'shield', 'clock', 'key', 'paw', 'broom', 'check', 'star', 'heart', 'zap', 'layers', 'money', 'tag', 'pin'];
  const ADM = window.ADM = window.ADM || {};
  ADM.views = ADM.views || {};
  const MODE = D.APP === 'pm' ? 'pm' : 'admin';
  const PM = MODE === 'pm';
  ADM.MODE = MODE;
  const U = D.URLS;
  const pmLink = (h) => PM ? h : U.pm + h;
  ADM.pmLink = pmLink;

  const getTheme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('dacopo_theme', t); } catch {}
    const b = $('#themeBtn'); if (b) b.innerHTML = themeIcon();
  }
  const themeIcon = () => getTheme() === 'dark'
    ? '<svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
    : '<svg class="icon" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';

  let routeSeq = 0;
  const STALE = Object.assign(new Error(''), { stale: true });
  async function call(url, opts) {
    const seq = routeSeq, read = !opts || (!opts.keep && (!opts.method || opts.method === 'GET'));
    try { const r = await api(url, opts); if (read && seq !== routeSeq) throw STALE; return r; } catch (e) {
      if (e === STALE) throw e;
      if (e.status === 401 && ST.user) { ST.user = null; ST.dirty = false; toast(e.message, 'error'); renderLogin(); }
      else if (e.code === 'need_2fa') { const h = PM ? '#/me' : '#/security'; if (location.hash !== h) { toast(e.message, 'error'); location.hash = h; } }
      else if (e.code === 'must_change_pw' && ST.user) { ST.user.must_change_pw = true; boot(); }
      else if (e.code === 'page_off' && ST.user) { ST.user = null; D.track(false); api('/api/auth/logout', { method: 'POST' }).catch(() => {}); renderLogin(`<div class="banner bad" style="margin-bottom:14px"><p>${icon('alert')} ${esc(e.message)}</p></div>`); }
      throw e;
    }
  }

  const PAGE_NAME = PM ? 'Quản lý dự án' : 'Quản trị chung';
  function renderLogin(note) {
    document.title = `Đăng nhập ${PAGE_NAME} – DACOPO`;
    root.innerHTML = `<div class="login-wrap"><form class="login-card" id="loginForm">
      <a class="logo" href="${U.site}">${D.logo(ST.site?.settings.site_name, PAGE_NAME)}</a>
      <p class="sub">${PM ? 'Không gian quản lý dự án, giỏ hàng phòng & nhóm đăng bài' : 'Trang quản trị chung: khách hàng, tài khoản, nhân sự, bảo mật & các trang'}</p>
      <div id="loginNote">${note || ''}</div>
      <label class="field"><span>Tên đăng nhập</span><input class="input" name="username" autocomplete="username" required ${PM ? 'autofocus' : 'value="admin"'}></label>
      <label class="field"><span>Mật khẩu</span><div class="pw-wrap"><input class="input" name="password" type="password" autocomplete="current-password" required ${PM ? '' : 'autofocus'}>
        <button type="button" id="pwEye" aria-label="Hiện mật khẩu">${icon('eye')}</button></div></label>
      <button class="btn btn-primary btn-block btn-lg" type="submit">Đăng nhập ${icon('arrow')}</button>
      ${PM ? ''   : `<div class="login-apps"><span>Đăng nhập đúng trang theo tài khoản:</span>
        <a href="${U.admin}" class="on">${icon('shield')} Admin</a><a href="${U.pm}">${icon('building')} Quản lý dự án</a><a href="${U.sale}">${icon('share')} Sale</a></div>`}
      <p style="text-align:center;margin:14px 0 0;font-size:.85rem;color:var(--muted)">${PM ? 'Chưa có tài khoản? Liên hệ Admin để được cấp.' : 'Lần đầu sử dụng? Mật khẩu mặc định là <code>admin123</code>'}<br><a href="${U.guide}" style="color:var(--primary)">Xem hướng dẫn sử dụng</a>${PM ? '' : ` · <a href="${U.site}" style="color:var(--primary)">Về trang web</a>`}</p>
    </form></div>`;
    const f = $('#loginForm');
    $('#pwEye').onclick = () => { const t = f.password.type === 'password'; f.password.type = t ? 'text' : 'password'; $('#pwEye').innerHTML = icon(t ? 'eyeoff' : 'eye'); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('button[type=submit]', f); btn.disabled = true;
      try {
        let r = await api('/api/auth/login', { method: 'POST', body: Object.fromEntries(new FormData(f)) });
        if (r.need_otp) r = await D.askOtp(f, r.ticket).catch((e2) => { if (e2) toast(e2.message, 'error'); renderLogin(); return null; });
        if (!r) return;
        ST.user = null;
        toast('Chào mừng trở lại!', 'success');
        boot();
      } catch (err) {
        btn.disabled = false;
        if (err.code === 'wrong_app') { $('#loginNote').innerHTML = `<div class="banner bad" style="margin-bottom:14px"><p>${icon('alert')} ${esc(err.message)}</p></div>`; f.username.select(); return; }
        toast(err.message, 'error'); f.password.select();
      }
    };
  }

  const NAV = PM ? [
    'Vận hành',
    ['#/', 'grid', 'Giỏ hàng phòng', 'cart'], ['#/projects', 'building', 'Dự án / toà nhà'], ['#/reminders', 'clock', 'Nhắc hỏi chủ nhà', 'reminders'], ['#/listings/new', 'plus', 'Thêm phòng'], ['#/assistant', 'bot', 'Trợ lý AI nhập phòng'],
    'Sale & đăng bài', ['#/groups', 'share', 'Nhóm Facebook & nhật ký'], ['#/content', 'bulb', 'Tips & bài mẫu cho sale'], ['#/templates', 'edit', 'Mẫu bài đăng'],
    'Cá nhân', ['#/me', 'user', 'Tài khoản của tôi'],
    'Đi tới', ['@admin', 'shield', 'Trang Admin', null, true, 'admin'], [U.sale, 'users', 'Trang sale', null, true], [U.site, 'external', 'Web khách', null, true], [U.guide, 'book', 'Hướng dẫn sử dụng', null, true],
  ] : [
    ['#/', 'zap', 'Tổng quan'],
    'Khách hàng', ['#/leads', 'inbox', 'Khách liên hệ', 'leads'], ['#/complaints', 'chat', 'Góp ý khách hàng', 'complaints'], ['#/reviews', 'star', 'Đánh giá', 'reviews'],
    'Con người', ['#/accounts', 'key', 'Tài khoản'], ['#/hr', 'users', 'Nhân sự'],
    'Hệ thống', ['#/pages', 'layers', 'Quản lý các trang'], ['#/board', 'image', 'Bảng tin trang chủ'], ['#/categories', 'grid', 'Danh mục'], ['#/amenities', 'sparkle', 'Tiện ích'], ['#/settings', 'settings', 'Cài đặt website'], ['#/security', 'shield', 'Bảo mật & tường lửa'],
    'Đi tới', [U.pm, 'building', 'Quản lý dự án', null, true], [U.sale, 'share', 'Trang sale', null, true], [U.site, 'external', 'Web khách', null, true], [U.guide, 'book', 'Hướng dẫn sử dụng', null, true],
  ];
  function shell() {
    root.innerHTML = `<div class="shell">
      <aside class="sidebar" id="sidebar">
        <a class="logo" href="#/">${D.logo(ST.site.settings.site_name, PAGE_NAME)}</a>
        ${PM ? ''   : `<div class="app-switch">${[[U.admin, 'shield', 'Admin', true], [U.pm, 'building', 'Dự án', false]].map(([h, ic, t, on]) => `<a href="${h}" class="${on ? 'on' : ''}">${icon(ic)}${t}</a>`).join('')}</div>`}
        ${NAV.filter((n) => typeof n === 'string' || ((!n[5] || n[5] === ST.user.role) && (n[0] !== '@admin' || U.admin))).map((n) => typeof n === 'string' ? `<div class="nav-group">${n}</div>` : `<a class="nav-item" href="${n[0] === '@admin' ? U.admin : n[0]}" data-nav="${n[0]}" ${n[4] ? 'target="_blank"' : ''}>${icon(n[1])}<span>${n[2]}</span>${n[3] ? `<span class="nb ${n[3] === 'cart' ? 'soft' : ''}" id="nb-${n[3]}" hidden></span>` : ''}</a>`).join('')}
        <div class="sb-foot"><div class="row">${icon('user')} <b style="color:#fff">${esc(ST.user.display_name || ST.user.username)}</b> <small class="role-tag">${ST.user.role === 'admin' ? 'Admin' : ST.user.role === 'manager' ? 'Quản lý dự án' : 'Sale'}</small></div>
          <button class="btn btn-sm btn-block" id="logoutBtn">${icon('logout')} Đăng xuất</button></div>
      </aside>
      <div class="backdrop" id="sbBackdrop"></div>
      <div class="content">
        <header class="topbar"><button class="btn btn-ghost btn-icon sb-toggle" id="sbToggle" aria-label="Menu">${icon('menu')}</button>
          <div class="ttl"><h1 id="viewTitle">Giỏ hàng phòng</h1><p id="viewSub"></p></div>
          <div class="right">${PM ? `
            <button class="btn btn-ghost btn-sm hide-sm" id="importBtn">${icon('upload')} Nhập Excel / Zalo</button>
            <a class="btn btn-primary btn-sm" href="#/listings/new">${icon('plus')} Thêm phòng</a>` : `
            <a class="btn btn-ghost btn-sm hide-sm" href="${U.pm}" target="_blank">${icon('building')} Quản lý dự án</a>`}
            <button class="btn btn-ghost btn-icon" id="themeBtn" title="Chế độ sáng / tối">${themeIcon()}</button>
          </div>
        </header>
        <div class="view" id="view"></div>
      </div></div>`;
    const sb = $('#sidebar'), bd = $('#sbBackdrop');
    $('#sbToggle').onclick = () => { sb.classList.add('open'); bd.classList.add('open'); };
    bd.onclick = () => { sb.classList.remove('open'); bd.classList.remove('open'); };
    sb.addEventListener('click', (e) => { if (e.target.closest('a')) bd.onclick(); });
    $('#themeBtn').onclick = () => setTheme(getTheme() === 'dark' ? 'light' : 'dark');
    if (PM) $('#importBtn').onclick = () => ADM.openImport ? ADM.openImport() : toast('Chức năng nhập chưa sẵn sàng', 'error');
    $('#logoutBtn').onclick = async () => {
      if (!confirmLeave()) return;
      await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
      ST.user = null; ST.rooms = null; D.track(false); renderLogin();
    };
  }
  async function refreshBadges() {
    try {
      const s = await call('/api/admin/stats', { keep: true });
      const nb = $('#nb-leads'); if (nb) { nb.textContent = s.leads.new; nb.hidden = !s.leads.new; }
      const nk = $('#nb-complaints'); if (nk) { nk.textContent = s.complaints?.new || 0; nk.hidden = !s.complaints?.new; }
      const nr = $('#nb-reviews'); if (nr) { nr.textContent = s.reviews?.pending || 0; nr.hidden = !s.reviews?.pending; }
      const nm = $('#nb-reminders'); if (nm) { nm.textContent = s.reminders || 0; nm.hidden = !s.reminders; }
      ST.reminders = s.reminders || 0; remindBar();
      const nc = $('#nb-cart'); if (nc) { const open = s.listings.available + s.listings.soon; nc.textContent = open; nc.hidden = !open; }
      return s;
    } catch { return null; }
  }
  function remindBar() {
    const el = $('#remindBar'); if (!el) return;
    el.innerHTML = ST.reminders ? `<div class="banner rm-bar">${icon('clock')} <p><b>${ST.reminders} dự án / chủ nhà</b> đã lâu chưa cập nhật – hãy gọi hỏi chủ nhà phòng còn hay không.</p><a class="btn btn-sm btn-primary" href="${pmLink('#/reminders')}">Xem & gọi ngay</a></div>` : '';
  }
  const setTitle = (t, sub = '') => {
    $('#viewTitle').textContent = t; $('#viewSub').textContent = sub;
    document.title = t + ' – ' + PAGE_NAME + ' ' + ST.site.settings.site_name;
  };
  const confirmLeave = () => !ST.dirty || confirm('Bạn có thay đổi chưa lưu. Rời trang và bỏ các thay đổi?');
  addEventListener('beforeunload', (e) => { if (ST.dirty) { e.preventDefault(); e.returnValue = ''; } });

  let lastHash = location.hash;
  addEventListener('hashchange', () => {
    if (ST.dirty && !confirmLeave()) { history.replaceState(null, '', lastHash || '#/'); return; }
    ST.dirty = false; route();
  });
  let inRoute = false, curView = '';
  function guardViews() {
    for (const [k, f] of Object.entries(ADM.views)) {
      if (f._g) continue;
      const g = function (...a) { if (inRoute) curView = k; else if (curView !== k) return Promise.resolve(); return f.apply(this, a); };
      g._g = true; ADM.views[k] = g;
    }
  }
  function route() {
    if (!ST.user) return;
    routeSeq++; guardViews(); curView = ''; inRoute = true;
    try { routeRun(); } finally { inRoute = false; }
  }
  function routeRun() {
    $$('.modal').forEach((m) => m.close && m.close());
    lastHash = location.hash;
    const h = location.hash.replace(/^#/, '') || '/';
    $$('.nav-item').forEach((a) => a.classList.toggle('active', a.dataset.nav === '#' + h || (/^\/listings\/\d+$/.test(h) && a.dataset.nav === '#/')));
    const view = $('#view'); view.onclick = null; view.oninput = null; view.onchange = null;
    view.innerHTML = '<div class="skeleton" style="height:120px"></div><div class="skeleton" style="height:320px"></div>';
    const sel = $('#selbar'); if (sel) sel.remove();
    scrollTo(0, 0);
    let m;
    const V = ADM.views;
    const run = PM ? (h === '/' || h === '/listings' ? V.cart()
      : h === '/projects' ? V.projects()
      : h === '/listings/new' ? vListingForm(null)
      : (m = h.match(/^\/listings\/(\d+)$/)) ? vListingForm(+m[1])
      : h === '/assistant' ? V.assistant()
      : h === '/content' ? V.content()
      : h === '/groups' ? V.groups()
      : h === '/templates' ? vTemplates()
      : h === '/reminders' ? V.reminders()
      : h === '/me' ? V.me()
      : (location.hash = '#/', null))
      : (h === '/' || h === '/dashboard' ? vDashboard()
      : h === '/leads' ? vLeads()
      : h === '/complaints' ? V.complaints()
      : h === '/reviews' ? V.reviews()
      : h === '/accounts' ? V.accounts()
      : h === '/hr' ? V.hr()
      : h === '/pages' ? V.pages()
      : h === '/categories' ? vTaxonomy('categories')
      : h === '/amenities' ? vTaxonomy('amenities')
      : h === '/board' ? V.board()
      : h === '/settings' ? vSettings()
      : h === '/security' ? V.security()
      : h === '/me' ? V.me()
      : /^\/(listings|projects|reminders|assistant|content|staff|groups)/.test(h) ? (ADM.goPm(U.pm + '#' + h.replace('/staff', '/groups')), null)
      : (location.hash = '#/', null));
    Promise.resolve(run).catch((e) => { if (e.stale) return; if (e.status !== 401) view.innerHTML = `<div class="box">${icon('alert')} ${esc(e.message)}</div>`; });
  }

  async function loadRooms(force) {
    if (!ST.rooms || force) {
      const r = await call('/api/admin/listings?all=1');
      ST.rooms = r.items; ST.staleDays = r.stale_days || 14; ST.projects = r.projects || [];
    }
    return ST.rooms;
  }
  const invalidate = () => { ST.rooms = null; sessionStorage.removeItem('dacopo_site'); try { localStorage.setItem('dacopo_site_changed', String(Date.now())); } catch {} };
  const checkedAt = (r) => new Date(r.checked_at || r.updated_at).getTime();
  const isStale = (r) => (r.status === 'available' || r.status === 'soon') && Date.now() - checkedAt(r) > (ST.staleDays || 14) * 864e5;
  const daysAgo = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 864e5));

  async function vDashboard() {
    setTitle('Tổng quan', 'Số liệu chung của toàn hệ thống: giỏ hàng, khách hàng, góp ý, nhân viên');
    const s = await refreshBadges(); if (!s) throw new Error('Không tải được số liệu');
    const L = s.listings;
    const base = L.available + L.soon + L.rented;
    const occ = base ? Math.round((L.rented / base) * 100) : 0;
    const maxDay = Math.max(1, ...s.leadsByDay.map((d) => d.count));
    const maxCat = Math.max(1, ...s.byCategory.map((c) => c.count));
    const hour = new Date().getHours();
    $('#view').innerHTML = `
      <div id="remindBar"></div>
      ${ST.defaultPw ? `<div class="banner">${icon('alert')} <p><b>Bảo mật:</b> Bạn đang dùng mật khẩu mặc định <code>admin123</code>. Hãy đổi mật khẩu để tránh người khác truy cập.</p><a class="btn btn-sm btn-accent" href="#/settings">Đổi mật khẩu</a></div>` : ''}
      <div class="welcome"><div><h2>${hour < 11 ? 'Chào buổi sáng' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'}, ${esc(ST.user.display_name || ST.user.username)} 👋</h2>
        <p>Có <b>${L.available}</b> phòng trống, <b>${L.soon}</b> phòng sắp trống và <b>${s.leads.new}</b> khách mới cần gọi lại.</p></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-accent" href="${pmLink('#/')}">${icon('grid')} Mở giỏ hàng</a><a class="btn" href="#/leads">${icon('inbox')} Khách liên hệ</a>${s.complaints?.open ? `<a class="btn" href="#/complaints">${icon('alert')} ${s.complaints.open} góp ý</a>` : ''}</div></div>
      ${(s.exclusive || []).map((x) => `<div class="banner ${x.expired ? 'bad' : ''}"><p>${icon('crown')} Dự án độc quyền <b>${esc(x.name)}</b> ${x.expired ? `đã hết hạn ${x.expired_days} ngày` : x.days_left ? `còn <b>${x.days_left} ngày</b>` : '<b>hết hạn hôm nay</b>'} · ${x.available} phòng trống, ${x.soon} sắp trống.</p><a class="btn btn-sm btn-accent" href="${pmLink('#/projects')}">Xem dự án</a></div>`).join('')}
      ${L.stale ? `<div class="banner"><p>${icon('phone')} <b>${L.stale} phòng</b> chưa được kiểm tra hơn ${ST.staleDays || 14} ngày. Gọi chủ nhà xác nhận còn phòng để tránh gửi khách phòng đã hết.</p><a class="btn btn-sm btn-accent" href="${pmLink('#/')}" ${PM ? 'data-stale' : ''}>Xem danh sách cần gọi</a></div>` : ''}
      <div class="stat-grid">
        ${stat('key', 'tone-2', 'Còn trống', L.available, `Giá trị ${(L.vacant_value ? priceShort(L.vacant_value) : '0đ')}/tháng`)}
        ${stat('calendar', 'tone-5', 'Sắp trống', L.soon, 'Có thể nhận cọc trước')}
        ${stat('check', 'tone-0', 'Đã cho thuê', L.rented, `Tỉ lệ lấp đầy ${occ}%`)}
        ${stat('money', 'tone-1', 'Doanh thu/tháng', (L.revenue ? priceShort(L.revenue) : '0đ'), 'Từ các phòng đã cho thuê')}
        ${stat('home', 'tone-3', 'Tổng số phòng', L.total, `${L.hidden} phòng đang ẩn`)}
        ${stat('phone', 'tone-4', 'Cần gọi chủ kiểm tra', L.stale, `Quá ${ST.staleDays || 14} ngày chưa xác nhận`)}
        ${stat('eye', 'tone-3', 'Lượt xem trang web', L.views.toLocaleString('vi-VN'), '')}
        ${stat('inbox', 'tone-1', 'Khách liên hệ', s.leads.total, `${s.leads.new} khách mới`)}
        ${stat('alert', 'tone-5', 'Góp ý đang mở', s.complaints?.open || 0, `${s.complaints?.new || 0} chưa tiếp nhận`)}
        ${stat('users', 'tone-2', 'Đang trực tuyến', s.online || 0, 'Tài khoản hoạt động trong 5 phút')}
      </div>
      <div class="two-col">
        <div class="box"><h3>${icon('calendar')} Khách liên hệ 14 ngày qua</h3>
          <div class="bars">${s.leadsByDay.map((d) => `<div class="bar"><i data-v="${d.count} khách" style="height:${(d.count / maxDay) * 100}%"></i><span>${d.date.slice(8)}/${d.date.slice(5, 7)}</span></div>`).join('')}</div></div>
        <div class="box"><h3>${icon('layers')} Theo loại phòng</h3>
          <div class="legend"><span>Tổng phòng</span><span class="r">Đã cho thuê</span></div>
          ${s.byCategory.map((c) => `<div class="hbar"><div class="top"><span>${esc(c.name)}</span><b>${c.count}</b></div><div class="track"><i class="r" style="width:${(c.rented / maxCat) * 100}%"></i><i style="width:${((c.count - c.rented) / maxCat) * 100}%"></i></div></div>`).join('')}</div>
      </div>
      <div class="two-col">
        <div class="box"><div class="box-head"><h3>${icon('inbox')} Khách liên hệ gần đây</h3><a class="btn btn-sm btn-soft" href="#/leads">Xem tất cả</a></div>
          <div class="mini-list">${s.recentLeads.map((l) => `<div class="row"><div><b>${esc(l.name)}</b> · <a href="${telHref(l.phone)}" style="color:var(--primary)">${esc(l.phone)}</a><br><small style="color:var(--muted)">${l.listing_code ? esc(l.listing_code) + ' – ' : ''}${esc(l.listing_title || 'Liên hệ chung')}</small></div><div style="text-align:right"><span class="status-select ${l.status}" style="background-image:none;padding:4px 10px">${LEAD_STATUS[l.status]}</span><br><small style="color:var(--muted)">${timeAgo(l.created_at)}</small></div></div>`).join('') || '<p class="muted">Chưa có khách liên hệ.</p>'}</div></div>
        <div class="box"><h3>${icon('eye')} Phòng được xem nhiều nhất</h3>
          <div class="mini-list">${s.topViewed.map((l, i) => `<div class="row"><span><b style="color:var(--muted)">#${i + 1}</b> <span class="code">${esc(l.code)}</span> <a href="${pmLink('#/listings/' + l.id)}">${esc(l.address || l.title)}</a></span><b>${l.views}</b></div>`).join('') || '<p class="muted">Chưa có dữ liệu.</p>'}</div></div>
      </div>`;
    remindBar();
    $('#view').onclick = (e) => { if (e.target.closest('[data-stale]')) { e.preventDefault(); ADM.openStale?.(); } };
  }
  const stat = (ic, tone, label, val, sub) => `<div class="stat"><span class="ic ${tone}">${icon(ic)}</span><div><small>${label}</small><b>${val}</b>${sub ? `<br><em>${sub}</em>` : ''}</div></div>`;
  ADM.stat = stat;
  const fieldOf = (s) => (k, label, ph = '', type = 'text') => `<label class="field"><span>${label}</span><input class="input" name="${k}" type="${type}" value="${esc(s[k])}" placeholder="${esc(ph)}"></label>`;

  const PARKING_QUICK = ['Miễn phí', '100.000đ/xe', '150.000đ/xe', '200.000đ/xe'];
  async function vListingForm(id) {
    setTitle(id ? 'Sửa phòng' : 'Thêm phòng mới', id ? '' : 'Dán tin Zalo để điền nhanh, hoặc nhập từng ô');
    await reloadSite();
    const rooms = await loadRooms().catch(() => []);
    const s = ST.site.settings;
    const pre = ST.prefill || {}; ST.prefill = null;
    const l = id ? await call('/api/admin/listings/' + id) : {
      status: 'available', featured: false, city: s.default_city, bedrooms: 1, bathrooms: 1, max_people: 2, amenities: [], images: [],
      electricity_price: '3.800đ/kWh', water_price: '100.000đ/người', internet_fee: 'Miễn phí', parking_fee: '', contact_name: '', contact_phone: '', ...pre,
    };
    if (id) setTitle(`Sửa phòng ${l.code || ''}`.trim(), [l.address, l.ward, l.district].filter(Boolean).join(', '));
    let images = (l.images || []).map((i) => ({ f: i.f, t: i.t, thumb: i.thumb }));
    const districts = [...new Set([...ST.site.districts.map((d) => d.name), ...rooms.map((r) => r.district)].filter(Boolean))];
    const projects = [...new Set(rooms.map((r) => r.project).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
    const v = (k) => esc(l[k] ?? '');
    const inp = (name, label, opts = {}) => `<label class="field"><span>${label}</span><input class="input" name="${name}" value="${v(name)}" ${opts.type ? `type="${opts.type}"` : ''} ${opts.attrs || ''} placeholder="${esc(opts.ph || '')}">${opts.after || ''}</label>`;
    $('#view').innerHTML = `
    <form id="lf" class="form-grid" novalidate>
      <div>
        ${id ? '' : `<div class="box paste-box"><h3>${icon('zap')} Điền nhanh từ tin Zalo / Facebook</h3>
          <p class="hint2" style="margin-top:-6px">Dán nguyên văn tin đăng phòng vào ô dưới rồi bấm <b>Tự điền</b>. DACOPO sẽ tự nhận giá, diện tích, địa chỉ, quận, tiện ích, SĐT chủ… Bạn chỉ cần kiểm tra lại.</p>
          <textarea class="input" id="pasteTxt" rows="4" placeholder="VD: Cho thuê phòng 25m2 có gác, 45 Nguyễn Gia Trí P.25 Bình Thạnh. Giá 3tr2, điện 3.8k, nước 100k/người, máy lạnh, wifi, giờ tự do. LH 0909 123 456"></textarea>
          <div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="btn btn-primary btn-sm" id="pasteGo">${icon('zap')} Tự điền</button><span class="muted" id="pasteMsg" style="align-self:center"></span></div></div>`}

        <div class="box"><h3>${icon('info')} Thông tin cơ bản</h3>
          ${inp('title', 'Đặc điểm phòng – tiêu đề hiện cho khách *', { ph: 'VD: Phòng trọ mới xây có gác, gần ĐH Văn Lang', attrs: 'required maxlength="200"' })}
          <p class="hint2">Trang sale & admin hiển thị <b>mã phòng + địa chỉ</b> làm tiêu đề, dòng này là đặc điểm. Trang khách vẫn dùng dòng này làm tiêu đề. Mẹo: loại phòng + điểm nổi bật + vị trí, 40–80 ký tự.</p>
          <div class="grid-3">
            <label class="field"><span>Loại phòng *</span><select class="input" name="category_id" required><option value="">— Chọn —</option>${ST.site.categories.map((c) => `<option value="${c.id}" ${c.id === l.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
            ${inp('project', 'Dự án / Toà nhà', { ph: 'VD: DACOPO Văn Lang', attrs: 'list="dlProjects" maxlength="120"' })}
            ${inp('code', 'Mã phòng', { ph: 'Để trống: tự tạo theo quận', attrs: 'maxlength="20" style="text-transform:uppercase"' })}
          </div>
          <datalist id="dlProjects">${projects.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
          ${inp('highlights', 'Điểm nổi bật (hiện nổi bật trên web & bài đăng)', { ph: 'VD: Mới xây · Cửa sổ lớn · 5 phút tới ĐH Văn Lang', attrs: 'maxlength="300"' })}
        </div>

        <div class="box"><h3>${icon('image')} Hình ảnh <small style="color:var(--muted);font-weight:500">(ảnh đầu tiên là ảnh bìa – kéo thả để sắp xếp)</small></h3>
          <label class="dropzone" id="dz"><input type="file" id="fileIn" accept="image/jpeg,image/png,image/webp,image/heic" multiple hidden>
            <span class="ic">${icon('upload')}</span><b>Bấm để chọn ảnh hoặc kéo thả ảnh vào đây</b><br><small style="color:var(--muted)">Chọn được nhiều ảnh cùng lúc · JPG, PNG, WEBP · Ảnh tự động được nén cho nhẹ</small></label>
          <div class="img-grid" id="imgGrid"></div>
          <div style="margin-top:12px">${inp('album_url', 'Link album ảnh đầy đủ (Google Drive, Zalo…) – dùng khi gửi khách', { ph: 'https://…' })}</div>
          <label class="field vid-field"><span>${icon('eye')} Video phòng – TikTok, YouTube, Facebook Reels, Google Drive… <small class="muted">(mỗi dòng 1 link, tối đa 5)</small></span>
            <textarea class="input" name="video_url" rows="2" placeholder="https://www.tiktok.com/@trang/video/7301234567890123456&#10;https://youtu.be/…">${v('video_url')}</textarea>
            <span class="vid-chips" id="vidChips"></span></label>
        </div>

        <div class="box"><h3>${icon('money')} Giá & chi phí</h3>
          <div class="grid-2">
            ${inp('price', 'Giá thuê (VNĐ/tháng) *', { type: 'number', attrs: 'min="0" step="50000" required inputmode="numeric"', ph: 'VD: 3500000', after: '<span class="money-hint" data-money="price"></span>' })}
            ${inp('deposit', 'Tiền cọc (VNĐ)', { type: 'number', attrs: 'min="0" step="50000" inputmode="numeric"', ph: 'VD: 3500000', after: '<span class="money-hint" data-money="deposit"></span>' })}
            ${inp('electricity_price', 'Tiền điện', { ph: 'VD: 3.800đ/kWh' })}
            ${inp('water_price', 'Tiền nước', { ph: 'VD: 100.000đ/người' })}
            ${inp('internet_fee', 'Internet / Wifi', { ph: 'VD: Miễn phí' })}
            ${inp('service_fee', 'Phí dịch vụ / quản lý', { ph: 'VD: 150.000đ/phòng' })}
          </div>
          <label class="field"><span>Gửi xe</span><input class="input" name="parking_fee" value="${v('parking_fee')}" placeholder="VD: Miễn phí 1 xe, 100.000đ/xe thứ 2">
            <span class="ph-chips" style="margin-top:6px">${PARKING_QUICK.map((p) => `<button type="button" data-park="${esc(p)}">${esc(p)}</button>`).join('')}</span></label>
        </div>

        <div class="box"><h3>${icon('area')} Diện tích & kết cấu</h3>
          <div class="grid-3">
            ${inp('area', 'Diện tích (m²) *', { type: 'number', attrs: 'min="0" step="0.5" required inputmode="decimal"', ph: 'VD: 25' })}
            ${inp('bedrooms', 'Số phòng ngủ', { type: 'number', attrs: 'min="0"' })}
            ${inp('bathrooms', 'Số WC', { type: 'number', attrs: 'min="0"' })}
            ${inp('max_people', 'Số người ở tối đa', { type: 'number', attrs: 'min="0"' })}
            ${inp('floor', 'Tầng', { ph: 'VD: Tầng 3' })}
          </div>
        </div>

        <div class="box"><h3>${icon('pin')} Địa chỉ</h3>
          ${inp('address', 'Số nhà, tên đường *', { ph: 'VD: 45 Nguyễn Gia Trí', attrs: 'required' })}
          <div class="grid-3">
            ${inp('ward', 'Phường / Xã', { ph: 'VD: Phường 25' })}
            ${inp('district', 'Quận / Huyện *', { ph: 'VD: Bình Thạnh', attrs: 'list="dlDistricts" required' })}
            ${inp('city', 'Tỉnh / Thành phố', { ph: 'VD: TP. Hồ Chí Minh' })}
          </div>
          <datalist id="dlDistricts">${districts.map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
          <p class="hint2" style="margin-top:0">Gõ thống nhất tên quận (VD: luôn ghi “Bình Thạnh”) để lọc theo khu vực chính xác. Mã phòng tự tạo theo quận: Bình Thạnh → BT-001.</p>
          <div class="geo-box">
            <div class="geo-head"><b>${icon('target')} Vị trí trên bản đồ</b> <span class="muted" id="geoState"></span></div>
            <p class="hint2" style="margin:4px 0 10px">Nhập vị trí <b>chính xác</b> – chỉ Admin và sale thấy (để dẫn khách). Trang khách chỉ hiện vị trí <b>tương đối</b>, tự lệch 50–100m bám theo đường đi được. Cách nhanh nhất: mở Google Maps, giữ chuột vào đúng vị trí → copy link hoặc toạ độ rồi dán vào ô dưới. Để trống: phòng hiện ở vị trí gần đúng theo quận.</p>
            <div class="geo-row">
              <input class="input" id="geoPaste" placeholder="Dán link Google Maps hoặc toạ độ, VD: 10.8045, 106.7148">
              <button type="button" class="btn btn-sm btn-soft" id="geoFind" title="Tìm toạ độ theo địa chỉ đã nhập (OpenStreetMap)">${icon('search')} Tìm theo địa chỉ</button>
              <button type="button" class="btn btn-sm btn-soft" id="geoPick">${icon('map')} Chọn trên bản đồ</button>
            </div>
            <div class="grid-2" style="margin-top:10px">
              <label class="field"><span>Vĩ độ (lat)</span><input class="input" name="lat" value="${esc(l.lat_raw ?? '')}" inputmode="decimal" placeholder="10.80…"></label>
              <label class="field"><span>Kinh độ (lng)</span><input class="input" name="lng" value="${esc(l.lng_raw ?? '')}" inputmode="decimal" placeholder="106.71…"></label>
            </div>
            <div id="geoMap" class="geo-map" hidden></div>
          </div>
        </div>

        <div class="box"><h3>${icon('sparkle')} Tiện ích <small style="color:var(--muted);font-weight:500">(bấm để chọn)</small></h3>
          <div class="amen-pick">${ST.site.amenities.map((a) => `<label><input type="checkbox" name="amenities" value="${a.id}" ${(l.amenities || []).includes(a.id) ? 'checked' : ''}>${icon(a.icon)} ${esc(a.name)}</label>`).join('')}</div>
        </div>

        <div class="box"><div class="box-head"><h3>${icon('book')} Mô tả chi tiết</h3><button type="button" class="btn btn-sm btn-soft" id="tplBtn">${icon('zap')} Chèn mẫu mô tả</button></div>
          <textarea class="input" name="description" rows="10" placeholder="Mô tả vị trí, nội thất, quy định, ưu điểm của phòng…">${v('description')}</textarea>
        </div>
      </div>

      <div class="form-side">
        <div class="box"><h3>${icon('settings')} Tình trạng</h3>
          <div class="status-pick">${Object.entries(STATUS).map(([k, t]) => `<label><input type="radio" name="status" value="${k}" ${k === l.status ? 'checked' : ''}><span class="pill ${{ available: 'ok', soon: 'warn', rented: 'off', hidden: 'hid' }[k]}" style="background:none;padding:0"></span>${t}</label>`).join('')}</div>
          <div id="soonBox" style="margin-top:12px">${inp('available_from', 'Trống từ ngày', { type: 'date' })}</div>
          <p class="hint2" style="margin:4px 0 12px">“Đang ẩn” = khách không thấy trên web. “Sắp trống” vẫn hiện trên web kèm ngày trống.</p>
          <label class="switch"><input type="checkbox" name="featured" ${l.featured ? 'checked' : ''}> Phòng nổi bật (hiện ở trang chủ)</label>
        </div>
        <div class="box"><h3>${icon('key')} Nội bộ <small class="muted" style="font-weight:500">(khách không thấy)</small></h3>
          <div class="grid-2">${inp('owner_name', 'Chủ nhà', { ph: 'VD: Anh Minh' })}${inp('owner_phone', 'SĐT chủ nhà', { type: 'tel', ph: '0912…' })}</div>
          ${inp('commission', 'Hoa hồng', { ph: 'VD: 50% tháng đầu' })}
          <label class="field"><span>Ghi chú nội bộ</span><textarea class="input" name="note" style="min-height:70px" placeholder="VD: Chìa khoá ở bảo vệ, chủ chỉ nghe máy buổi chiều">${v('note')}</textarea></label>
        </div>
        <div class="box"><h3>${icon('user')} Người dẫn xem phòng</h3>
          ${inp('contact_name', 'Tên hiển thị cho khách', { ph: s.site_name })}
          ${inp('contact_phone', 'Số điện thoại / Zalo', { ph: s.hotline, type: 'tel' })}
          <p class="hint2" style="margin:0">Để trống sẽ dùng hotline chung: ${esc(s.hotline)}</p>
        </div>
        <div class="box save-bar">
          <button class="btn btn-primary btn-lg" type="submit">${icon('check')} ${id ? 'Lưu thay đổi' : 'Lưu phòng'}</button>
          ${id ? `<button type="button" class="btn btn-soft" id="composeOne">${icon('share')} Tạo bài đăng</button>
            <button type="button" class="btn btn-ghost" id="dupBtn">${icon('copy')} Nhân bản (phòng tương tự)</button>
            <a class="btn btn-ghost" href="/phong/${esc(l.slug)}" target="_blank">${icon('eye')} Xem trên trang web</a>` : ''}
          <a class="btn btn-ghost" href="#/">Quay lại giỏ hàng</a>
          ${id ? `<small style="color:var(--muted);text-align:center">Mã <b>${esc(l.code)}</b> · ${l.views} lượt xem · kiểm tra ${timeAgo(l.checked_at)}</small>
            <button type="button" class="btn btn-danger btn-sm" id="delBtn">${icon('trash')} Xoá phòng</button>` : ''}
        </div>
      </div>
    </form>`;

    const f = $('#lf');
    f.addEventListener('input', () => { ST.dirty = true; });
    const moneyHints = () => $$('[data-money]').forEach((el) => { const n = +f[el.dataset.money].value; el.textContent = n ? '= ' + priceShort(n) + (n < 100000 ? ' – bạn có nhập thiếu số 0?' : '') : ''; });
    const soonToggle = () => { $('#soonBox').hidden = f.status.value !== 'soon'; };
    f.addEventListener('input', moneyHints); f.addEventListener('change', soonToggle); moneyHints(); soonToggle();
    f.addEventListener('click', (e) => { const b = e.target.closest('[data-park]'); if (b) { f.parking_fee.value = b.dataset.park; ST.dirty = true; } });
    const fillFromProject = () => {
      const name = f.project.value.trim();
      if (!name || !ADM.sharedOf || !(ST.projects || []).some((p) => p.name === name) && !(ST.rooms || []).some((r) => r.project === name)) return;
      const info = ADM.sharedOf(name); const done = [];
      for (const k of ['address', 'ward', 'district', 'city', 'owner_name', 'owner_phone', 'commission', 'contact_name', 'contact_phone', 'electricity_price', 'water_price', 'internet_fee', 'service_fee', 'parking_fee', 'album_url', 'highlights', 'description', 'note', 'video_url', 'price', 'deposit', 'area', 'max_people', 'lat', 'lng']) {
        const el = f[k]; if (!el || info[k] == null || info[k] === '') continue;
        const defaulted = !id && ['electricity_price', 'water_price', 'internet_fee', 'max_people'].includes(k);
        if (!el.value.trim() || (defaulted && el.value === String(l[k] ?? ''))) { el.value = info[k]; done.push(k); }
      }
      if (info.category_id && !f.category_id.value) { f.category_id.value = info.category_id; done.push('category_id'); }
      if (info.amenities?.length && !$$('input[name=amenities]:checked', f).length) { info.amenities.forEach((a) => { const c = $(`input[name=amenities][value="${a}"]`, f); if (c) c.checked = true; }); done.push('amenities'); }
      if (done.length) { ST.dirty = true; moneyHints(); toast(`Đã điền ${done.length} ô từ thông tin chung của dự án “${name}”`, 'success'); }
    };
    f.project.addEventListener('change', fillFromProject);
    $('#tplBtn').onclick = async () => {
      const ta = f.description;
      if (ta.value.trim() && !(await confirmBox('Chèn mẫu mô tả?', 'Mẫu sẽ được thêm vào cuối phần mô tả hiện có.', 'Chèn mẫu'))) return;
      ta.value += (ta.value ? '\n\n' : '') + `📍 VỊ TRÍ\n• Cách chợ / siêu thị … phút\n• Gần trường …, công ty …\n\n🏠 PHÒNG\n• Diện tích ${f.area.value || '…'}m², ${f.bedrooms.value || 1} phòng ngủ\n• Nội thất: giường, tủ quần áo, máy lạnh…\n\n📋 QUY ĐỊNH\n• Giờ giấc: tự do, có khoá vân tay\n• Hợp đồng tối thiểu 6 tháng, cọc 1 tháng\n\n📞 Liên hệ ${f.contact_phone.value || s.hotline} để xem phòng miễn phí.`;
      ST.dirty = true; ta.focus();
    };
    if (!id) {
      $('#pasteGo').onclick = () => {
        const txt = $('#pasteTxt').value.trim();
        if (!txt) return toast('Hãy dán nội dung tin đăng trước', 'error');
        const d = ADM.parseRoomText(txt);
        const filled = [];
        const put = (k, val) => { if (val === undefined || val === null || val === '' || !f[k]) return; f[k].value = val; filled.push(k); };
        put('title', d.title); put('price', d.price); put('deposit', d.deposit); put('area', d.area); put('address', d.address); put('ward', d.ward);
        put('district', d.district); put('max_people', d.max_people); put('bedrooms', d.bedrooms); put('electricity_price', d.electricity_price);
        put('water_price', d.water_price); put('internet_fee', d.internet_fee); put('service_fee', d.service_fee); put('parking_fee', d.parking_fee);
        put('owner_phone', d.owner_phone); put('code', d.code); put('project', d.project); put('category_id', d.category_id);
        if (!f.description.value.trim()) put('description', txt);
        (d.amenities || []).forEach((aid) => { const c = $(`input[name=amenities][value="${aid}"]`, f); if (c) c.checked = true; });
        if (d.amenities?.length) filled.push('amenities');
        if (d.status) { const r = $(`input[name=status][value="${d.status}"]`, f); if (r) r.checked = true; soonToggle(); }
        ST.dirty = true; moneyHints();
        $('#pasteMsg').textContent = filled.length ? `Đã điền ${filled.length} mục – hãy kiểm tra lại trước khi lưu.` : 'Không nhận ra thông tin nào, hãy nhập tay.';
        toast(filled.length ? 'Đã tự điền thông tin' : 'Không nhận ra thông tin', filled.length ? 'success' : 'error');
      };
    } else {
      $('#composeOne').onclick = () => ADM.openCompose?.([l]);
      $('#dupBtn').onclick = async () => {
        if (!confirmLeave()) return;
        try { const r = await call(`/api/admin/listings/${id}/duplicate`, { method: 'POST' }); ST.dirty = false; invalidate(); toast('Đã tạo bản sao (đang ẩn) kèm ảnh. Hãy sửa mã/giá rồi chuyển sang “Còn trống”.', 'success'); location.hash = '#/listings/' + r.id; } catch (err) { toast(err.message, 'error'); }
      };
      $('#delBtn').onclick = async () => {
        if (!(await confirmBox('Xoá phòng?', `Phòng “${l.title}” và toàn bộ hình ảnh sẽ bị xoá vĩnh viễn. Nếu chỉ muốn tạm ẩn, hãy chọn “Đang ẩn”.`, 'Xoá vĩnh viễn'))) return;
        try { await call('/api/admin/listings/' + id, { method: 'DELETE' }); ST.dirty = false; invalidate(); toast('Đã xoá phòng', 'success'); location.hash = '#/'; } catch (err) { toast(err.message, 'error'); }
      };
    }

    bindGeo(f, l);
    const vidChips = () => {
      const links = f.video_url.value.split(/[\s,]+/).filter((x) => /^https?:\/\//i.test(x) || /^[\w-]+(\.[\w-]+)+\/\S/.test(x));
      $('#vidChips').innerHTML = links.slice(0, 5).map((x) => `<a class="chip" href="${esc(/^https?:/i.test(x) ? x : 'https://' + x)}" target="_blank" rel="noopener">${icon('eye')} ${esc(D.videoLabel(x))}</a>`).join('')
        + (links.length > 5 ? `<span class="muted">Chỉ lưu 5 link đầu</span>` : '');
    };
    f.video_url.addEventListener('input', vidChips); vidChips();

    const grid = $('#imgGrid');
    let dragIdx = null;
    const drawImages = () => {
      grid.innerHTML = images.map((im, i) => `<div class="img-item ${im.uploading ? 'uploading' : ''}" draggable="${!im.uploading}" data-i="${i}" data-progress="${im.progress || 'Đang tải…'}">
        <img src="${esc(im.preview || im.thumb || '/uploads/' + (im.t || im.f))}" alt="">${i === 0 ? '<span class="cover-tag">Ảnh bìa</span>' : ''}
        ${im.uploading ? '' : `<div class="img-tools">${i ? `<button type="button" data-cover title="Đặt làm ảnh bìa">${icon('star')}</button>` : ''}<button type="button" class="del" data-rm title="Xoá ảnh">${icon('x')}</button></div>`}</div>`).join('');
    };
    drawImages();
    grid.addEventListener('click', (e) => {
      const it = e.target.closest('.img-item'); if (!it) return; const i = +it.dataset.i;
      if (e.target.closest('[data-rm]')) { images.splice(i, 1); ST.dirty = true; drawImages(); }
      if (e.target.closest('[data-cover]')) { images.unshift(images.splice(i, 1)[0]); ST.dirty = true; drawImages(); }
    });
    grid.addEventListener('dragstart', (e) => { const it = e.target.closest('.img-item'); if (!it) return; dragIdx = +it.dataset.i; it.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
    grid.addEventListener('dragover', (e) => { if (dragIdx === null) return; e.preventDefault(); $$('.drop-target', grid).forEach((x) => x.classList.remove('drop-target')); e.target.closest('.img-item')?.classList.add('drop-target'); });
    grid.addEventListener('drop', (e) => {
      e.preventDefault(); const it = e.target.closest('.img-item');
      if (it && dragIdx !== null) { const to = +it.dataset.i; images.splice(to, 0, images.splice(dragIdx, 1)[0]); ST.dirty = true; }
      dragIdx = null; drawImages();
    });
    grid.addEventListener('dragend', () => { dragIdx = null; drawImages(); });

    const dz = $('#dz'), fileIn = $('#fileIn');
    fileIn.onchange = () => { addFiles([...fileIn.files]); fileIn.value = ''; };
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { if (dragIdx !== null) return; e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, () => dz.classList.remove('over')));
    dz.addEventListener('drop', (e) => { if (dragIdx !== null) return; e.preventDefault(); addFiles([...e.dataTransfer.files]); });
    let queue = Promise.resolve();
    function addFiles(files) {
      files = files.filter((x) => /^image\//.test(x.type) || /\.(jpe?g|png|webp|heic)$/i.test(x.name));
      if (!files.length) return toast('Vui lòng chọn tệp hình ảnh', 'error');
      if (images.length + files.length > 30) { toast('Mỗi phòng tối đa 30 ảnh', 'error'); files = files.slice(0, Math.max(0, 30 - images.length)); }
      ST.dirty = true;
      for (const file of files) {
        const item = { uploading: true, preview: URL.createObjectURL(file), progress: 'Đang chờ…' };
        images.push(item);
        queue = queue.then(() => uploadOne(file, item));
      }
      drawImages();
    }
    async function uploadOne(file, item) {
      try {
        item.progress = 'Đang nén…'; drawImages();
        const [data, thumb] = await Promise.all([compress(file, 1600, 0.82), compress(file, 560, 0.75)]);
        item.progress = 'Đang tải lên…'; drawImages();
        const r = await call('/api/admin/upload', { method: 'POST', body: { data, thumb } });
        Object.assign(item, { f: r.f, t: r.t, thumb: r.thumb, uploading: false });
        URL.revokeObjectURL(item.preview); delete item.preview;
      } catch (e) {
        images = images.filter((x) => x !== item);
        toast(`Không tải được ảnh “${file.name}”: ${e.message}`, 'error');
      }
      drawImages();
    }

    f.onsubmit = async (e) => {
      e.preventDefault();
      if (images.some((i) => i.uploading)) return toast('Vui lòng chờ ảnh tải lên xong', 'error');
      const fd = new FormData(f);
      const body = Object.fromEntries(fd);
      body.amenities = fd.getAll('amenities').map(Number);
      body.featured = f.featured.checked;
      body.images = images.map(({ f: ff, t }) => ({ f: ff, t }));
      if (body.status !== 'soon' && !id) body.available_from = '';
      const req = [['title', 'Tiêu đề'], ['category_id', 'Loại phòng'], ['price', 'Giá thuê'], ['area', 'Diện tích'], ['address', 'Địa chỉ'], ['district', 'Quận / Huyện']];
      for (const [k, label] of req) if (!String(body[k] || '').trim()) { f[k].focus(); f[k].scrollIntoView({ block: 'center', behavior: 'smooth' }); return toast(`Vui lòng nhập “${label}”`, 'error'); }
      if (body.title.trim().length < 5) { f.title.focus(); return toast('Tiêu đề cần ít nhất 5 ký tự', 'error'); }
      if (body.status === 'soon' && !body.available_from) { f.available_from.focus(); return toast('Phòng “Sắp trống” cần chọn ngày trống', 'error'); }
      if (!images.length && body.status !== 'hidden' && !(await confirmBox('Phòng chưa có hình ảnh', 'Phòng có ảnh được khách xem nhiều hơn gấp nhiều lần. Bạn có thể lưu trước rồi thêm ảnh sau.', 'Vẫn lưu'))) return;
      const btn = $('button[type=submit]', f); btn.disabled = true;
      try {
        const r = await call(id ? '/api/admin/listings/' + id : '/api/admin/listings', { method: id ? 'PUT' : 'POST', body });
        ST.dirty = false; invalidate();
        toast(id ? 'Đã lưu thay đổi' : 'Đã thêm phòng vào giỏ hàng!', 'success');
        if (!id) location.hash = '#/listings/' + r.id; else vListingForm(id);
      } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
    };
  }

  function parseGeo(text) {
    const t = decodeURIComponent(String(text || ''));
    const pats = [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /[?&](?:q|ll|query|center|destination|mlat)=(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/,
      /mlat=(-?\d+\.\d+).*?mlon=(-?\d+\.\d+)/, /#map=\d+\/(-?\d+\.\d+)\/(-?\d+\.\d+)/, /(-?\d{1,2}\.\d{3,})\s*[,;\s]\s*(-?\d{2,3}\.\d{3,})/];
    for (const re of pats) {
      const m = re.exec(t);
      if (m) { const lat = +m[1], lng = +m[2]; if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)) return { lat, lng }; }
    }
    return null;
  }
  let leafletP = null;
  const loadLeaflet = () => leafletP || (leafletP = new Promise((res, rej) => {
    if (window.L) return res(window.L);
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/shared/vendor/leaflet/leaflet.css'; document.head.appendChild(css);
    const sc = document.createElement('script'); sc.src = '/shared/vendor/leaflet/leaflet.js'; sc.onload = () => res(window.L); sc.onerror = () => { leafletP = null; rej(new Error('Không tải được bản đồ')); };
    document.head.appendChild(sc);
  }));
  function bindGeo(f, l = {}) {
    const st = $('#geoState');
    let map = null, mk = null, pubMk = null;
    const saved = [l.lat_raw, l.lng_raw].join(',');
    const fix = (n) => Math.round(n * 1e6) / 1e6;
    const show = (move = true) => {
      const lat = parseFloat(f.lat.value), lng = parseFloat(f.lng.value);
      const ok = Number.isFinite(lat) && Number.isFinite(lng);
      const same = ok && saved === [f.lat.value, f.lng.value].join(',') && l.pub_lat != null;
      st.innerHTML = ok ? `· <a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" rel="noopener">kiểm tra trên Google Maps ${icon('external')}</a>
        ${same ? `<br><span class="pubgeo">${icon('eyeoff')} Khách thấy vị trí lệch <b>${l.pub_dist}m</b> ${l.pub_src === 'road' ? 'bám đường đi được' : '(tạm lệch ngẫu nhiên, sẽ bám đường khi tra được)'} – <a href="https://www.google.com/maps?q=${l.pub_lat},${l.pub_lng}" target="_blank" rel="noopener">xem</a></span>` : '<br><span class="pubgeo">Sau khi lưu, hệ thống tự tạo vị trí tương đối cho khách.</span>'}` : '· chưa có toạ độ (đang dùng vị trí gần đúng theo quận)';
      if (map && same && window.L && !pubMk) pubMk = L.circleMarker([l.pub_lat, l.pub_lng], { radius: 8, color: '#e8705a', fillOpacity: .35 }).addTo(map).bindTooltip('Vị trí khách thấy');
      if (pubMk && !same) { pubMk.remove(); pubMk = null; }
      if (map && ok) { const p = [lat, lng]; if (mk) mk.setLatLng(p); else mk = L.marker(p, { draggable: true }).addTo(map).on('dragend', () => { const q = mk.getLatLng(); set(q.lat, q.lng, false); }); if (move) map.setView(p, Math.max(map.getZoom(), 16)); }
    };
    const set = (lat, lng, move = true) => { f.lat.value = fix(lat); f.lng.value = fix(lng); ST.dirty = true; show(move); };
    $('#geoPaste').addEventListener('input', (e) => {
      const g = parseGeo(e.target.value);
      if (g) { set(g.lat, g.lng); e.target.value = ''; toast('Đã nhận toạ độ từ link', 'success'); }
      else if (/goo\.gl|maps\.app/.test(e.target.value)) toast('Link rút gọn không chứa toạ độ – hãy mở link rồi copy link đầy đủ trên thanh địa chỉ, hoặc giữ chuột vào vị trí để copy toạ độ', 'error');
    });
    f.lat.addEventListener('input', () => show()); f.lng.addEventListener('input', () => show());
    $('#geoFind').onclick = async () => {
      const q = [f.address.value, f.ward.value, f.district.value, f.city.value || 'Việt Nam'].filter((x) => x && x.trim()).join(', ');
      if (!f.address.value.trim() && !f.district.value.trim()) return toast('Hãy nhập địa chỉ trước', 'error');
      const b = $('#geoFind'); b.disabled = true;
      try {
        const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=vn&accept-language=vi&q=' + encodeURIComponent(q)).then((x) => x.json());
        if (!r.length) toast('Không tìm thấy địa chỉ này – hãy dán link Google Maps hoặc chọn trên bản đồ', 'error');
        else { set(+r[0].lat, +r[0].lon); toast('Đã tìm thấy – hãy kiểm tra lại vị trí', 'success'); }
      } catch { toast('Không kết nối được dịch vụ tìm địa chỉ', 'error'); }
      b.disabled = false;
    };
    $('#geoPick').onclick = async () => {
      const box = $('#geoMap');
      if (!box.hidden) { box.hidden = true; return; }
      box.hidden = false;
      try { await loadLeaflet(); } catch (e) { box.hidden = true; return toast(e.message, 'error'); }
      if (!map) {
        map = L.map(box).setView([10.7769, 106.7009], 12);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
        map.on('click', (e) => set(e.latlng.lat, e.latlng.lng, false));
      }
      setTimeout(() => { map.invalidateSize(); show(); }, 30);
      toast('Bấm vào bản đồ để đặt vị trí, kéo ghim để chỉnh', 'success');
    };
    show();
  }

  let webpOK = null;
  async function compress(file, max, q) {
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {
      src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Định dạng ảnh không được hỗ trợ (hãy dùng JPG/PNG)')); im.src = URL.createObjectURL(file); });
    }
    const w0 = src.width, h0 = src.height, k = Math.min(1, max / Math.max(w0, h0));
    const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(src, 0, 0, c.width, c.height);
    if (src.close) src.close();
    if (webpOK === null) webpOK = c.toDataURL('image/webp').startsWith('data:image/webp');
    return c.toDataURL(webpOK ? 'image/webp' : 'image/jpeg', q);
  }

  async function vLeads() {
    setTitle('Khách liên hệ', 'Khách gửi từ trang web – gọi lại càng sớm càng dễ chốt');
    const st = { status: '', q: '', page: 1 };
    $('#view').innerHTML = `<div class="box">
      <div class="box-head"><div class="tabs" id="tabs">${[['', 'Tất cả'], ...Object.entries(LEAD_STATUS)].map(([k, t]) => `<button data-s="${k}" class="${k === '' ? 'active' : ''}">${t}</button>`).join('')}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><input class="input" id="lq" type="search" placeholder="Tìm tên / SĐT…"><a class="btn btn-ghost" href="/api/admin/export-leads.csv">${icon('download')} Xuất Excel (CSV)</a></div></div>
      <div id="leadList"></div><nav class="pagination" id="pager"></nav></div>`;
    const load = async () => {
      const r = await call('/api/admin/leads?' + new URLSearchParams(Object.entries(st).filter(([, x]) => x)));
      $('#leadList').innerHTML = r.items.map((l) => `<div class="lead" data-id="${l.id}">
        <span class="avatar">${esc(l.name.trim().split(/\s+/).pop().charAt(0).toUpperCase())}</span>
        <div><div class="who"><b>${esc(l.name)}</b> · <a href="${telHref(l.phone)}" style="color:var(--primary);font-weight:600">${icon('phone')} ${esc(l.phone)}</a>
          ${l.email ? ` · <a href="mailto:${esc(l.email)}">${esc(l.email)}</a>` : ''}</div>
          <div class="sub" style="color:var(--muted);font-size:.85rem;margin-top:4px">
            <span class="badge ${l.type === 'visit' ? 'hot' : ''}" style="${l.type === 'visit' ? '' : 'background:var(--primary-50);color:var(--primary)'}">${l.type === 'visit' ? 'Hẹn xem phòng' : 'Liên hệ chung'}</span>
            ${l.listing_title ? ` · <a href="/phong/${esc(l.listing_slug)}" target="_blank" style="color:var(--ink-2)">${esc(l.listing_code)} – ${esc(l.listing_title)}</a>` : ''}
            ${l.visit_date ? ` · ${icon('calendar')} Muốn xem ngày <b>${new Date(l.visit_date).toLocaleDateString('vi-VN')}</b>` : ''} · ${dateTime(l.created_at)}</div>
          ${l.message ? `<div class="msg">${esc(l.message)}</div>` : ''}
          <textarea class="input note" data-note placeholder="Ghi chú chăm sóc khách (tự lưu)…" rows="1">${esc(l.note)}</textarea></div>
        <div class="lead-actions"><select class="status-select ${l.status}" data-status>${Object.entries(LEAD_STATUS).map(([k, x]) => `<option value="${k}" ${k === l.status ? 'selected' : ''}>${x}</option>`).join('')}</select>
          <div style="display:flex;gap:4px"><a class="btn btn-soft btn-sm" href="${zaloHref(l.phone)}" target="_blank" rel="noopener">${icon('chat')} Zalo</a><button class="btn btn-danger btn-icon" style="width:34px;height:34px" data-del title="Xoá">${icon('trash')}</button></div></div>
      </div>`).join('') || `<div class="empty" style="box-shadow:none"><div class="ic tone-1">${icon('inbox')}</div><h3>Chưa có khách liên hệ</h3><p>Khi khách gửi form “Đặt lịch xem phòng” hoặc “Liên hệ” trên trang web, thông tin sẽ hiện ở đây.</p></div>`;
      $('#pager').innerHTML = r.pages > 1 ? Array.from({ length: r.pages }, (_, i) => `<button data-p="${i + 1}" class="${i + 1 === r.page ? 'active' : ''}">${i + 1}</button>`).join('') : '';
      refreshBadges();
    };
    $('#tabs').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; $$('#tabs button').forEach((x) => x.classList.toggle('active', x === b)); st.status = b.dataset.s; st.page = 1; load(); };
    $('#lq').oninput = debounce((e) => { st.q = e.target.value; st.page = 1; load(); }, 300);
    $('#pager').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) { st.page = +b.dataset.p; load(); } };
    const list = $('#leadList');
    list.addEventListener('change', async (e) => {
      const lid = e.target.closest('.lead')?.dataset.id; if (!lid) return;
      try {
        if (e.target.matches('[data-status]')) { await call('/api/admin/leads/' + lid, { method: 'PATCH', body: { status: e.target.value } }); e.target.className = 'status-select ' + e.target.value; toast('Đã cập nhật', 'success'); refreshBadges(); }
        if (e.target.matches('[data-note]')) { await call('/api/admin/leads/' + lid, { method: 'PATCH', body: { note: e.target.value } }); toast('Đã lưu ghi chú', 'success'); }
      } catch (err) { toast(err.message, 'error'); }
    });
    list.addEventListener('click', async (e) => {
      if (!e.target.closest('[data-del]')) return;
      const lid = e.target.closest('.lead').dataset.id;
      if (!(await confirmBox('Xoá khách liên hệ?', 'Thông tin khách này sẽ bị xoá vĩnh viễn.', 'Xoá'))) return;
      try { await call('/api/admin/leads/' + lid, { method: 'DELETE' }); toast('Đã xoá', 'success'); load(); } catch (err) { toast(err.message, 'error'); }
    });
    await load();
  }

  async function vTaxonomy(type) {
    const isCat = type === 'categories';
    setTitle(isCat ? 'Danh mục loại phòng' : 'Tiện ích', isCat ? 'Loại hình phòng hiển thị cho khách lọc' : 'Biểu tượng tiện ích trên trang phòng');
    const rows = await call('/api/admin/' + type);
    await reloadSite();
    const counts = Object.fromEntries(ST.site.categories.map((c) => [c.id, c.count]));
    $('#view').innerHTML = `<div class="box">
      <div class="box-head"><p style="margin:0;color:var(--muted)">${isCat ? 'Danh mục giúp khách lọc theo loại hình (phòng trọ, căn hộ…). Số thứ tự nhỏ hiển thị trước.' : 'Tiện ích hiển thị dạng biểu tượng trong trang chi tiết phòng và là bộ lọc cho khách.'}</p>
        <button class="btn btn-primary" id="addBtn">${icon('plus')} Thêm ${isCat ? 'danh mục' : 'tiện ích'}</button></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Biểu tượng</th><th>Tên</th>${isCat ? '<th class="hide-md">Đường dẫn</th><th>Số phòng</th>' : ''}<th>Thứ tự</th><th></th></tr></thead>
      <tbody>${rows.map((r) => `<tr data-id="${r.id}"><td><span class="ic tone-0" style="width:40px;height:40px;border-radius:12px;display:grid;place-items:center">${icon(r.icon)}</span></td>
        <td><b>${esc(r.name)}</b>${r.description ? `<div class="sub">${esc(r.description)}</div>` : ''}</td>
        ${isCat ? `<td class="hide-md"><code>/tim-phong?category=${esc(r.slug)}</code></td><td>${counts[r.id] || 0}</td>` : ''}
        <td>${r.sort}</td><td><div class="actions"><button class="btn btn-ghost btn-icon" data-edit title="Sửa">${icon('edit')}</button><button class="btn btn-danger btn-icon" data-del title="Xoá">${icon('trash')}</button></div></td></tr>`).join('')}</tbody></table></div></div>`;
    const edit = (r = { sort: rows.length, icon: isCat ? 'home' : 'check' }) => {
      const m = modal(`<h3>${r.id ? 'Sửa' : 'Thêm'} ${isCat ? 'danh mục' : 'tiện ích'}</h3><form id="tf">
        <label class="field"><span>Tên *</span><input class="input" name="name" required value="${esc(r.name || '')}" placeholder="${isCat ? 'VD: Căn hộ studio' : 'VD: Khoá vân tay'}"></label>
        ${isCat ? `<label class="field"><span>Mô tả ngắn</span><input class="input" name="description" value="${esc(r.description || '')}"></label>` : ''}
        <label class="field"><span>Thứ tự hiển thị</span><input class="input" name="sort" type="number" value="${r.sort ?? 0}"></label>
        <div class="field"><span>Biểu tượng</span><div class="icon-pick">${ICON_CHOICES.map((ic) => `<label title="${ic}"><input type="radio" name="icon" value="${ic}" ${ic === r.icon ? 'checked' : ''}>${icon(ic)}</label>`).join('')}</div></div>
        <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary">${icon('check')} Lưu</button></div></form>`);
      $('[name=name]', m).focus();
      $('#tf', m).onsubmit = async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target));
        if (r.slug) body.slug = r.slug;
        try { await call(`/api/admin/${type}${r.id ? '/' + r.id : ''}`, { method: r.id ? 'PUT' : 'POST', body }); m.remove(); invalidate(); toast('Đã lưu', 'success'); vTaxonomy(type); } catch (err) { toast(err.message, 'error'); }
      };
    };
    $('#addBtn').onclick = () => edit();
    $('#view').onclick = async (e) => {
      const tr = e.target.closest('tr[data-id]'); if (!tr) return;
      const r = rows.find((x) => x.id === +tr.dataset.id);
      if (e.target.closest('[data-edit]')) edit(r);
      if (e.target.closest('[data-del]')) {
        if (!(await confirmBox(`Xoá “${r.name}”?`, isCat ? 'Chỉ xoá được danh mục chưa có phòng nào.' : 'Tiện ích này sẽ bị gỡ khỏi các phòng.', 'Xoá'))) return;
        try { await call(`/api/admin/${type}/${r.id}`, { method: 'DELETE' }); invalidate(); toast('Đã xoá', 'success'); vTaxonomy(type); } catch (err) { toast(err.message, 'error'); }
      }
    };
  }

  const PLACEHOLDERS = ['{ma}', '{tieu_de}', '{loai}', '{gia}', '{dien_tich}', '{nguoi}', '{dia_chi}', '{duong}', '{phuong}', '{quan}', '{du_an}', '{tien_ich}', '{noi_bat}', '{dien}', '{nuoc}', '{xe}', '{dich_vu}', '{coc}', '{trong_tu}', '{link}', '{album}'];
  ADM.PLACEHOLDERS = PLACEHOLDERS;
  async function vSettings() {
    setTitle('Cài đặt website', 'Thông tin trang web, liên hệ, pháp lý, khoá AI, mật khẩu, sao lưu');
    const s = await call('/api/admin/settings'); ST.settings = s;
    const F = fieldOf(s);
    $('#view').innerHTML = `
    ${ST.defaultPw ? `<div class="banner">${icon('alert')} <p>Bạn đang dùng mật khẩu mặc định. Hãy đổi ngay ở mục <b>Đổi mật khẩu</b> bên dưới.</p></div>` : ''}
    <div class="two-col">
      <form class="box" id="sf"><h3>${icon('home')} Thông tin trang web</h3>
        ${F('site_name', 'Tên thương hiệu', 'DACOPO')}
        ${F('tagline', 'Khẩu hiệu')}
        ${F('hero_title', 'Tiêu đề lớn ở trang chủ')}
        <label class="field"><span>Mô tả ngắn ở trang chủ</span><textarea class="input" name="hero_subtitle" style="min-height:80px">${esc(s.hero_subtitle)}</textarea></label>
        <label class="field"><span>Giới thiệu công ty (trang Liên hệ & chân trang)</span><textarea class="input" name="about">${esc(s.about)}</textarea></label>
        <h3 style="margin-top:20px">${icon('check')} Khối “Cam kết” ở trang chủ</h3>
        <p class="hint2" style="margin-top:-6px">Dải nền tối giữa trang chủ. Bọc chữ trong dấu sao để tô màu nổi bật, VD: <code>miễn là *ưng ý*</code>. Để trống cả tiêu đề và danh sách nếu muốn ẩn khối này.</p>
        ${F('promise_title', 'Tiêu đề', 'Ở đâu cũng được, miễn là *ưng ý*.')}
        <label class="field"><span>Lời mời ngắn (dưới tiêu đề)</span><textarea class="input" name="promise_text" style="min-height:60px">${esc(s.promise_text)}</textarea></label>
        <label class="field"><span>Các cam kết – mỗi dòng một ý, dạng <b>Tiêu đề | Mô tả</b> (tối đa 6 dòng)</span><textarea class="input" name="promise_items" id="promiseArea" style="min-height:120px" placeholder="Ảnh thật, giá thật | Mỗi phòng được kiểm tra định kỳ.">${esc(s.promise_items)}</textarea>
          <small>Có thể chèn <code>{gio_lam_viec}</code> và <code>{hotline}</code> – trang web tự điền theo thông tin liên hệ bên dưới.</small></label>
        <div class="promise-prev" id="promisePrev"></div>
        <h3 style="margin-top:20px">${icon('phone')} Thông tin liên hệ</h3>
        <div class="grid-2">${F('hotline', 'Hotline', '0909 000 000', 'tel')}${F('zalo', 'Số Zalo', '0909000000', 'tel')}${F('email', 'Email', '', 'email')}${F('working_hours', 'Giờ làm việc')}</div>
        ${F('address', 'Địa chỉ văn phòng')}
        ${F('facebook', 'Link Facebook (không bắt buộc)', 'https://facebook.com/…')}
        ${F('default_city', 'Tỉnh/Thành phố mặc định khi thêm phòng')}
        <button class="btn btn-primary">${icon('check')} Lưu cài đặt</button>
      </form>
      <div>
        <form class="box" id="trustf"><h3>${icon('shield')} Uy tín & thông tin pháp lý</h3>
          <p class="hint2" style="margin-top:-6px">Hiện ở chân trang và trang Liên hệ – ô nào để trống sẽ không hiển thị.</p>
          ${F('company_name', 'Tên công ty / hộ kinh doanh', 'VD: Công ty TNHH DACOPO')}
          <div class="grid-2">${F('tax_code', 'Mã số thuế', 'VD: 0312345678')}${F('legal_rep', 'Người đại diện', 'VD: Nguyễn Văn A')}</div>
          ${F('business_license', 'Giấy phép kinh doanh', 'VD: Số 0312345678 do Sở KH&ĐT TP.HCM cấp ngày 01/01/2020')}
          <label class="field"><span>Số phòng đã cho thuê trước khi dùng DACOPO</span><input class="input" name="stat_rented_base" type="number" min="0" value="${esc(s.stat_rented_base)}">
            <small>Trang chủ hiện “Phòng đã cho thuê” = số này + số lần bạn chuyển phòng sang <b>Đã thuê</b> (tự đếm). Chỉ nhập số thật.</small></label>
          <button class="btn btn-primary">${icon('check')} Lưu thông tin</button>
        </form>
        <form class="box" id="aif"><h3>${icon('bot')} Trợ lý AI nhập phòng</h3>
          <p class="hint2" style="margin-top:-6px">Trợ lý dùng Claude (Anthropic) để đọc thư mục phòng. Lấy khoá tại <b>console.anthropic.com</b> → API Keys. Khoá chỉ lưu trên máy chủ DACOPO, không hiện ra trang web.</p>
          <label class="field"><span>Khoá API Claude ${s.ai_env_key ? '<small class="pill ok" style="margin-left:6px">Đang dùng khoá trong biến môi trường</small>' : ''}</span>
            <input class="input" name="ai_api_key" type="password" autocomplete="off" value="${esc(s.ai_api_key)}" placeholder="sk-ant-…"></label>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary">${icon('check')} Lưu khoá</button>${s.ai_api_key ? `<button type="button" class="btn btn-ghost" id="aiClear">${icon('trash')} Xoá khoá</button>` : ''}<a class="btn btn-soft" href="${pmLink('#/assistant')}">${icon('bot')} Mở trợ lý</a></div>
        </form>
        <form class="box" id="pf"><h3>${icon('key')} Đổi mật khẩu</h3>
          <label class="field"><span>Mật khẩu hiện tại</span><input class="input" name="current" type="password" autocomplete="current-password" required></label>
          <label class="field"><span>Mật khẩu mới (ít nhất 6 ký tự)</span><input class="input" name="next" type="password" autocomplete="new-password" required minlength="6"></label>
          <label class="field"><span>Nhập lại mật khẩu mới</span><input class="input" name="next2" type="password" autocomplete="new-password" required></label>
          <button class="btn btn-accent">${icon('key')} Đổi mật khẩu</button>
        </form>
        <div class="box"><h3>${icon('download')} Dữ liệu & sao lưu</h3>
          <p style="color:var(--muted);font-size:.92rem">Toàn bộ dữ liệu (phòng, khách hàng, hình ảnh) nằm trong thư mục <code>data</code> cạnh chương trình. Để sao lưu đầy đủ, hãy <b>copy cả thư mục <code>data</code></b> sang USB / Google Drive định kỳ.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn btn-soft" href="/api/admin/backup">${icon('download')} Tải bản sao lưu (.json)</a>
            <a class="btn btn-soft" href="/api/admin/export-leads.csv">${icon('download')} Xuất danh sách khách</a>
          </div>
          <hr style="border:0;border-top:1px solid var(--line);margin:18px 0">
          <p style="font-size:.92rem;margin-bottom:10px"><b>Xoá dữ liệu mẫu</b><br><span style="color:var(--muted)">Xoá các phòng minh hoạ có sẵn khi mới cài đặt. Phòng bạn tự thêm không bị ảnh hưởng.</span></p>
          <button class="btn btn-danger" id="clearSamples">${icon('trash')} Xoá phòng mẫu</button>
        </div>
      </div>
    </div>`;
    const saveSettings = async (body, msg) => {
      try { await call('/api/admin/settings', { method: 'PUT', body }); invalidate(); await reloadSite(); ST.settings = null; toast(msg, 'success'); } catch (err) { toast(err.message, 'error'); }
    };
    $('#sf').onsubmit = (e) => { e.preventDefault(); saveSettings(Object.fromEntries(new FormData(e.target)), 'Đã lưu cài đặt'); };
    const prevPromise = () => {
      const items = D.promiseItems($('#promiseArea').value, { gio_lam_viec: $('#sf').working_hours.value, hotline: $('#sf').hotline.value });
      $('#promisePrev').innerHTML = items.length ? items.map((it, i) => `<div><span>${String(i + 1).padStart(2, '0')}</span><b>${esc(it.title)}</b>${it.text ? `<small>${esc(it.text)}</small>` : ''}</div>`).join('')
        : '<small style="color:var(--muted)">Không có cam kết nào – danh sách sẽ không hiển thị.</small>';
    };
    $('#sf').addEventListener('input', (e) => { if (['promise_items', 'working_hours', 'hotline'].includes(e.target.name)) prevPromise(); });
    prevPromise();
    $('#trustf').onsubmit = (e) => { e.preventDefault(); saveSettings(Object.fromEntries(new FormData(e.target)), 'Đã lưu thông tin uy tín & pháp lý'); };
    $('#aif').onsubmit = async (e) => { e.preventDefault(); await saveSettings({ ai_api_key: e.target.ai_api_key.value.trim() }, 'Đã lưu khoá API'); vSettings(); };
    $('#aiClear')?.addEventListener('click', async () => { await saveSettings({ ai_api_key: '' }, 'Đã xoá khoá API'); vSettings(); });
    $('#pf').onsubmit = async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
      if (d.next !== d.next2) return toast('Hai lần nhập mật khẩu mới không khớp', 'error');
      try { await call('/api/admin/password', { method: 'POST', body: d }); ST.defaultPw = false; e.target.reset(); toast('Đã đổi mật khẩu. Hãy ghi nhớ mật khẩu mới!', 'success'); vSettings(); } catch (err) { toast(err.message, 'error'); }
    };
    $('#clearSamples').onclick = async () => {
      if (!(await confirmBox('Xoá toàn bộ phòng mẫu?', 'Các phòng minh hoạ có sẵn sẽ bị xoá. Phòng bạn tự thêm vẫn giữ nguyên.', 'Xoá phòng mẫu'))) return;
      try { const r = await call('/api/admin/clear-samples', { method: 'POST' }); invalidate(); toast(`Đã xoá ${r.removed} phòng mẫu`, 'success'); refreshBadges(); } catch (err) { toast(err.message, 'error'); }
    };
  }

  async function vTemplates() {
    setTitle('Mẫu bài đăng', 'Tên, SĐT, hashtag, chữ ký và mẫu dùng khi bấm “Tạo bài đăng” trong giỏ hàng');
    const s = await call('/api/admin/settings'); ST.settings = s;
    const F = fieldOf(s);
    $('#view').innerHTML = `<div class="two-col"><div>
        <form class="box" id="postf"><h3>${icon('share')} Bài đăng & tin gửi khách</h3>
          <p class="hint2" style="margin-top:-6px">Dùng khi bấm <b>Tạo bài đăng</b> trong giỏ hàng.</p>
          <div class="grid-2">${F('post_name', 'Tên người đăng', 'VD: Ms. Linh DACOPO')}${F('post_phone', 'SĐT liên hệ trong bài', s.hotline, 'tel')}</div>
          <label class="switch" style="margin-bottom:12px"><input type="checkbox" name="post_zalo" ${s.post_zalo === '1' ? 'checked' : ''}> Ghi “(Zalo)” sau số điện thoại</label>
          ${F('post_hashtags', 'Hashtag cuối bài', '#chothuephong #phongtrohcm')}
          <label class="field"><span>Chữ ký cuối bài</span><textarea class="input" name="post_signature" style="min-height:60px" placeholder="VD: Hỗ trợ xem phòng 7h–21h, miễn phí dẫn xem.">${esc(s.post_signature)}</textarea></label>
          <label class="field"><span>Mẫu của tôi (mỗi phòng một khối) – để trống nếu dùng mẫu có sẵn</span><textarea class="input" name="post_template" id="tplArea" style="min-height:130px;font-family:ui-monospace,Consolas,monospace;font-size:.84rem" placeholder="🏠 {tieu_de}\n📍 {duong}, {phuong}, {quan}\n💰 {gia} · {dien_tich}\n✨ {tien_ich}">${esc(s.post_template)}</textarea></label>
          <div class="ph-chips" id="phChips" style="margin:-6px 0 14px">${PLACEHOLDERS.map((p) => `<button type="button" data-ph="${p}">${p}</button>`).join('')}</div>
          <button class="btn btn-primary">${icon('check')} Lưu mẫu bài</button>
        </form>
</div>
      <div class="box"><h3>${icon('info')} Các ô có thể chèn vào mẫu</h3>
        <p class="hint2">Bấm vào ô bên trái để chèn vào vị trí con trỏ. Mỗi phòng được chọn sẽ in ra một khối theo mẫu.</p>
        <ul class="ph-help">${[['{ma}', 'Mã phòng'], ['{tieu_de}', 'Tiêu đề / đặc điểm'], ['{gia}', 'Giá thuê'], ['{dien_tich}', 'Diện tích'], ['{dia_chi}', 'Địa chỉ đầy đủ'], ['{quan}', 'Quận'], ['{tien_ich}', 'Tiện ích'], ['{noi_bat}', 'Điểm nổi bật'], ['{dien} / {nuoc}', 'Giá điện, nước'], ['{coc}', 'Tiền cọc'], ['{link}', 'Link phòng trên web'], ['{album}', 'Link album ảnh']].map(([k, t]) => `<li><code>${k}</code> ${t}</li>`).join('')}</ul></div></div>`;
    const saveSettings = async (body, msg) => {
      try { await call('/api/admin/settings', { method: 'PUT', body }); ST.settings = null; toast(msg, 'success'); } catch (err) { toast(err.message, 'error'); }
    };
    $('#postf').onsubmit = (e) => {
      e.preventDefault(); const b = Object.fromEntries(new FormData(e.target));
      b.post_zalo = e.target.post_zalo.checked ? '1' : '0';
      saveSettings(b, 'Đã lưu mẫu bài đăng');
    };
    $('#phChips').onclick = (e) => {
      const b = e.target.closest('[data-ph]'); if (!b) return;
      const ta = $('#tplArea'); const p = ta.selectionStart ?? ta.value.length;
      ta.value = ta.value.slice(0, p) + b.dataset.ph + ta.value.slice(ta.selectionEnd ?? p);
      ta.focus(); ta.selectionStart = ta.selectionEnd = p + b.dataset.ph.length;
    };
  }

  function modal(html, cls = '') {
    const m = document.createElement('div');
    m.className = 'modal'; m.innerHTML = `<div class="modal-card ${cls}" role="dialog" aria-modal="true">${html}</div>`;
    const close = () => { m.remove(); removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) close(); });
    addEventListener('keydown', onKey);
    m.close = close;
    document.body.appendChild(m);
    return m;
  }
  function confirmBox(title, text, okText = 'Đồng ý') {
    return new Promise((resolve) => {
      const m = modal(`<h3>${esc(title)}</h3><p style="color:var(--muted)">${esc(text)}</p><div class="modal-actions"><button class="btn btn-ghost" data-no>Huỷ</button><button class="btn btn-danger" data-ok style="background:var(--danger);color:#fff">${esc(okText)}</button></div>`);
      const done = (v) => { m.close(); resolve(v); };
      $('[data-ok]', m).onclick = () => done(true);
      $('[data-no]', m).onclick = () => done(false);
      m.addEventListener('click', (e) => { if (e.target === m) resolve(false); });
      $('[data-ok]', m).focus();
    });
  }
  async function reloadSite() { ST.site = await api('/api/site'); }
  async function postSettings() { if (!ST.settings) ST.settings = await call('/api/admin/settings'); return ST.settings; }

  Object.assign(ADM, { remindBar, ST, STATUS, call, modal, confirmBox, reloadSite, setTitle, refreshBadges, loadRooms, invalidate, isStale, daysAgo, checkedAt, postSettings, confirmLeave, compress, parseGeo });

  async function pmUrlWithCode(href) {
    const to = new URL(href, location.href);
    try {
      const r = await api('/api/auth/handoff-token', { method: 'POST' });
      return to.origin + to.pathname + to.search + '#handoff=' + r.token + (to.hash.startsWith('#/') ? '&' + to.hash.slice(1) : '');
    } catch { return to.href; }
  }
  const isPmLink = (href) => { const to = new URL(href, location.href); return to.origin !== location.origin && to.origin === new URL(U.pm, location.href).origin; };
  ADM.goPm = async (href) => { location.href = ST.user?.role === 'admin' && isPmLink(href) ? await pmUrlWithCode(href) : href; };
  if (!PM) document.addEventListener('click', async (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || ST.user?.role !== 'admin' || !isPmLink(a.href)) return;
    e.preventDefault();
    const w = a.target === '_blank' ? window.open('', '_blank') : null;
    const url = await pmUrlWithCode(a.href);
    if (w) { w.opener = null; w.location.href = url; } else location.href = url;
  });

  async function boot() {
    try {
      if (!ST.site) await reloadSite();
      if (!ST.user) {
        const me = async () => { const r = await api('/api/auth/me'); ST.user = r.user; ST.defaultPw = r.default_password; ST.backupLeft = r.backup_left; if (r.admin_url) U.admin = r.admin_url; };
        try { await me(); } catch (e) {
          if (e.status !== 401) throw e;
          const hm = PM && location.hash.match(/^#handoff=([a-f0-9]{48})(?:&(\/.*))?$/);
          if (hm) history.replaceState(null, '', location.pathname + location.search + '#' + (hm[2] || '/'));
          if (!PM || !(await api('/api/auth/handoff', { method: 'POST', body: hm ? { token: hm[1] } : {} }).then(me, () => false).then((x) => x !== false))) return renderLogin();
        }
      }
      if (PM && /^#handoff=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + '#' + ((location.hash.match(/&(\/.*)$/) || [])[1] || '/'));
      if (ST.user.must_change_pw) return D.forcePw(root, ST.user, () => { ST.defaultPw = false; boot(); });
      shell(); refreshBadges(); route(); D.track();
    } catch (e) {
      root.innerHTML = `<div class="login-wrap"><div class="login-card"><h3>${icon('alert')} Không kết nối được</h3><p>${esc(e.message)}</p><button class="btn btn-primary" id="retryBtn">Thử lại</button></div></div>`;
      $('#retryBtn').onclick = () => location.reload();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
