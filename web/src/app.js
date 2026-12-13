(function () {
  'use strict';
  const { icon, esc, priceShort, money, timeAgo, api, toast, debounce, $, $$, telHref, zaloHref, logo } = D;
  const page = document.body.dataset.page;
  const main = $('#main') || document.createElement('main');
  let SITE = null;
  const noBullets = (t) => String(t || '').replace(/^[ \t]*(?:[•●▪◦►·]+[ \t]*|[\-–—*+]+[ \t]+)/gm, '');

  const FAV_KEY = 'dacopo_favs';
  const favs = () => { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch { return []; } };
  const isFav = (id) => favs().includes(id);
  function toggleFav(id) {
    const f = favs(); const i = f.indexOf(id);
    if (i >= 0) f.splice(i, 1); else f.unshift(id);
    localStorage.setItem(FAV_KEY, JSON.stringify(f.slice(0, 100)));
    updateFavCount();
    toast(i >= 0 ? 'Đã bỏ khỏi danh sách yêu thích' : 'Đã lưu vào yêu thích ❤');
    return i < 0;
  }
  function updateFavCount() { const n = favs().length; $$('.fav-count').forEach((el) => { el.textContent = n; el.hidden = !n; }); }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fav]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const on = toggleFav(Number(b.dataset.fav));
    $$(`[data-fav="${b.dataset.fav}"]`).forEach((x) => { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    if (page === 'favorites' && !on) renderFavorites();
  });

  const CMP_KEY = 'dacopo_compare', CMP_MAX = 3;
  const cmpList = () => { try { return (JSON.parse(localStorage.getItem(CMP_KEY)) || []).filter((x) => x && x.id); } catch { return []; } };
  const inCmp = (id) => cmpList().some((x) => x.id === id);
  function toggleCmp(item) {
    let l = cmpList();
    if (l.some((x) => x.id === item.id)) l = l.filter((x) => x.id !== item.id);
    else {
      if (l.length >= CMP_MAX) { toast(`Chỉ so sánh tối đa ${CMP_MAX} phòng – bỏ bớt một phòng trước nhé`, 'error'); return null; }
      l.push(item);
    }
    localStorage.setItem(CMP_KEY, JSON.stringify(l));
    compareBar();
    return l.some((x) => x.id === item.id);
  }
  function compareBar() {
    const l = cmpList();
    let bar = $('#cmpBar');
    $$('[data-cmp]').forEach((x) => { const on = inCmp(+x.dataset.cmp); x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    if (page === 'compare' || !l.length) { bar?.remove(); document.body.classList.remove('has-cmp'); return; }
    if (!bar) { bar = document.createElement('div'); bar.id = 'cmpBar'; bar.className = 'cmp-bar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'So sánh phòng'); document.body.appendChild(bar); }
    document.body.classList.add('has-cmp');
    bar.innerHTML = `<div class="cmp-items">${l.map((x) => `<span class="cmp-item">${x.thumb ? `<img src="${esc(x.thumb)}" alt="">` : `<i>${icon('image')}</i>`}<span>${esc(x.title)}</span><button data-cmp-del="${x.id}" aria-label="Bỏ khỏi so sánh">${icon('x')}</button></span>`).join('')}
      ${Array.from({ length: CMP_MAX - l.length }, () => '<span class="cmp-item empty">+ Thêm phòng</span>').join('')}</div>
      <div class="cmp-actions"><button class="btn btn-ghost btn-sm" data-cmp-clear>Xoá hết</button><a class="btn btn-primary btn-sm" href="/so-sanh">${icon('compare')} So sánh (${l.length})</a></div>`;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cmp]');
    if (b) {
      e.preventDefault(); e.stopPropagation();
      const on = toggleCmp({ id: +b.dataset.cmp, title: b.dataset.title || '', thumb: b.dataset.thumb || '' });
      if (on !== null) toast(on ? 'Đã thêm vào so sánh' : 'Đã bỏ khỏi so sánh');
      return;
    }
    const d = e.target.closest('[data-cmp-del]');
    if (d) { localStorage.setItem(CMP_KEY, JSON.stringify(cmpList().filter((x) => x.id !== +d.dataset.cmpDel))); compareBar(); if (page === 'compare') renderCompare(); return; }
    if (e.target.closest('[data-cmp-clear]')) { localStorage.removeItem(CMP_KEY); compareBar(); if (page === 'compare') renderCompare(); }
  });
  addEventListener('storage', (e) => { if (e.key === CMP_KEY) compareBar(); });
  const cmpBtn = (l, cls = 'cmp-btn') => `<button class="${cls} ${inCmp(l.id) ? 'on' : ''}" data-cmp="${l.id}" data-title="${esc(l.title)}" data-thumb="${esc(l.cover?.thumb || l.images?.[0]?.thumb || '')}" aria-pressed="${inCmp(l.id)}" title="Thêm vào so sánh">${icon('compare')}<span>So sánh</span></button>`;
  const stars = (n) => `<span class="stars" aria-label="${n} trên 5 sao">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= Math.round(n) ? 'on' : ''}">${icon('star')}</i>`).join('')}</span>`;
  const legalLines = (s) => [['Công ty', s.company_name], ['Mã số thuế', s.tax_code], ['Giấy phép kinh doanh', s.business_license], ['Người đại diện', s.legal_rep]].filter(([, v]) => String(v || '').trim());

  function header() {
    const s = SITE.settings;
    const links = [['/', 'Trang chủ', 'home'], ['/tim-phong', 'Tìm phòng', 'listings'], ['/ban-do', 'Bản đồ', 'map'], ['/lien-he', 'Liên hệ', 'contact'], ['/gop-y', 'Góp ý', 'complaint']];
    const cur = page;
    $('#header').outerHTML = `
    <header class="site-header" id="header">
      <div class="container nav">
        <a class="logo" href="/" aria-label="${esc(s.site_name)} – Trang chủ">${logo(s.site_name)}</a>
        <nav class="nav-links" id="navLinks">${links.map(([h, t, k]) => `<a href="${h}" class="${k === cur ? 'active' : ''}">${esc(t)}</a>`).join('')}</nav>
        <div class="nav-right">
          <a class="btn btn-ghost btn-icon fav-link" href="/yeu-thich" title="Phòng đã lưu" aria-label="Phòng đã lưu">${icon('heart')}<span class="fav-count" hidden>0</span></a>
          <a class="btn btn-primary btn-sm hide-sm" href="${telHref(s.hotline)}">${icon('phone')} ${esc(s.hotline)}</a>
          <button class="btn btn-ghost btn-icon menu-btn" id="menuBtn" aria-label="Mở menu">${icon('menu')}</button>
        </div>
      </div>
    </header>`;
    $('#menuBtn').onclick = () => $('#navLinks').classList.toggle('open');
    const hd = $('#header');
    addEventListener('scroll', () => hd.classList.toggle('scrolled', scrollY > 8), { passive: true });
    updateFavCount();
  }
  function footer() {
    const s = SITE.settings;
    $('#footer').outerHTML = `
    <footer class="site-footer"><div class="container">
      <div class="footer-grid">
        <div><h4>Về chúng tôi</h4><p style="margin:0 0 8px;color:var(--ink)">${esc(s.tagline)}</p><p style="font-size:.92rem;margin:0">${esc(s.about).slice(0, 170)}${(s.about || '').length > 170 ? '…' : ''}</p></div>
        <div><h4>Danh mục</h4><ul>${SITE.categories.map((c) => `<li><a href="/tim-phong?category=${c.slug}">${esc(c.name)}</a></li>`).join('')}</ul></div>
        <div><h4>Khu vực</h4><ul>${SITE.districts.slice(0, 7).map((d) => `<li><a href="/tim-phong?district=${encodeURIComponent(d.name)}">${esc(d.name)}</a></li>`).join('') || '<li>Đang cập nhật</li>'}</ul></div>
        <div><h4>Liên hệ</h4><ul>
          <li class="contact-line"><a href="${telHref(s.hotline)}">${esc(s.hotline)}</a></li>
          <li class="contact-line"><a href="mailto:${esc(s.email)}">${esc(s.email)}</a></li>
          <li class="contact-line"><span>${esc(s.address)}</span></li>
          <li class="contact-line"><span>${esc(s.working_hours)}</span></li>
        </ul></div>
      </div>
      ${legalLines(s).length ? `<div class="footer-legal">${legalLines(s).map(([k, v]) => `<span><small>${k}</small>${esc(v)}</span>`).join('')}</div>` : ''}
      <div class="footer-word">${logo(s.site_name)}
        <div class="footer-bottom"><span>© ${new Date().getFullYear()} ${esc(s.site_name)}. Bảo lưu mọi quyền.</span></div></div>
    </div></footer>`;
  }

  function statusBadge(l) {
    if (l.status === 'rented') return '<span class="badge rented">Đã cho thuê</span>';
    if (l.status === 'soon') {
      const d = l.available_from && new Date(l.available_from);
      return `<span class="badge soon">Sắp trống${d && !isNaN(d) ? ' ' + String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') : ''}</span>`;
    }
    return '<span class="badge ok">Còn trống</span>';
  }
  function card(l) {
    const fresh = Date.now() - new Date(l.created_at) < 3 * 864e5;
    const img = l.cover ? `<img src="${esc(l.cover.thumb)}" alt="${esc(l.title)}" loading="lazy" decoding="async">` : `<div style="display:grid;place-items:center;height:100%;color:var(--primary)">${icon('image')}</div>`;
    return `<article class="card">
      <div class="card-media">${img}
        <div class="badges">${statusBadge(l)}${l.featured ? `<span class="badge hot">${icon('zap')}Nổi bật</span>` : ''}${fresh ? '<span class="badge new">Mới</span>' : ''}${l.video_count ? `<span class="badge vid">${icon('play')}Video</span>` : ''}</div>
        <button class="fav-btn ${isFav(l.id) ? 'on' : ''}" data-fav="${l.id}" aria-label="Lưu phòng" aria-pressed="${isFav(l.id)}">${icon('heart')}</button>
        ${cmpBtn(l)}
        ${l.image_count > 1 ? `<span class="photo-count">${icon('image')}${l.image_count}</span>` : ''}
      </div>
      <div class="card-body">
        <span class="card-cat">${esc(l.category || 'Cho thuê')}</span>
        <h3 class="card-title"><a href="/phong/${esc(l.slug)}">${esc(l.title)}</a></h3>
        <div class="card-loc">${icon('pin')}${esc([l.district, l.city].filter(Boolean).join(', '))}</div>
        <div class="card-foot">
          <span class="price">${priceShort(l.price)}<small>/tháng</small></span>
          <span class="facts"><span>${icon('area')}${l.area}m²</span><span>${icon('bed')}${l.bedrooms}</span></span>
        </div>
      </div>
    </article>`;
  }
  const skeletons = (n) => Array.from({ length: n }, () => '<div class="skeleton sk-card"></div>').join('');
  const emptyBox = (title, text, action = '') => `<div class="empty"><div class="ic tone-0">${icon('search')}</div><h3>${title}</h3><p>${text}</p>${action}</div>`;

  const PRICE_PRESETS = [['', 2e6, 'Dưới 2 triệu'], [2e6, 4e6, '2 – 4 triệu'], [4e6, 7e6, '4 – 7 triệu'], [7e6, 12e6, '7 – 12 triệu'], [12e6, '', 'Trên 12 triệu']];

  function promiseBand(s) {
    const items = D.promiseItems(s.promise_items, { gio_lam_viec: s.working_hours || '8:00 – 21:00', hotline: s.hotline });
    if (!String(s.promise_title || '').trim() && !items.length) return '';
    return `<section class="dark-band"><div class="container ${items.length ? 'split' : ''}">
      <div class="reveal"><span class="kicker">Cam kết</span>${s.promise_title ? `<h2>${D.emph(s.promise_title)}</h2>` : ''}
        ${s.promise_text ? `<p class="band-lead">${esc(s.promise_text)}</p>` : ''}
        <div class="hero-actions" style="margin-top:22px"><a class="btn btn-primary btn-lg" href="${telHref(s.hotline)}">${icon('phone')} ${esc(s.hotline)}</a>
          ${s.zalo ? `<a class="btn btn-ghost btn-lg" href="${zaloHref(s.zalo)}" target="_blank" rel="noopener">${icon('chat')} Chat Zalo</a>` : ''}</div></div>
      ${items.length ? `<ol class="numlist reveal">${items.map((it, i) => `<li><span class="n">${String(i + 1).padStart(2, '0')}</span><b>${esc(it.title)}</b>${it.text ? `<p>${esc(it.text)}</p>` : ''}</li>`).join('')}</ol>` : ''}
    </div></section>`;
  }

  function reviewCard(r, withRoom = false) {
    return `<article class="review reveal in">
      <div class="review-top">${stars(r.rating)}${r.verified ? `<span class="badge ok" title="Số điện thoại người đánh giá trùng với khách đã liên hệ / xem phòng qua ${esc(SITE.settings.site_name)}">${icon('check')} Đã xác minh</span>` : ''}</div>
      <p>${esc(r.comment)}</p>
      <footer><span class="avatar">${esc(r.name.trim().split(/\s+/).pop().slice(0, 1).toUpperCase())}</span><div><b>${esc(r.name)}</b><small>${timeAgo(r.created_at)}${withRoom && r.listing_title ? ` · <a href="/phong/${esc(r.listing_slug)}">${esc(r.listing_title)}</a>` : ''}</small></div></footer>
      ${r.reply ? `<div class="review-reply"><b>${esc(SITE.settings.site_name)} phản hồi:</b> ${esc(r.reply)}</div>` : ''}
    </article>`;
  }

  async function renderHome() {
    const s = SITE.settings, st = SITE.stats;
    const words = esc(s.hero_title).split(' ');
    const title = words.length > 3 ? words.slice(0, -2).join(' ') + ' <span class="hl">' + words.slice(-2).join(' ') + '</span>' : words.join(' ');
    main.innerHTML = `
    <section class="hero"><div class="container">
      <div class="hero-grid">
        <div>
          <span class="eyebrow">Phòng & căn hộ cho thuê · <i>${st.available || 0} phòng đang trống</i></span>
          <h1>${title}</h1>
          <p class="lead">${esc(s.hero_subtitle)}</p>
          <div class="hero-actions"><a class="btn btn-primary btn-lg" href="/tim-phong">Khám phá phòng ${icon('arrow')}</a><a class="btn btn-ghost btn-lg" href="${telHref(s.hotline)}">${icon('phone')} ${esc(s.hotline)}</a></div>
          <div class="hero-stats">
            ${st.rented_total > 0 ? `<div><b>${st.rented_total.toLocaleString('vi-VN')}+</b><span>Phòng đã cho thuê</span></div>` : `<div><b>${st.total || 0}</b><span>Tin đăng</span></div>`}
            ${st.reviews?.count ? `<div><b>${String(st.reviews.avg).replace('.', ',')}<i class="hero-star">${icon('star')}</i></b><span>${st.reviews.count} đánh giá thật</span></div>` : `<div><b>${SITE.districts.length}</b><span>Khu vực</span></div>`}
            <div><b>${st.min_price ? priceShort(st.min_price) : '—'}</b><span>Giá chỉ từ</span></div>
          </div>
        </div>
        <figure class="hero-figure" id="heroVisual"><div class="ph skeleton"></div></figure>
      </div>
      <form class="search-box" id="heroSearch" role="search">
        <div class="sb-item"><label for="hq">Tìm kiếm</label><input id="hq" name="q" placeholder="Tên đường, quận, mã phòng…" autocomplete="off"></div>
        <div class="sb-item"><label for="hc">Loại hình</label><select id="hc" name="category"><option value="">Tất cả</option>${SITE.categories.map((c) => `<option value="${c.slug}">${esc(c.name)}</option>`).join('')}</select></div>
        <div class="sb-item"><label for="hp">Mức giá</label><select id="hp" name="price"><option value="">Mọi mức giá</option>${PRICE_PRESETS.map((p, i) => `<option value="${i}">${p[2]}</option>`).join('')}</select></div>
        <button class="btn btn-primary" type="submit">${icon('search')} Tìm phòng</button>
      </form>
    </div></section>

    <section class="section reveal"><div class="container split">
      <div><span class="kicker">Về ${esc(s.site_name)}</span><h2>Người bạn đồng hành<br>tìm chỗ ở <em>đáng tin</em></h2>
        <p class="lead" style="margin-top:18px">${esc(s.about || s.tagline)}</p></div>
      <ol class="numlist">
        <li><span class="n">01</span><b>Tìm & lọc phòng</b><p>Lọc theo khu vực, giá, diện tích, tiện ích. Hình ảnh thật, chi phí ghi rõ từng khoản.</p></li>
        <li><span class="n">02</span><b>Đặt lịch xem miễn phí</b><p>Chọn ngày phù hợp, nhân viên gọi xác nhận và dẫn bạn đi xem tận nơi.</p></li>
        <li><span class="n">03</span><b>Ký hợp đồng minh bạch</b><p>Tiền cọc, điện nước, phí dịch vụ được thống nhất bằng văn bản trước khi dọn vào.</p></li>
        <li><span class="n">04</span><b>Hỗ trợ khi đang thuê</b><p>Có vấn đề với phòng? Gọi hotline, chúng tôi làm việc với chủ nhà giúp bạn.</p></li>
      </ol>
    </div></section>

    <section class="section reveal" style="padding-top:0"><div class="container">
      <div class="section-head"><div><span class="kicker">Danh mục</span><h2>Bạn đang tìm loại chỗ ở nào?</h2></div><p>Từ phòng trọ sinh viên đến căn hộ dịch vụ cao cấp – chọn nhanh theo nhu cầu.</p></div>
      <div class="cat-grid">${SITE.categories.map((c, i) => `<a class="cat-card" href="/tim-phong?category=${c.slug}"><span class="no">${String(i + 1).padStart(2, '0')}</span><b>${esc(c.name)}</b><small>${c.count} tin</small><span class="go">${icon('arrow')}</span></a>`).join('')}</div>
    </div></section>

    <section class="section" style="padding-top:0"><div class="container">
      <div class="section-head reveal"><div><span class="kicker">Nổi bật</span><h2>Phòng được yêu thích</h2></div><a class="link-arrow" href="/tim-phong">Xem tất cả phòng ${icon('arrow')}</a></div>
      <div class="stagger" id="featured">${skeletons(4)}</div>
    </div></section>

    ${promiseBand(s)}

    ${st.reviews?.count ? `<section class="section" id="homeReviews"><div class="container">
      <div class="section-head reveal"><div><span class="kicker">Khách thuê nói gì</span><h2>Đánh giá <em>thật</em> từ người đã ở</h2></div>
        <p>${stars(st.reviews.avg)} <b>${String(st.reviews.avg).replace('.', ',')}/5</b> từ ${st.reviews.count} đánh giá. Mọi đánh giá đều được kiểm duyệt, không chỉnh sửa nội dung.</p></div>
      <div class="review-grid" id="reviewGrid"></div></div></section>` : ''}

    <section class="section"><div class="container">
      <div class="section-head reveal"><div><span class="kicker">Mới cập nhật</span><h2>Tin đăng mới nhất</h2></div><a class="link-arrow" href="/tim-phong?sort=latest">Xem thêm ${icon('arrow')}</a></div>
      <div class="cards" id="latest">${skeletons(8)}</div>
      ${SITE.districts.length ? `<div class="reveal" style="margin-top:64px;padding-top:28px;border-top:1px solid var(--line)"><span class="kicker">Tìm theo khu vực</span><div class="chips">${SITE.districts.map((d) => `<a class="chip" href="/tim-phong?district=${encodeURIComponent(d.name)}">${esc(d.name)} <small>${d.count}</small></a>`).join('')}</div></div>` : ''}
    </div></section>`;

    $('#heroSearch').onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target), p = new URLSearchParams();
      if (f.get('q')) p.set('q', f.get('q'));
      if (f.get('category')) p.set('category', f.get('category'));
      const pr = PRICE_PRESETS[f.get('price')];
      if (pr) { if (pr[0]) p.set('minPrice', pr[0]); if (pr[1]) p.set('maxPrice', pr[1]); }
      location.href = '/tim-phong' + (p.toString() ? '?' + p : '');
    };
    if (SITE.board) mountBoard($('#heroVisual'), SITE.board);
    reveal();

    const [feat, latest] = await Promise.all([
      api('/api/listings?featured=1&available=1&limit=4'),
      api('/api/listings?sort=latest&limit=8'),
    ]);
    const featItems = [...feat.items, ...latest.items.filter((l) => l.status !== 'rented' && !feat.items.some((f) => f.id === l.id))].slice(0, 4);
    $('#featured').innerHTML = featItems.map((l, i) => `<figure class="sg reveal" style="margin:0"><a href="/phong/${esc(l.slug)}">
        <div class="ph">${l.cover ? `<img src="${esc(l.cover.url)}" alt="${esc(l.title)}" loading="lazy">` : ''}<div class="badges">${statusBadge(l)}</div></div>
        <div class="figcap"><div><b>${esc(l.title)}</b><div class="price-line"><span class="price">${priceShort(l.price)}<small>/tháng</small></span><span>${l.area}m² · ${esc(l.district)}</span></div></div><span class="no">${String(i + 1).padStart(2, '0')}</span></div></a></figure>`).join('')
      || emptyBox('Chưa có tin đăng', 'Vào trang quản trị để thêm phòng đầu tiên.');
    $('#latest').innerHTML = latest.items.map(card).join('') || emptyBox('Chưa có tin đăng', 'Hãy quay lại sau nhé.');
    if ($('#reviewGrid')) api('/api/reviews?limit=6').then((r) => { if (!r.items.length) return $('#homeReviews').remove(); $('#reviewGrid').innerHTML = r.items.map((x) => reviewCard(x, true)).join(''); }).catch(() => {});
    const h = featItems.find((l) => l.cover);
    if (!SITE.board) $('#heroVisual').innerHTML = h
      ? `<a href="/phong/${esc(h.slug)}"><div class="ph"><img src="${esc(h.cover.url)}" alt="${esc(h.title)}"></div>
          <figcaption class="figcap"><div>${esc(h.title)}<small>${esc(h.district)} · ${priceShort(h.price)}/tháng</small></div><span class="no">01</span></figcaption></a>`
      : `<div class="ph">${icon('image')}</div>`;
    reveal();
  }

  function mountBoard(el, board) {
    const S = board.slides, n = S.length;
    const safeHref = (u) => /^(\/(?!\/)|https?:\/\/|tel:)/i.test(u || '') ? u : '';
    const ext = (u) => /^https?:/i.test(u) && !u.startsWith(location.origin);
    const open = (href) => href ? `a href="${esc(href)}" ${ext(href) ? 'target="_blank" rel="noopener"' : ''}` : 'div';
    el.classList.add('hboard');
    el.setAttribute('aria-roledescription', 'bảng tin'); el.setAttribute('aria-label', 'Bảng tin ' + SITE.settings.site_name);
    el.innerHTML = `<div class="hb-stage" style="--hb-ms:${board.interval * 1000}ms">
        ${S.map((x, i) => { const href = safeHref(x.link);
          return `<${open(href)} class="hb-slide ${i ? '' : 'on'}" aria-hidden="${i ? 'true' : 'false'}" ${i ? 'tabindex="-1"' : ''}>
            <img src="${esc(x.img)}" alt="${esc(x.title || 'Bảng tin ' + (i + 1))}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}>
            ${x.tag ? `<span class="hb-tag">${esc(x.tag)}</span>` : ''}</${href ? 'a' : 'div'}>`; }).join('')}
        ${n > 1 ? `<button class="hb-arrow prev" type="button" aria-label="Ảnh trước">${icon('left')}</button><button class="hb-arrow next" type="button" aria-label="Ảnh sau">${icon('right')}</button>
          <div class="hb-dots">${S.map((_, i) => `<button type="button" aria-label="Ảnh ${i + 1}" aria-current="${!i}" class="${i ? '' : 'on'}" data-go="${i}"></button>`).join('')}</div>
          <span class="hb-bar"><i></i></span>` : ''}
      </div>
      <figcaption class="figcap hb-cap" aria-live="polite"></figcaption>`;
    const slides = $$('.hb-slide', el), dots = $$('.hb-dots button', el), cap = $('.hb-cap', el), bar = $('.hb-bar i', el);
    let cur = 0, timer = null, paused = false;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function caption() {
      const x = S[cur], href = safeHref(x.link);
      cap.innerHTML = `<div>${x.title ? esc(x.title) : ''}${x.text ? `<small>${esc(x.text)}</small>` : ''}
        ${href ? `<${open(href).replace(/^a /, 'a class="link-arrow hb-btn" ')}>${esc(x.btn || 'Xem chi tiết')} ${icon('arrow')}</a>` : ''}</div>
        <span class="no">${String(cur + 1).padStart(2, '0')}${n > 1 ? `<small>/${String(n).padStart(2, '0')}</small>` : ''}</span>`;
    }
    function tick() {
      clearTimeout(timer);
      if (bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; bar.parentElement.classList.toggle('paused', paused || still); }
      if (n < 2 || paused || still) return;
      timer = setTimeout(() => { if (document.contains(el)) go(cur + 1); }, board.interval * 1000);
    }
    function go(i) {
      cur = (i + n) % n;
      slides.forEach((s, k) => { s.classList.toggle('on', k === cur); s.setAttribute('aria-hidden', k !== cur); s.tabIndex = k === cur ? 0 : -1; });
      dots.forEach((d, k) => { d.classList.toggle('on', k === cur); d.setAttribute('aria-current', k === cur); });
      caption(); tick();
    }
    caption(); tick();
    if (n < 2) return;
    $('.hb-arrow.prev', el).onclick = () => go(cur - 1);
    $('.hb-arrow.next', el).onclick = () => go(cur + 1);
    dots.forEach((d) => (d.onclick = () => go(+d.dataset.go)));
    const stage = $('.hb-stage', el);
    const pause = (v) => { paused = v; tick(); };
    stage.addEventListener('mouseenter', () => pause(true)); stage.addEventListener('mouseleave', () => pause(false));
    el.addEventListener('focusin', () => pause(true)); el.addEventListener('focusout', () => pause(false));
    document.addEventListener('visibilitychange', () => pause(document.hidden));
    let x0 = null;
    stage.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; paused = true; clearTimeout(timer); }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - (x0 ?? 0); paused = false;
      if (x0 !== null && Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1)); else tick();
      x0 = null;
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') go(cur - 1); if (e.key === 'ArrowRight') go(cur + 1); });
  }

  function reveal() {
    const els = $$('.reveal:not(.in)');
    if (!('IntersectionObserver' in window)) return els.forEach((e) => e.classList.add('in'));
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    els.forEach((e) => io.observe(e));
  }

  async function renderListings() {
    const params = new URLSearchParams(location.search);
    const state = Object.fromEntries(params);
    const catName = SITE.categories.find((c) => c.slug === state.category)?.name;
    main.innerHTML = `
    <div class="container page-head">
      <div class="crumbs"><a href="/">Trang chủ</a>/<span>Tìm phòng</span>${catName ? `/<span>${esc(catName)}</span>` : ''}</div>
      <h1 id="pageTitle">${esc(catName || 'Tất cả phòng cho thuê')}</h1>
    </div>
    <div class="container layout-filter" style="padding-bottom:30px">
      <aside class="filter-panel" id="filterPanel" aria-label="Bộ lọc">
        <div style="display:flex;justify-content:space-between;align-items:center"><h4 style="margin:0">Bộ lọc</h4>
          <span style="display:flex;gap:6px"><button class="btn btn-sm btn-ghost" id="resetF" type="button">Xoá lọc</button><button class="btn btn-sm btn-ghost btn-icon filter-toggle" id="closeF" type="button" aria-label="Đóng bộ lọc" style="width:34px;height:34px">${icon('x')}</button></span></div>
        <form id="filterForm">
          <h4>Từ khoá</h4><input class="input" name="q" placeholder="Đường, quận, mã phòng…" value="${esc(state.q || '')}">
          <h4>Loại hình</h4><select class="input" name="category"><option value="">Tất cả loại hình</option>${SITE.categories.map((c) => `<option value="${c.slug}" ${c.slug === state.category ? 'selected' : ''}>${esc(c.name)} (${c.count})</option>`).join('')}</select>
          <h4>Khu vực</h4><select class="input" name="district"><option value="">Tất cả khu vực</option>${SITE.districts.map((d) => `<option ${d.name === state.district ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>
          <h4>Khoảng giá (VNĐ/tháng)</h4>
          <div class="price-presets">${PRICE_PRESETS.map((p, i) => `<button type="button" class="chip" data-preset="${i}">${p[2]}</button>`).join('')}</div>
          <div class="grid-2" style="margin-top:10px"><input class="input" name="minPrice" type="number" min="0" step="100000" placeholder="Từ" value="${esc(state.minPrice || '')}"><input class="input" name="maxPrice" type="number" min="0" step="100000" placeholder="Đến" value="${esc(state.maxPrice || '')}"></div>
          <h4>Diện tích tối thiểu</h4>
          <select class="input" name="minArea"><option value="">Bất kỳ</option>${[15, 20, 25, 30, 40, 60, 80].map((a) => `<option value="${a}" ${String(a) === state.minArea ? 'selected' : ''}>Từ ${a} m²</option>`).join('')}</select>
          <h4>Tiện ích</h4>
          <div>${SITE.amenities.map((a) => `<label class="check"><input type="checkbox" name="amenities" value="${a.id}" ${(state.amenities || '').split(',').includes(String(a.id)) ? 'checked' : ''}> ${esc(a.name)}</label>`).join('')}</div>
          <button class="btn btn-primary btn-block filter-toggle" type="button" id="applyMobile" style="margin-top:16px">Xem kết quả</button>
        </form>
      </aside>
      <div>
        <div class="toolbar">
          <div style="display:flex;gap:10px;align-items:center"><button class="btn btn-ghost filter-toggle" id="openFilter">${icon('filter')} Bộ lọc</button><span class="count" id="count">Đang tải…</span></div>
          <label style="display:flex;gap:8px;align-items:center"><span class="label">Sắp xếp</span>
            <select class="input" id="sort" style="width:auto">
              ${[['newest', 'Đề xuất'], ['latest', 'Mới nhất'], ['price_asc', 'Giá thấp → cao'], ['price_desc', 'Giá cao → thấp'], ['area_desc', 'Diện tích lớn nhất'], ['popular', 'Xem nhiều nhất']].map(([v, t]) => `<option value="${v}" ${v === (state.sort || 'newest') ? 'selected' : ''}>${t}</option>`).join('')}
            </select></label>
        </div>
        <div class="cards" id="results">${skeletons(6)}</div>
        <nav class="pagination" id="pager" aria-label="Phân trang"></nav>
      </div>
    </div>
    <div class="backdrop" id="backdrop"></div>`;

    const form = $('#filterForm');
    const readForm = () => {
      const f = new FormData(form); const o = {};
      for (const k of ['q', 'category', 'district', 'minPrice', 'maxPrice', 'minArea']) if (f.get(k)) o[k] = f.get(k).trim();
      const am = f.getAll('amenities'); if (am.length) o.amenities = am.join(',');
      const sort = $('#sort').value; if (sort !== 'newest') o.sort = sort;
      return o;
    };
    const markPresets = () => {
      $$('[data-preset]').forEach((b) => {
        const p = PRICE_PRESETS[b.dataset.preset];
        const on = String(p[0]) === form.minPrice.value && String(p[1]) === form.maxPrice.value;
        b.classList.toggle('active', on); b.setAttribute('aria-pressed', on);
      });
      $$('#filterForm .input').forEach((el) => el.classList.toggle('has-val', !!el.value));
    };
    let reqId = 0;
    async function load(pageNo = 1, scroll = false) {
      const q = readForm(); if (pageNo > 1) q.page = pageNo;
      const qs = new URLSearchParams(q).toString();
      history.replaceState(null, '', '/tim-phong' + (qs ? '?' + qs : ''));
      const cn = SITE.categories.find((c) => c.slug === q.category)?.name;
      $('#pageTitle').textContent = cn || (q.district ? 'Phòng cho thuê tại ' + q.district : 'Tất cả phòng cho thuê');
      document.title = $('#pageTitle').textContent + ' – ' + SITE.settings.site_name;
      markPresets();
      const id = ++reqId;
      $('#results').style.opacity = '.5';
      try {
        const r = await api('/api/listings?limit=12&' + new URLSearchParams(q));
        if (id !== reqId) return;
        $('#count').innerHTML = `Tìm thấy <b>${r.total}</b> phòng`;
        $('#results').innerHTML = r.items.map(card).join('') || emptyBox('Không tìm thấy phòng phù hợp', 'Thử bớt điều kiện lọc hoặc mở rộng khoảng giá nhé.', '<button class="btn btn-soft" id="emptyReset">Xoá bộ lọc</button>');
        $('#emptyReset')?.addEventListener('click', reset);
        pager(r.page, r.pages);
        if (scroll) scrollTo({ top: 0, behavior: 'smooth' });
      } catch (e) { toast(e.message, 'error'); }
      $('#results').style.opacity = '';
    }
    function pager(p, n) {
      if (n <= 1) { $('#pager').innerHTML = ''; return; }
      const nums = [...new Set([1, p - 1, p, p + 1, n].filter((x) => x >= 1 && x <= n))].sort((a, b) => a - b);
      let html = `<button data-p="${p - 1}" ${p === 1 ? 'disabled' : ''} aria-label="Trang trước">${icon('left')}</button>`;
      nums.forEach((x, i) => { if (i && x - nums[i - 1] > 1) html += '<button disabled>…</button>'; html += `<button data-p="${x}" class="${x === p ? 'active' : ''}">${x}</button>`; });
      html += `<button data-p="${p + 1}" ${p === n ? 'disabled' : ''} aria-label="Trang sau">${icon('right')}</button>`;
      $('#pager').innerHTML = html;
    }
    function reset() { form.reset(); $$('input[type=checkbox]', form).forEach((c) => (c.checked = false)); form.q.value = ''; form.minPrice.value = ''; form.maxPrice.value = ''; form.category.value = ''; form.district.value = ''; form.minArea.value = ''; load(); }
    const debounced = debounce(() => load(), 350);
    form.addEventListener('input', (e) => (e.target.name === 'q' || e.target.type === 'number' ? debounced() : load()));
    form.addEventListener('submit', (e) => { e.preventDefault(); load(); });
    $('#sort').onchange = () => load();
    $('#resetF').onclick = reset;
    $('#pager').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b && !b.disabled) load(+b.dataset.p, true); };
    $$('[data-preset]').forEach((b) => (b.onclick = () => {
      const p = PRICE_PRESETS[b.dataset.preset];
      const same = b.classList.contains('active');
      form.minPrice.value = same ? '' : p[0]; form.maxPrice.value = same ? '' : p[1]; load();
    }));
    const panel = $('#filterPanel'), bd = $('#backdrop');
    const closeF = () => { panel.classList.remove('open'); bd.classList.remove('open'); };
    $('#openFilter').onclick = () => { panel.classList.add('open'); bd.classList.add('open'); };
    bd.onclick = closeF; $('#applyMobile').onclick = closeF; $('#closeF').onclick = closeF;
    load(Number(state.page) || 1);
  }

  async function renderDetail() {
    const key = decodeURIComponent(location.pathname.split('/').pop());
    main.innerHTML = `<div class="container" style="padding-top:30px"><div class="skeleton" style="height:430px"></div></div>`;
    let data;
    try { data = await api('/api/listings/' + encodeURIComponent(key)); } catch (e) {
      main.innerHTML = `<div class="container section">${emptyBox('Không tìm thấy phòng', esc(e.message), '<a class="btn btn-primary" href="/tim-phong">Xem phòng khác</a>')}</div>`; return;
    }
    const l = data.listing, s = SITE.settings;
    const amen = SITE.amenities;
    const imgs = l.images;
    const phone = l.contact_phone || s.hotline;
    const fullAddr = [l.address, l.ward, l.district, l.city].filter(Boolean).join(', ');
    document.title = `${l.title} – ${s.site_name}`;
    const shown = imgs.slice(0, 5);
    main.innerHTML = `
    <div class="container" style="padding-top:24px">
      <div class="crumbs"><a href="/">Trang chủ</a>/<a href="/tim-phong">Tìm phòng</a>/${l.category ? `<a href="/tim-phong?category=${esc(SITE.categories.find((c) => c.id === l.category_id)?.slug || '')}">${esc(l.category)}</a>/` : ''}<span>${esc(l.code)}</span></div>
      ${imgs.length ? `<div class="gallery n${Math.min(shown.length, 5)}">${shown.map((im, i) => `<button data-lb="${i}" aria-label="Xem ảnh ${i + 1}"><img src="${esc(i === 0 ? im.url : im.thumb)}" alt="${esc(l.title)} – ảnh ${i + 1}" ${i ? 'loading="lazy"' : ''}></button>`).join('')}
        ${imgs.length > 1 ? `<button class="btn btn-sm all-photos" data-lb="0" style="cursor:pointer">${icon('grid')} Xem tất cả ${imgs.length} ảnh</button>` : ''}</div>` : ''}
      <div class="detail-grid">
        <div>
          <div class="detail-title">
            <div>
              <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap"><span class="status-pill status-${l.status}">${{ rented: 'Đã cho thuê', soon: 'Sắp trống' + (l.available_from ? ' từ ' + new Date(l.available_from).toLocaleDateString('vi-VN') : '') }[l.status] || 'Còn trống'}</span>${l.featured ? `<span class="badge hot">${icon('zap')} Nổi bật</span>` : ''}<span class="badge" style="background:var(--surface-2)">${esc(l.category || '')}</span></div>
              <h1>${esc(l.title)}</h1>
              <div class="meta-row"><span>${icon('pin')}${esc(fullAddr)}</span><span>${icon('tag')}Mã: ${esc(l.code)}</span><span>${icon('eye')}${l.views} lượt xem</span><span>${icon('clock')}Cập nhật ${timeAgo(l.updated_at)}</span></div>
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn btn-ghost btn-icon fav-btn-lg ${isFav(l.id) ? 'on' : ''}" data-fav="${l.id}" aria-label="Lưu phòng" title="Lưu phòng" style="${isFav(l.id) ? 'color:var(--accent)' : ''}">${icon('heart')}</button>
              ${cmpBtn(l, 'btn btn-ghost cmp-btn-lg')}
              <button class="btn btn-ghost btn-icon" id="shareBtn" aria-label="Chia sẻ" title="Chia sẻ / sao chép link">${icon('share')}</button>
            </div>
          </div>
          <div class="keyfacts">
            <div class="keyfact"><span class="ic tone-1">${icon('money')}</span><div><small>Giá thuê</small><b>${priceShort(l.price)}</b></div></div>
            <div class="keyfact"><span class="ic tone-0">${icon('area')}</span><div><small>Diện tích</small><b>${l.area} m²</b></div></div>
            <div class="keyfact"><span class="ic tone-2">${icon('bed')}</span><div><small>P. ngủ / WC</small><b>${l.bedrooms} / ${l.bathrooms}</b></div></div>
            <div class="keyfact"><span class="ic tone-3">${icon('users')}</span><div><small>Số người ở</small><b>Tối đa ${l.max_people}</b></div></div>
          </div>
          ${l.highlights ? `<div class="panel hl"><span class="kicker" style="margin-bottom:8px">Điểm nổi bật</span><p style="margin:0;font-weight:700;font-size:1.2rem;line-height:1.45;letter-spacing:-.015em">${esc(l.highlights)}</p></div>` : ''}
          <div class="panel"><h3>${icon('book')} Mô tả chi tiết</h3><div class="desc">${esc(noBullets(l.description)) || 'Chưa có mô tả.'}</div></div>
          <div class="panel"><h3>${icon('money')} Chi phí hàng tháng</h3>
            <table class="cost-table"><tbody>
              <tr><td>Giá thuê</td><td style="color:var(--accent)">${money(l.price)}/tháng</td></tr>
              ${l.deposit ? `<tr><td>Tiền cọc</td><td>${money(l.deposit)}</td></tr>` : ''}
              ${l.electricity_price ? `<tr><td>Tiền điện</td><td>${esc(l.electricity_price)}</td></tr>` : ''}
              ${l.water_price ? `<tr><td>Tiền nước</td><td>${esc(l.water_price)}</td></tr>` : ''}
              ${l.internet_fee ? `<tr><td>Internet</td><td>${esc(l.internet_fee)}</td></tr>` : ''}
              ${l.service_fee ? `<tr><td>Phí dịch vụ / quản lý</td><td>${esc(l.service_fee)}</td></tr>` : ''}
              ${l.parking_fee ? `<tr><td>Gửi xe</td><td>${esc(l.parking_fee)}</td></tr>` : ''}
              ${l.floor ? `<tr><td>Tầng</td><td>${esc(l.floor)}</td></tr>` : ''}
              ${l.available_from ? `<tr><td>Có thể dọn vào</td><td>${new Date(l.available_from).toLocaleDateString('vi-VN')}</td></tr>` : ''}
            </tbody></table></div>
          <div class="panel"><h3>${icon('sparkle')} Tiện ích</h3>
            <div class="amenity-list">${amen.filter((a) => l.amenities.includes(a.id)).map((a) => `<div class="amenity"><span class="ic">${icon(a.icon)}</span>${esc(a.name)}</div>`).join('') || '<p style="color:var(--muted)">Chưa cập nhật tiện ích.</p>'}</div></div>
          ${(l.videos || []).length ? `<div class="panel" id="vidPanel"><h3>${icon('play')} Video phòng <small style="color:var(--muted);font-weight:500">(${l.videos.length})</small></h3>
            <div class="vid-list ${l.videos.length === 1 ? 'one' : ''}">${l.videos.map((v, i) => {
              const yt = v.kind === 'youtube' && v.embed ? v.embed.match(/embed\/([\w-]{11})/) : null;
              const playable = !!v.embed || v.kind === 'file';
              return `<div class="vid k-${esc(v.kind)} ${v.vertical ? 'vert' : ''}">
                ${playable ? `<button class="vid-play" type="button" data-play="${i}" ${yt ? `style="background-image:url(https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg)"` : ''}><span class="vp-ic">${icon('play')}</span><b>Xem video ${esc(v.label)}</b></button>`
                  : `<a class="vid-play" href="${esc(v.url)}" target="_blank" rel="noopener"><span class="vp-ic">${icon('play')}</span><b>Xem trên ${esc(v.label)}</b><small>Mở trong ứng dụng / tab mới</small></a>`}
                <a class="vid-open" href="${esc(v.url)}" target="_blank" rel="noopener">${icon('external')} Mở trên ${esc(v.label)}</a></div>`;
            }).join('')}</div></div>` : ''}
          <div class="panel"><h3>${icon('pin')} Vị trí</h3><p style="color:var(--muted)">${esc(fullAddr)}</p>
            <iframe class="map-frame" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Bản đồ" src="https://maps.google.com/maps?q=${encodeURIComponent(l.lat != null && !l.geo_approx ? l.lat + ',' + l.lng : fullAddr)}&z=16&output=embed"></iframe>
            <p class="map-note">${icon('info')} Vị trí trên bản đồ là vị trí tương đối (cách phòng khoảng 50–100m). Địa chỉ chính xác sẽ được gửi khi bạn hẹn xem phòng.</p>
            <a class="link-arrow" style="margin-top:12px" href="/ban-do?focus=${l.id}">${icon('map')} Xem các phòng lân cận trên bản đồ</a></div>
          <div class="panel" id="reviews"><h3>${icon('star')} Đánh giá của khách thuê</h3><div id="reviewList"><div class="skeleton" style="height:80px"></div></div>
            <details class="review-form-wrap"><summary class="btn btn-soft btn-sm">${icon('edit')} Viết đánh giá</summary>
              <form id="reviewForm" novalidate>
                <input type="text" name="website" tabindex="-1" autocomplete="off" style="display:none">
                <div class="field"><span>Bạn chấm mấy sao? *</span><div class="star-input" role="radiogroup" aria-label="Số sao">${[5, 4, 3, 2, 1].map((i) => `<label><input type="radio" name="rating" value="${i}" ${i === 5 ? 'checked' : ''}><i>${icon('star')}</i><span class="sr-only">${i} sao</span></label>`).join('')}</div></div>
                <div class="grid-2"><label class="field"><span>Họ tên *</span><input class="input" name="name" required autocomplete="name"></label>
                  <label class="field"><span>Số điện thoại * <small>(không hiển thị)</small></span><input class="input" name="phone" type="tel" required autocomplete="tel"></label></div>
                <label class="field"><span>Cảm nhận của bạn *</span><textarea class="input" name="comment" required placeholder="Phòng có đúng như ảnh không? Chủ nhà, an ninh, tiện ích thế nào…"></textarea></label>
                <button class="btn btn-primary" type="submit">${icon('check')} Gửi đánh giá</button>
                <small style="display:block;color:var(--muted);margin-top:8px">Đánh giá được hiển thị sau khi kiểm duyệt. Số điện thoại chỉ dùng để xác minh bạn là khách thật.</small>
              </form></details></div>
        </div>
        <aside>
          <div class="side-card" id="book">
            <div class="price">${money(l.price)}<small> /tháng</small></div>
            <div class="agent"><span class="avatar">${esc((l.contact_name || s.site_name).trim().slice(-1).toUpperCase() || 'D')}</span><div><b>${esc(l.contact_name || s.site_name)}</b><br><small style="color:var(--muted)">Phản hồi nhanh trong 15 phút</small></div></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:18px">
              <a class="btn btn-accent" href="${telHref(phone)}">${icon('phone')} Gọi ngay</a>
              <a class="btn btn-soft" href="${zaloHref(phone)}" target="_blank" rel="noopener">${icon('chat')} Zalo</a>
            </div>
            <h3 style="font-size:1rem">${icon('calendar')} Đặt lịch xem phòng miễn phí</h3>
            <form id="leadForm" novalidate>
              <input type="text" name="website" tabindex="-1" autocomplete="off" style="display:none">
              <label class="field"><span>Họ và tên *</span><input class="input" name="name" required autocomplete="name" placeholder="Nguyễn Văn A"></label>
              <label class="field"><span>Số điện thoại *</span><input class="input" name="phone" required type="tel" inputmode="tel" autocomplete="tel" placeholder="09xx xxx xxx"></label>
              <label class="field"><span>Ngày muốn xem</span><input class="input" name="visit_date" type="date" min="${new Date().toISOString().slice(0, 10)}"></label>
              <label class="field"><span>Lời nhắn</span><textarea class="input" name="message" style="min-height:70px" placeholder="Tôi muốn xem phòng vào buổi chiều…"></textarea></label>
              <button class="btn btn-accent btn-block" type="submit">${icon('check')} Gửi yêu cầu</button>
              <small style="display:block;text-align:center;color:var(--muted);margin-top:10px">Thông tin của bạn được bảo mật tuyệt đối</small>
            </form>
            <a class="report-link" href="/gop-y?ma=${encodeURIComponent(l.code || '')}">${icon('chat')} Phòng sai thông tin? Góp ý cho chúng tôi</a>
          </div>
        </aside>
      </div>
      ${data.similar.length ? `<section class="section" style="padding-bottom:0"><div class="section-head"><div><span class="kicker">Gợi ý</span><h2>Phòng tương tự</h2></div></div><div class="cards">${data.similar.map(card).join('')}</div></section>` : ''}
    </div>
    <div class="mobile-bar"><span class="price">${priceShort(l.price)}<small>/th</small></span><a class="btn btn-soft btn-sm" href="${telHref(phone)}">${icon('phone')} Gọi</a><a class="btn btn-accent btn-sm" href="#book">Đặt lịch xem</a></div>
    <div class="lightbox" id="lb" role="dialog" aria-label="Xem ảnh"><button class="lb-btn lb-close" aria-label="Đóng">${icon('x')}</button><button class="lb-btn lb-prev" aria-label="Ảnh trước">${icon('left')}</button><img alt=""><button class="lb-btn lb-next" aria-label="Ảnh sau">${icon('right')}</button><span class="lb-count"></span></div>`;
    document.body.classList.add('has-mobile-bar');

    const lb = $('#lb'); let cur = 0;
    const show = (i) => { cur = (i + imgs.length) % imgs.length; $('img', lb).src = imgs[cur].url; $('.lb-count', lb).textContent = `${cur + 1} / ${imgs.length}`; };
    const open = (i) => { show(i); lb.classList.add('open'); document.body.style.overflow = 'hidden'; };
    const close = () => { lb.classList.remove('open'); document.body.style.overflow = ''; };
    $$('[data-lb]').forEach((b) => (b.onclick = () => open(+b.dataset.lb)));
    $('.lb-close', lb).onclick = close; $('.lb-prev', lb).onclick = () => show(cur - 1); $('.lb-next', lb).onclick = () => show(cur + 1);
    lb.onclick = (e) => { if (e.target === lb) close(); };
    addEventListener('keydown', (e) => { if (!lb.classList.contains('open')) return; if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') show(cur - 1); if (e.key === 'ArrowRight') show(cur + 1); });
    let tx = 0; lb.addEventListener('touchstart', (e) => (tx = e.touches[0].clientX), { passive: true });
    lb.addEventListener('touchend', (e) => { const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) show(cur + (d < 0 ? 1 : -1)); });

    $('#shareBtn').onclick = async () => {
      const url = location.href;
      if (navigator.share) { try { await navigator.share({ title: l.title, url }); return; } catch {} }
      try { await navigator.clipboard.writeText(url); toast('Đã sao chép đường link phòng'); } catch { prompt('Sao chép link:', url); }
    };
    bindLeadForm($('#leadForm'), { listing_id: l.id, type: 'visit' });
    loadReviews(l.id);
    const vp = $('#vidPanel');
    if (vp) vp.addEventListener('click', (e) => {
      const b = e.target.closest('[data-play]'); if (!b) return;
      const v = l.videos[+b.dataset.play];
      const el = v.kind === 'file' ? Object.assign(document.createElement('video'), { src: v.url, controls: true, autoplay: true, playsInline: true })
        : Object.assign(document.createElement('iframe'), { src: v.embed + (v.kind === 'youtube' ? '&autoplay=1' : v.kind === 'tiktok' ? '&autoplay=1' : ''), title: 'Video phòng – ' + v.label, allowFullscreen: true, loading: 'lazy' });
      if (el.tagName === 'IFRAME') { el.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; el.referrerPolicy = 'strict-origin-when-cross-origin'; }
      el.className = 'vid-frame'; b.replaceWith(el);
    });
    $('#reviewForm').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target, d = Object.fromEntries(new FormData(f));
      if (d.name.trim().length < 2) { f.name.focus(); return toast('Vui lòng nhập họ tên', 'error'); }
      if (d.phone.replace(/\D/g, '').length < 9) { f.phone.focus(); return toast('Số điện thoại chưa đúng', 'error'); }
      if (d.comment.trim().length < 10) { f.comment.focus(); return toast('Hãy viết thêm vài dòng cảm nhận (ít nhất 10 ký tự)', 'error'); }
      const btn = $('button[type=submit]', f); btn.disabled = true;
      try {
        await api('/api/reviews', { method: 'POST', body: { ...d, listing_id: l.id } });
        f.innerHTML = `<div class="empty" style="padding:18px 10px"><div class="ic tone-2">${icon('check')}</div><h3>Cảm ơn bạn đã đánh giá!</h3><p>Đánh giá sẽ hiển thị sau khi được kiểm duyệt.</p></div>`;
      } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
    };
  }
  async function loadReviews(id) {
    try {
      const r = await api('/api/reviews?limit=20&listing_id=' + id);
      $('#reviewList').innerHTML = r.count
        ? `<div class="review-sum">${stars(r.avg)}<b>${String(r.avg).replace('.', ',')}/5</b><span>${r.count} đánh giá</span></div><div class="review-grid one">${r.items.map((x) => reviewCard(x)).join('')}</div>`
        : '<p style="color:var(--muted);margin:0 0 12px">Chưa có đánh giá nào cho phòng này. Bạn đã từng ở đây? Hãy chia sẻ cảm nhận để giúp người thuê sau.</p>';
    } catch { $('#reviewList').innerHTML = ''; }
  }

  function bindLeadForm(form, extra) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(form));
      if (!d.name.trim()) { form.name.focus(); return toast('Vui lòng nhập họ tên', 'error'); }
      if (d.phone.replace(/\D/g, '').length < 9) { form.phone.focus(); return toast('Số điện thoại chưa đúng', 'error'); }
      const btn = $('button[type=submit]', form) || $('button', form); if (btn) btn.disabled = true;
      try {
        await api('/api/leads', { method: 'POST', body: { ...d, ...extra } });
        form.innerHTML = `<div class="empty" style="padding:24px 10px"><div class="ic tone-2">${icon('check')}</div><h3>Đã gửi thành công!</h3><p>Chúng tôi sẽ gọi lại cho bạn trong thời gian sớm nhất.</p></div>`;
      } catch (err) { toast(err.message, 'error'); if (btn) btn.disabled = false; }
    };
  }

  async function renderFavorites() {
    const ids = favs();
    main.innerHTML = `<div class="container page-head"><div class="crumbs"><a href="/">Trang chủ</a>/<span>Yêu thích</span></div><h1>Phòng bạn đã lưu</h1><p style="color:var(--muted)">Danh sách được lưu trên trình duyệt của bạn.</p></div>
      <div class="container"><div class="cards" id="favList">${ids.length ? skeletons(Math.min(ids.length, 4)) : ''}</div></div>`;
    if (!ids.length) { $('#favList').outerHTML = emptyBox('Chưa có phòng nào được lưu', 'Bấm biểu tượng ♥ trên mỗi phòng để lưu lại và so sánh sau.', '<a class="btn btn-primary" href="/tim-phong">Khám phá phòng</a>'); return; }
    const r = await api('/api/listings?limit=60&ids=' + ids.join(','));
    $('#favList').innerHTML = r.items.map(card).join('') || emptyBox('Các phòng đã lưu không còn hiển thị', '', '');
  }

  function renderContact() {
    const s = SITE.settings;
    main.innerHTML = `<div class="container page-head"><div class="crumbs"><a href="/">Trang chủ</a>/<span>Liên hệ</span></div><h1>Liên hệ với ${esc(s.site_name)}</h1></div>
    <div class="container detail-grid" style="margin-top:10px">
      <div>
        <div class="panel"><h3>${icon('info')} Về chúng tôi</h3><p class="desc">${esc(s.about)}</p></div>
        <div class="keyfacts" style="grid-template-columns:1fr 1fr;margin-top:0">
          <a class="keyfact" href="${telHref(s.hotline)}"><span class="ic tone-1">${icon('phone')}</span><div><small>Hotline</small><b>${esc(s.hotline)}</b></div></a>
          <a class="keyfact" href="mailto:${esc(s.email)}"><span class="ic tone-0">${icon('mail')}</span><div><small>Email</small><b style="word-break:break-all">${esc(s.email)}</b></div></a>
          <div class="keyfact"><span class="ic tone-2">${icon('pin')}</span><div><small>Văn phòng</small><b>${esc(s.address)}</b></div></div>
          <div class="keyfact"><span class="ic tone-3">${icon('clock')}</span><div><small>Giờ làm việc</small><b>${esc(s.working_hours)}</b></div></div>
        </div>
        ${legalLines(s).length ? `<div class="panel legal-panel"><h3>${icon('shield')} Thông tin pháp lý</h3><dl>${legalLines(s).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>` : ''}
        <iframe class="map-frame" loading="lazy" title="Bản đồ văn phòng" src="https://maps.google.com/maps?q=${encodeURIComponent(s.address)}&z=15&output=embed"></iframe>
      </div>
      <aside><div class="side-card"><h3>${icon('chat')} Gửi lời nhắn</h3>
        <form id="contactForm" novalidate>
          <input type="text" name="website" tabindex="-1" autocomplete="off" style="display:none">
          <label class="field"><span>Họ và tên *</span><input class="input" name="name" required autocomplete="name"></label>
          <label class="field"><span>Số điện thoại *</span><input class="input" name="phone" type="tel" required autocomplete="tel"></label>
          <label class="field"><span>Email</span><input class="input" name="email" type="email" autocomplete="email"></label>
          <label class="field"><span>Nội dung</span><textarea class="input" name="message" placeholder="Tôi cần tìm phòng khu vực…, giá khoảng…"></textarea></label>
          <button type="submit" class="btn btn-primary btn-block">${icon('check')} Gửi liên hệ</button>
        </form></div>
        <div class="side-card"><h3>${icon('chat')} Góp ý cho ${esc(s.site_name)}</h3><p style="margin:0 0 12px;color:var(--muted);font-size:.92rem">Chưa hài lòng về phòng, chi phí, tiền cọc hay nhân viên? Gửi góp ý và nhận mã để theo dõi kết quả.</p><a class="btn btn-block" href="/gop-y">${icon('send')} Gửi góp ý</a></div></div></aside>
    </div>`;
    bindLeadForm($('#contactForm'), { type: 'contact' });
  }

  const KN_KINDS = [['room', 'Phòng không đúng mô tả / hình ảnh'], ['price', 'Giá, chi phí phát sinh'], ['deposit', 'Tiền cọc / hoàn cọc'], ['owner', 'Chủ nhà'], ['staff', 'Thái độ nhân viên'], ['service', 'Dịch vụ / hỗ trợ'], ['other', 'Khác']];
  const KN_TONE = { new: 'soon', processing: 'soon', resolved: 'ok', rejected: 'rented' };
  function renderComplaint() {
    const s = SITE.settings, q = new URLSearchParams(location.search);
    document.title = 'Góp ý – ' + s.site_name;
    const off = s.complaint_on === '0';
    main.innerHTML = `<div class="container page-head"><div class="crumbs"><a href="/">Trang chủ</a>/<span>Góp ý</span></div><h1>Góp ý cho ${esc(s.site_name)}</h1>
      <p style="color:var(--muted);max-width:720px;margin:0">Bạn chưa hài lòng với phòng, chi phí, tiền cọc hay nhân viên của ${esc(s.site_name)}? Hãy cho chúng tôi biết. Mỗi góp ý có <b>mã riêng</b> để bạn theo dõi tiến độ xử lý – thông tin chỉ bộ phận chăm sóc khách hàng xem được.</p></div>
    <div class="container detail-grid kn-page" style="margin-top:10px">
      <div><div class="panel">
        ${off ? `<h3>${icon('alert')} Kênh góp ý trực tuyến đang tạm đóng</h3><p class="desc">Vui lòng gọi hotline <a href="${telHref(s.hotline)}"><b>${esc(s.hotline)}</b></a> để được hỗ trợ trực tiếp.</p>` : `
        <h3>${icon('send')} Gửi góp ý</h3>
        <form id="knForm" novalidate>
          <input type="text" name="website" tabindex="-1" autocomplete="off" style="display:none">
          <div class="grid-2"><label class="field"><span>Họ và tên *</span><input class="input" name="name" required autocomplete="name" maxlength="80"></label>
            <label class="field"><span>Số điện thoại *</span><input class="input" name="phone" type="tel" required autocomplete="tel" maxlength="20"></label></div>
          <div class="grid-2"><label class="field"><span>Vấn đề *</span><select class="input" name="kind">${KN_KINDS.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
            <label class="field"><span>Mã phòng (nếu có)</span><input class="input" name="listing_code" maxlength="30" placeholder="VD: Q1-001" value="${esc(q.get('ma') || '')}"></label></div>
          <label class="field"><span>Email (để nhận phản hồi, không bắt buộc)</span><input class="input" name="email" type="email" autocomplete="email" maxlength="120"></label>
          <label class="field"><span>Nội dung góp ý *</span><textarea class="input" name="content" required maxlength="3000" rows="6" placeholder="Mô tả sự việc: thời gian, địa chỉ phòng, người liên quan, mong muốn của bạn…"></textarea><small id="knCount">0 / 3000</small></label>
          <label class="check-line"><input type="checkbox" name="agree" required> Tôi đồng ý để ${esc(s.site_name)} dùng số điện thoại trên để liên hệ phản hồi góp ý.</label>
          <button class="btn btn-primary btn-lg" type="submit">${icon('send')} Gửi góp ý</button>
        </form>`}
      </div></div>
      <aside>
        <div class="side-card"><h3>${icon('search')} Tra cứu góp ý</h3>
          <form id="knLook"><label class="field"><span>Mã góp ý</span><input class="input" name="code" required placeholder="GY-XXXXXX" value="${esc(q.get('code') || '')}" autocapitalize="characters"></label>
            <label class="field"><span>Số điện thoại đã dùng khi gửi</span><input class="input" name="phone" type="tel" required></label>
            <button class="btn btn-soft btn-block" type="submit">${icon('search')} Xem tiến độ</button></form>
          <div id="knResult"></div></div>
        <div class="side-card"><h3>${icon('clock')} Quy trình xử lý</h3>
          <ol class="kn-steps"><li><b>Tiếp nhận</b> – ngay khi gửi, bạn nhận mã góp ý.</li><li><b>Liên hệ xác minh</b> – trong giờ làm việc (${esc(s.working_hours || '8h–21h')}).</li><li><b>Xử lý & phản hồi</b> – kết quả hiển thị khi bạn tra cứu bằng mã.</li></ol>
          <p style="margin:10px 0 0;font-size:.9rem">Cần gấp? Gọi <a href="${telHref(s.hotline)}" style="color:var(--primary);font-weight:700">${esc(s.hotline)}</a></p></div>
      </aside>
    </div>`;
    const f = $('#knForm');
    if (f) {
      f.content.oninput = () => { $('#knCount').textContent = f.content.value.length + ' / 3000'; };
      f.onsubmit = async (e) => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(f));
        if (d.name.trim().length < 2) { f.name.focus(); return toast('Vui lòng nhập họ tên', 'error'); }
        if (d.phone.replace(/\D/g, '').length < 9) { f.phone.focus(); return toast('Số điện thoại chưa đúng', 'error'); }
        if (d.content.trim().length < 15) { f.content.focus(); return toast('Vui lòng mô tả rõ hơn (ít nhất 15 ký tự)', 'error'); }
        if (!f.agree.checked) return toast('Vui lòng đánh dấu đồng ý để chúng tôi liên hệ', 'error');
        const btn = $('button[type=submit]', f); btn.disabled = true;
        try {
          const r = await api('/api/complaints', { method: 'POST', body: d });
          f.outerHTML = `<div class="kn-done"><div class="ic tone-2">${icon('check')}</div><h3>Đã nhận góp ý của bạn</h3>
            <p>Mã góp ý của bạn:</p><div class="kn-code">${esc(r.code)}</div>
            <p style="color:var(--muted)">Hãy lưu lại mã này (chụp màn hình). Bạn có thể tra cứu tiến độ bằng mã + số điện thoại ở ô bên cạnh.</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><button class="btn" id="knCopy">${icon('copy')} Sao chép mã</button><a class="btn btn-primary" href="/gop-y?code=${encodeURIComponent(r.code)}">${icon('search')} Tra cứu ngay</a></div></div>`;
          $('#knLook').code.value = r.code; $('#knLook').phone.value = d.phone;
          $('.kn-done').scrollIntoView({ behavior: 'smooth', block: 'center' });
          $('#knCopy').onclick = () => navigator.clipboard?.writeText(r.code).then(() => toast('Đã sao chép mã', 'success'));
        } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
      };
    }
    $('#knLook').onsubmit = async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.target)), out = $('#knResult');
      try {
        const r = await api('/api/complaints/lookup?' + new URLSearchParams(d));
        out.innerHTML = `<div class="kn-status"><div><span class="badge ${KN_TONE[r.status] || ''}">${esc(r.status_name)}</span> <b>${esc(r.code)}</b></div>
          <small>${esc(r.kind_name)} · gửi ${new Date(r.created_at).toLocaleString('vi-VN')}</small>
          ${r.response ? `<div class="kn-reply"><b>Phản hồi từ ${esc(s.site_name)}:</b><p>${esc(r.response)}</p><small>Cập nhật ${new Date(r.updated_at).toLocaleString('vi-VN')}</small></div>` : '<p style="margin:8px 0 0;color:var(--muted)">Chúng tôi đang xem xét và sẽ liên hệ bạn sớm.</p>'}</div>`;
      } catch (err) { out.innerHTML = `<p style="color:var(--danger);margin:10px 0 0">${esc(err.message)}</p>`; }
    };
    if (q.get('code')) $('#knLook').phone.focus();
  }

  async function renderCompare() {
    const list = cmpList();
    document.title = 'So sánh phòng – ' + SITE.settings.site_name;
    const head = `<div class="container page-head"><div class="crumbs"><a href="/">Trang chủ</a>/<span>So sánh phòng</span></div><h1>So sánh phòng</h1>
      <p style="color:var(--muted);margin:0">Đặt tối đa ${CMP_MAX} phòng cạnh nhau để so giá, diện tích, chi phí và tiện ích. Bấm nút <b>${icon('compare')} So sánh</b> trên mỗi phòng để thêm vào.</p></div>`;
    if (!list.length) {
      main.innerHTML = head + `<div class="container">${emptyBox('Chưa có phòng nào để so sánh', 'Vào trang tìm phòng và bấm “So sánh” trên 2–3 phòng bạn đang phân vân.', '<a class="btn btn-primary" href="/tim-phong">Tìm phòng</a>')}</div>`;
      return;
    }
    main.innerHTML = head + `<div class="container"><div class="skeleton" style="height:420px"></div></div>`;
    const r = await api(`/api/listings?full=1&limit=${CMP_MAX}&ids=${list.map((x) => x.id).join(',')}`);
    const rooms = list.map((x) => r.items.find((i) => i.id === x.id)).filter(Boolean);
    if (rooms.length !== list.length) { localStorage.setItem(CMP_KEY, JSON.stringify(list.filter((x) => rooms.some((i) => i.id === x.id)))); }
    if (!rooms.length) return renderCompare();
    const minPrice = Math.min(...rooms.map((l) => l.price || Infinity)), maxArea = Math.max(...rooms.map((l) => l.area || 0));
    const per = (l) => (l.price && l.area ? Math.round(l.price / l.area / 1000) : 0);
    const minPer = Math.min(...rooms.map((l) => per(l) || Infinity));
    const best = (cond) => (cond ? ' class="best"' : '');
    const val = (v) => (v ? esc(v) : '<span class="na">—</span>');
    const amenIds = SITE.amenities.filter((a) => rooms.some((l) => l.amenities.includes(a.id)));
    const rows = [
      ['Giá thuê', (l) => `<td${best(rooms.length > 1 && l.price === minPrice)}><b class="price">${money(l.price)}</b><small>/tháng</small></td>`],
      ['Diện tích', (l) => `<td${best(rooms.length > 1 && l.area === maxArea)}>${l.area} m²</td>`],
      ['Giá / m²', (l) => `<td${best(rooms.length > 1 && per(l) === minPer)}>${per(l) ? per(l).toLocaleString('vi-VN') + 'k' : '—'}</td>`],
      ['Tình trạng', (l) => `<td>${statusBadge(l)}</td>`],
      ['Loại hình', (l) => `<td>${val(l.category)}</td>`],
      ['Khu vực', (l) => `<td>${val([l.ward, l.district].filter(Boolean).join(', '))}</td>`],
      ['P. ngủ / WC', (l) => `<td>${l.bedrooms} / ${l.bathrooms}</td>`],
      ['Số người tối đa', (l) => `<td>${l.max_people || '—'}</td>`],
      ['Tầng', (l) => `<td>${val(l.floor)}</td>`],
      ['Tiền cọc', (l) => `<td>${l.deposit ? money(l.deposit) : '—'}</td>`],
      ['Tiền điện', (l) => `<td>${val(l.electricity_price)}</td>`],
      ['Tiền nước', (l) => `<td>${val(l.water_price)}</td>`],
      ['Internet', (l) => `<td>${val(l.internet_fee)}</td>`],
      ['Phí dịch vụ', (l) => `<td>${val(l.service_fee)}</td>`],
      ['Gửi xe', (l) => `<td>${val(l.parking_fee)}</td>`],
    ];
    main.innerHTML = head + `<div class="container"><div class="cmp-wrap"><table class="cmp-table">
      <thead><tr><th scope="col"><span class="sr-only">Tiêu chí</span></th>${rooms.map((l) => `<th scope="col">
        <button class="cmp-remove" data-cmp-del="${l.id}" aria-label="Bỏ phòng này" title="Bỏ khỏi so sánh">${icon('x')}</button>
        <a href="/phong/${esc(l.slug)}" class="cmp-ph">${l.cover ? `<img src="${esc(l.cover.thumb)}" alt="">` : icon('image')}</a>
        <a href="/phong/${esc(l.slug)}" class="cmp-title">${esc(l.title)}</a><small>Mã ${esc(l.code)}</small></th>`).join('')}
        ${rooms.length < CMP_MAX ? `<th class="cmp-add"><a href="/tim-phong">${icon('plus')}<span>Thêm phòng</span></a></th>` : ''}</tr></thead>
      <tbody>${rows.map(([k, f]) => `<tr><th scope="row">${k}</th>${rooms.map(f).join('')}${rooms.length < CMP_MAX ? '<td class="cmp-add"></td>' : ''}</tr>`).join('')}
        ${amenIds.length ? `<tr class="grp"><th colspan="${rooms.length + 2}">Tiện ích</th></tr>` : ''}
        ${amenIds.map((a) => `<tr><th scope="row">${esc(a.name)}</th>${rooms.map((l) => `<td>${l.amenities.includes(a.id) ? `<span class="yes">${icon('check')}</span>` : '<span class="na">—</span>'}</td>`).join('')}${rooms.length < CMP_MAX ? '<td class="cmp-add"></td>' : ''}</tr>`).join('')}
        <tr class="cmp-cta"><th scope="row"></th>${rooms.map((l) => `<td><a class="btn btn-accent btn-sm" href="/phong/${esc(l.slug)}#book">Đặt lịch xem</a></td>`).join('')}${rooms.length < CMP_MAX ? '<td class="cmp-add"></td>' : ''}</tr>
      </tbody></table></div>
      <p style="color:var(--muted);font-size:.9rem;margin-top:14px"><span class="best-dot"></span> Ô tô xanh: tốt nhất trong các phòng đang so sánh (giá thấp nhất, rộng nhất, giá/m² rẻ nhất).</p></div>`;
  }

  async function renderMap() {
    document.title = 'Tìm phòng trên bản đồ – ' + SITE.settings.site_name;
    document.body.classList.add('map-page');
    const qs = new URLSearchParams(location.search);
    main.innerHTML = `<div class="map-layout">
      <div class="map-side">
        <div class="map-filters">
          <h1>Tìm phòng trên bản đồ</h1>
          <div class="map-filter-row">
            <select class="input" id="mCat" aria-label="Loại hình"><option value="">Mọi loại hình</option>${SITE.categories.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
            <select class="input" id="mPrice" aria-label="Mức giá"><option value="">Mọi mức giá</option>${PRICE_PRESETS.map((p, i) => `<option value="${i}">${p[2]}</option>`).join('')}</select>
          </div>
          <label class="check" style="margin:8px 0 0"><input type="checkbox" id="mAvail" checked> Chỉ phòng còn trống / sắp trống</label>
        </div>
        <div class="map-count" id="mCount">Đang tải…</div>
        <div class="map-list" id="mList"></div>
      </div>
      <div class="map-box"><div id="map" role="application" aria-label="Bản đồ phòng cho thuê"></div>
        <div class="map-note">${icon('info')}<span>Giá có viền nét đứt là vị trí gần đúng theo quận – địa chỉ chính xác được gửi khi bạn đặt lịch xem.</span></div></div>
      <button class="btn btn-sm map-toggle" id="mToggle">${icon('grid')} Danh sách</button>
    </div>`;
    $$('.map-filters .input').forEach((el) => el.addEventListener('change', () => el.classList.toggle('has-val', !!el.value)));
    if (!window.L) { $('#map').innerHTML = emptyBox('Không tải được bản đồ', 'Vui lòng tải lại trang.'); return; }
    const data = (await api('/api/map')).items;
    const map = L.map('map', { zoomControl: true, scrollWheelZoom: true }).setView([10.7769, 106.7009], 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    const markers = new Map();
    const pin = (l) => L.divIcon({ className: '', html: `<span class="price-pin ${l.geo_approx ? 'approx' : ''} st-${l.status}">${priceShort(l.price)}</span>`, iconSize: null, iconAnchor: [0, 0] });
    const popup = (l) => `<a class="map-pop" href="/phong/${esc(l.slug)}">${l.cover ? `<img src="${esc(l.cover)}" alt="">` : ''}<b>${esc(l.title)}</b>
      <span>${priceShort(l.price)}/tháng · ${l.area}m² · ${esc(l.district)}</span><small>${l.geo_approx ? 'Vị trí gần đúng (theo khu vực)' : 'Vị trí tương đối, cách phòng ~50–100m'}</small></a>`;
    let shown = [];
    function filtered() {
      const cat = $('#mCat').value, pr = PRICE_PRESETS[$('#mPrice').value], avail = $('#mAvail').checked;
      return data.filter((l) => (!cat || String(l.category_id) === cat) && (!avail || l.status !== 'rented')
        && (!pr || ((!pr[0] || l.price >= pr[0]) && (!pr[1] || l.price <= pr[1]))));
    }
    function draw(fit) {
      layer.clearLayers(); markers.clear();
      shown = filtered();
      for (const l of shown) {
        const m = L.marker([l.lat, l.lng], { icon: pin(l), riseOnHover: true, title: l.title, keyboard: true }).bindPopup(popup(l), { minWidth: 220, maxWidth: 260 });
        m.on('click', () => highlight(l.id, true));
        markers.set(l.id, m); layer.addLayer(m);
      }
      if (fit && shown.length) map.fitBounds(L.latLngBounds(shown.map((l) => [l.lat, l.lng])).pad(0.15), { maxZoom: 15 });
      list();
    }
    function list() {
      const hidden = !$('#map').offsetWidth;
      const b = map.getBounds();
      const inView = hidden ? shown : shown.filter((l) => b.contains([l.lat, l.lng]));
      $('#mCount').innerHTML = hidden ? `<b>${shown.length}</b> phòng phù hợp` : `<b>${inView.length}</b> phòng trong khu vực đang xem${shown.length !== inView.length ? ` <small>(${shown.length} phòng phù hợp – kéo/thu nhỏ bản đồ để xem thêm)</small>` : ''}`;
      $('#mList').innerHTML = inView.slice(0, 80).map((l) => `<a class="map-item" href="/phong/${esc(l.slug)}" data-id="${l.id}">
        <span class="mi-ph">${l.cover ? `<img src="${esc(l.cover)}" alt="" loading="lazy">` : icon('image')}</span>
        <span class="mi-body"><b>${esc(l.title)}</b><small>${icon('pin')}${esc([l.ward, l.district].filter(Boolean).join(', '))}${l.geo_approx ? ' · gần đúng' : ''}</small>
          <span class="mi-foot"><span class="price">${priceShort(l.price)}<small>/th</small></span><span>${l.area}m²</span>${statusBadge(l)}</span></span></a>`).join('')
        || `<div class="empty" style="padding:30px 12px"><h3>Không có phòng trong vùng này</h3><p>Thu nhỏ bản đồ hoặc đổi bộ lọc.</p></div>`;
    }
    function highlight(id, scroll) {
      $$('.map-item.on').forEach((x) => x.classList.remove('on'));
      $$('.price-pin.on').forEach((x) => x.classList.remove('on'));
      const it = $(`.map-item[data-id="${id}"]`); if (it) { it.classList.add('on'); if (scroll) it.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      markers.get(id)?.getElement()?.querySelector('.price-pin')?.classList.add('on');
    }
    $('#mList').addEventListener('mouseover', (e) => { const it = e.target.closest('.map-item'); if (it) highlight(+it.dataset.id); });
    $('#mList').addEventListener('focusin', (e) => { const it = e.target.closest('.map-item'); if (it) { highlight(+it.dataset.id); markers.get(+it.dataset.id)?.openPopup(); } });
    map.on('moveend', list);
    ['mCat', 'mPrice', 'mAvail'].forEach((id) => ($('#' + id).onchange = () => draw(true)));
    $('#mToggle').onclick = () => { document.body.classList.toggle('map-list-open'); $('#mToggle').innerHTML = document.body.classList.contains('map-list-open') ? `${icon('map')} Bản đồ` : `${icon('grid')} Danh sách`; setTimeout(() => { map.invalidateSize(); list(); }, 50); };
    const focus = +qs.get('focus');
    const f = focus && data.find((l) => l.id === focus);
    if (f) { $('#mAvail').checked = false; draw(false); map.setView([f.lat, f.lng], 15); markers.get(f.id)?.openPopup(); highlight(f.id, true); }
    else draw(true);
  }

  (async function init() {
    try {
      const cached = sessionStorage.getItem('dacopo_site');
      const c = cached && JSON.parse(cached);
      const changed = +localStorage.getItem('dacopo_site_changed') || 0;
      if (c && Date.now() - c.t < 60e3 && c.t > changed) SITE = c.d;
      else { SITE = await api('/api/site'); sessionStorage.setItem('dacopo_site', JSON.stringify({ t: Date.now(), d: SITE })); }
    } catch (e) {
      main.innerHTML = `<div class="container section">${emptyBox('Không tải được dữ liệu', esc(e.message))}</div>`; return;
    }
    header(); footer(); compareBar();
    const r = { home: renderHome, listings: renderListings, detail: renderDetail, favorites: renderFavorites, contact: renderContact, compare: renderCompare, map: renderMap, complaint: renderComplaint }[page];
    if (r) Promise.resolve().then(r).catch((e) => toast(e.message, 'error'));
  })();
})();
