(function (w) {
  'use strict';
  const P = (d) => `<path d="${d}"/>`;
  const C = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
  const R = (x, y, ww, h, rx = 2) => `<rect x="${x}" y="${y}" width="${ww}" height="${h}" rx="${rx}"/>`;
  const ICONS = {
    home: P('M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'),
    logo: P('M4 11l8-7 8 7v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z') + P('M9.5 21v-5.5h5V21'),
    door: P('M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18M15 12h.01'),
    crown: P('M3 8.5l4.5 3.5L12 5l4.5 7L21 8.5 19 19H5zM5 21.5h14'),
    building: R(4, 3, 16, 18, 1) + P('M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3'),
    sparkle: P('M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z'),
    city: P('M3 21h18M5 21V8l6-4v17M11 21V10h8v11M8 10h.01M8 14h.01M8 18h.01M15 14h.01M15 18h.01'),
    house: P('M4 21V10l8-6 8 6v11zM10 21v-5h4v5'),
    users: C(9, 8, 3.5) + P('M2 20c0-3.5 3-6 7-6s7 2.5 7 6M16 4a3.5 3.5 0 0 1 0 7M22 20c0-3-2-5.2-5-5.8'),
    briefcase: R(3, 7, 18, 13) + P('M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18'),
    wifi: P('M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0M12 19.5h.01'),
    snow: P('M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2'),
    drop: P('M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z'),
    fridge: R(5, 2, 14, 20) + P('M5 10h14M9 6v1M9 13v3'),
    wash: R(4, 2, 16, 20) + C(12, 13, 5) + P('M8 6h.01M11 6h.01'),
    chef: P('M6 13.9A4 4 0 0 1 7 6a5 5 0 0 1 10 0 4 4 0 0 1 1 7.9V20H6zM6 17h12'),
    bath: P('M4 12h16v3a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM6 12V5a2 2 0 0 1 4 0M7 20l-1 2M17 20l1 2'),
    window: R(4, 3, 16, 18, 1) + P('M12 3v18M4 12h16'),
    sofa: P('M4 11V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2zM5 18v2M19 18v2'),
    bike: C(5.5, 17, 3.5) + C(18.5, 17, 3.5) + P('M5.5 17l4-8h5l4 8M8 6h3M12 17l2.5-8'),
    elevator: R(4, 3, 16, 18) + P('M9 9l3-3 3 3M9 15l3 3 3-3'),
    shield: P('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4'),
    clock: C(12, 12, 9) + P('M12 7v5l3 2'),
    key: C(8, 15, 4) + P('M11 12l9-9M17 6l3 3M15 8l2 2'),
    paw: C(6, 10, 2) + C(10, 5.5, 2) + C(14, 5.5, 2) + C(18, 10, 2) + P('M12 12c-3 0-6 4-6 7 0 1.6 1.5 2 3 2 1 0 2-.8 3-.8s2 .8 3 .8c1.5 0 3-.4 3-2 0-3-3-7-6-7z'),
    broom: P('M19 3l-7 7M5 21c2-1 4-1 6-3l3-3-4-4-3 3c-2 2-2 4-3 6zM8 13l3 3'),
    check: P('M5 12l5 5L20 7'),
    search: C(11, 11, 7) + P('M20 20l-3.5-3.5'),
    heart: P('M12 20.5s-8-5-8-10.7A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.8c0 5.7-8 10.7-8 10.7z'),
    pin: P('M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z') + C(12, 9.5, 2.5),
    area: P('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'),
    bed: P('M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6') + C(7, 11.5, 1.5),
    phone: P('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'),
    chat: P('M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z'),
    filter: P('M4 5h16M7 12h10M10 19h4'),
    x: P('M6 6l12 12M18 6L6 18'),
    left: P('M15 6l-6 6 6 6'), right: P('M9 6l6 6-6 6'), down: P('M6 9l6 6 6-6'),
    arrow: P('M5 12h14M13 6l6 6-6 6'),
    eye: P('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z') + C(12, 12, 3),
    play: P('M7 4.5v15l12.5-7.5z'),
    eyeoff: P('M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2'),
    plus: P('M12 5v14M5 12h14'),
    edit: P('M4 20h4L19 9l-4-4L4 16zM14 6l4 4'),
    trash: P('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'),
    image: R(3, 4, 18, 16) + C(9, 10, 2) + P('M21 16l-5-5-9 9'),
    settings: P('M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1') + C(15, 6, 2) + C(9, 12, 2) + C(17, 18, 2),
    grid: R(3, 3, 7, 7, 1.5) + R(14, 3, 7, 7, 1.5) + R(3, 14, 7, 7, 1.5) + R(14, 14, 7, 7, 1.5),
    inbox: P('M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 13h5l1 3h6l1-3h5'),
    logout: P('M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11'),
    star: P('M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.5 6.5 20.4l1-6.3L3 9.7l6.2-.9z'),
    copy: R(8, 8, 13, 13) + P('M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3'),
    upload: P('M12 16V4M6 10l6-6 6 6M4 20h16'),
    download: P('M12 4v12M6 10l6 6 6-6M4 20h16'),
    menu: P('M4 6h16M4 12h16M4 18h16'),
    calendar: R(3, 5, 18, 16) + P('M3 10h18M8 3v4M16 3v4'),
    money: R(2, 6, 20, 12) + C(12, 12, 3) + P('M6 9v.01M18 15v.01'),
    external: P('M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'),
    book: P('M4 4h5a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H4zM20 4h-5a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h6z'),
    mail: R(3, 5, 18, 14) + P('M3 7l9 6 9-6'),
    share: C(18, 5, 3) + C(6, 12, 3) + C(18, 19, 3) + P('M8.6 13.5l6.8 4M15.4 6.5l-6.8 4'),
    tag: P('M3 12V4h8l10 10-8 8z') + C(7.5, 7.5, 1.5),
    user: C(12, 8, 4) + P('M4 21c0-4 4-7 8-7s8 3 8 7'),
    layers: P('M12 3l9 5-9 5-9-5zM3 13l9 5 9-5'),
    info: C(12, 12, 9) + P('M12 11v6M12 7.5h.01'),
    alert: P('M12 3l10 18H2zM12 10v5M12 18h.01'),
    zap: P('M13 2L4 14h7l-1 8 9-12h-7z'),
    compare: P('M7 4v16M17 4v16M3 8l4-4 4 4M13 16l4 4 4-4'),
    map: P('M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20'),
    bot: R(4, 8, 16, 12, 3) + P('M12 8V4M9 13v1.5M15 13v1.5M2 13v3M22 13v3') + C(12, 3.5, 1),
    folder: P('M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z'),
    send: P('M4 12 20 4l-6 16-3-7zM11 13l9-9'),
    target: C(12, 12, 8) + C(12, 12, 3) + P('M12 2v3M12 19v3M2 12h3M19 12h3'),
    star2: P('M12 3v3M12 18v3M3 12h3M18 12h3'),
    bulb: P('M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.8.6 1.1 1.4 1.1 2.2h5c0-.8.3-1.6 1.1-2.2A6 6 0 0 0 12 3z'),
  };
  const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.check}</svg>`;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('vi-VN');
  const money = (n) => nf.format(Math.round(n || 0)) + 'đ';
  const priceShort = (n) => {
    n = Number(n) || 0;
    if (!n) return 'Liên hệ';
    if (n >= 1e9) return (n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' tỷ';
    if (n >= 1e6) return (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' triệu';
    if (n >= 1e3) return Math.round(n / 1e3) + 'k';
    return nf.format(n) + 'đ';
  };
  const timeAgo = (iso) => {
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 60) return 'vừa xong';
    if (s < 3600) return Math.floor(s / 60) + ' phút trước';
    if (s < 86400) return Math.floor(s / 3600) + ' giờ trước';
    if (s < 2592000) return Math.floor(s / 86400) + ' ngày trước';
    return new Date(iso).toLocaleDateString('vi-VN');
  };
  const dateTime = (iso) => iso ? new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';

  const META_APP = document.querySelector('meta[name="dacopo-app"]')?.content || '';
  const APP = META_APP || (/^\/admin(\/|$)/.test(location.pathname) ? 'admin' : /^\/quan-ly(\/|$)/.test(location.pathname) ? 'pm' : /^\/sale(\/|$)/.test(location.pathname) ? 'sale' : '');
  const URLS = (() => {
    const d = { site: '/', admin: '/admin', pm: '/quan-ly', sale: '/sale', guide: '/huong-dan' };
    if (META_APP === 'pm') delete d.admin;
    try { return { ...d, ...JSON.parse(document.querySelector('meta[name="dacopo-urls"]')?.content || '{}') }; } catch { return d; }
  })();
  async function api(url, opts = {}) {
    const o = { method: 'GET', credentials: 'same-origin', ...opts, headers: { ...(APP ? { 'X-Dacopo-App': APP } : {}), ...(opts.headers || {}) } };
    if (o.body && typeof o.body !== 'string') { o.body = JSON.stringify(o.body); o.headers['Content-Type'] = 'application/json'; }
    let res;
    try { res = await fetch(url, o); } catch { throw Object.assign(new Error('Không kết nối được tới máy chủ DACOPO. Hãy kiểm tra cửa sổ chương trình còn đang mở.'), { status: 0 }); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'Có lỗi xảy ra'), { status: res.status, code: data.code });
    return data;
  }

  function toast(msg, type = '') {
    if (!msg) return;
    let box = document.querySelector('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.innerHTML = icon(type === 'error' ? 'alert' : 'check') + '<span></span>';
    t.querySelector('span').textContent = msg;
    box.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 300); }, type === 'error' ? 4500 : 2800);
  }

  const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const telHref = (p) => 'tel:' + String(p || '').replace(/[^\d+]/g, '');
  const zaloHref = (p) => 'https://zalo.me/' + String(p || '').replace(/\D/g, '');

  const logo = (name, sub = 'Không gian sống lý tưởng') => {
    const n = String(name || 'DACOPO').trim() || 'DACOPO';
    const word = n.length > 3 && !/\s/.test(n.slice(-2)) ? `${esc(n.slice(0, -2))}<em class="wm-po">${esc(n.slice(-2))}</em>` : esc(n);
    return `<span class="wordmark"><b>${word}</b>${sub ? `<i>${esc(sub)}</i>` : ''}</span>`;
  };

  const promiseItems = (raw, vars = {}) => String(raw || '').split(/\r?\n/).map((line) => line.trim().replace(/^(?:[•●▪◦►·]+\s*|[\-–—*+]+\s+)/, '')).filter(Boolean).slice(0, 6).map((line) => {
    const fill = (t) => t.replace(/\{(gio_lam_viec|hotline)\}/g, (_, k) => vars[k] || '');
    const i = line.indexOf('|');
    return i < 0 ? { title: fill(line), text: '' } : { title: fill(line.slice(0, i).trim()), text: fill(line.slice(i + 1).trim()) };
  }).filter((it) => it.title);
  const emph = (t) => esc(t).replace(/\*([^*]+)\*/g, '<em>$1</em>');

  function askOtp(card, ticket) {
    return new Promise((resolve, reject) => {
      card.innerHTML = `<h3 style="margin:0 0 6px">${icon('shield')} Xác thực 2 lớp</h3>
        <p class="sub" style="margin:0 0 16px">Mở ứng dụng xác thực trên điện thoại (Google Authenticator, Microsoft Authenticator…) và nhập mã 6 số của DACOPO.</p>
        <label class="field"><span>Mã xác thực</span><input class="input otp-input" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required placeholder="123456"></label>
        <button class="btn btn-primary btn-block btn-lg" type="submit">Xác nhận</button>
        <p style="text-align:center;margin:16px 0 0;font-size:.85rem;color:var(--muted)">Mất điện thoại? Nhập 1 <b>mã dự phòng</b> (dạng abcde-12345) đã lưu khi cài đặt.<br><a href="#" data-back style="color:var(--primary)">← Đăng nhập lại</a></p>`;
      const inp = card.querySelector('[name=code]'), btn = card.querySelector('button[type=submit]');
      inp.focus();
      const submit = async () => {
        btn.disabled = true;
        try { resolve(await api('/api/auth/otp', { method: 'POST', body: { ticket, code: inp.value } })); } catch (e) {
          if (e.status === 401 || e.status === 403) return reject(e);
          toast(e.message, 'error'); btn.disabled = false; inp.select();
        }
      };
      card.onsubmit = (e) => { e.preventDefault(); submit(); };
      inp.oninput = () => { if (/^\d{6}$/.test(inp.value.trim())) submit(); };
      card.querySelector('[data-back]').onclick = (e) => { e.preventDefault(); reject(null); };
    });
  }

  let trackTimer = 0, lastAct = Date.now();
  function track(on = true) {
    clearInterval(trackTimer); trackTimer = 0;
    if (!on) return;
    const act = () => { lastAct = Date.now(); };
    if (!track.bound) { ['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove'].forEach((ev) => addEventListener(ev, act, { passive: true, capture: true })); track.bound = true; }
    const beat = () => { if (document.visibilityState === 'visible' && Date.now() - lastAct < 18e4) api('/api/auth/ping', { method: 'POST' }).catch(() => {}); };
    beat(); trackTimer = setInterval(beat, 6e4);
  }

  function forcePw(root, user, done) {
    root.innerHTML = `<div class="login-wrap"><form class="login-card" id="fpw">
      <h3 style="margin:0 0 6px">${icon('key')} Đặt mật khẩu của riêng bạn</h3>
      <p class="sub" style="margin:0 0 16px">Xin chào <b>${esc(user.display_name || user.username)}</b>! Đây là lần đầu bạn đăng nhập (hoặc mật khẩu vừa được quản trị viên đặt lại). Hãy đổi sang mật khẩu chỉ mình bạn biết.</p>
      <label class="field"><span>Mật khẩu được cấp</span><input class="input" name="current" type="password" autocomplete="current-password" required></label>
      <label class="field"><span>Mật khẩu mới (ít nhất 6 ký tự)</span><input class="input" name="next" type="password" autocomplete="new-password" minlength="6" required></label>
      <div class="pw-meter" id="pwMeter"><i></i><span></span></div>
      <label class="field"><span>Nhập lại mật khẩu mới</span><input class="input" name="next2" type="password" autocomplete="new-password" required></label>
      <button class="btn btn-primary btn-block btn-lg" type="submit">${icon('check')} Lưu & tiếp tục</button>
      <p style="text-align:center;margin:14px 0 0;font-size:.85rem"><a href="#" data-out style="color:var(--muted)">Đăng xuất</a></p></form></div>`;
    const f = root.querySelector('#fpw');
    pwMeter(f.next, root.querySelector('#pwMeter'));
    f.current.focus();
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (f.next.value !== f.next2.value) return toast('Hai lần nhập mật khẩu mới không khớp', 'error');
      try { await api('/api/auth/password', { method: 'POST', body: { current: f.current.value, next: f.next.value } }); user.must_change_pw = false; toast('Đã đổi mật khẩu', 'success'); done(); } catch (err) { toast(err.message, 'error'); }
    };
    f.querySelector('[data-out]').onclick = async (e) => { e.preventDefault(); await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); location.reload(); };
  }
  function pwScore(p) {
    p = String(p || ''); let n = 0;
    if (p.length >= 8) n++; if (p.length >= 12) n++;
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) n++; if (/\d/.test(p)) n++; if (/[^\w]/.test(p)) n++;
    if (/^(.)\1+$/.test(p) || /^(123456|password|admin123|matkhau|qwerty)/i.test(p)) n = 0;
    return p.length < 6 ? 0 : Math.min(4, Math.max(1, n));
  }
  function pwMeter(input, box) {
    const upd = () => {
      const sc = pwScore(input.value), lbl = ['Quá ngắn / dễ đoán', 'Yếu', 'Trung bình', 'Mạnh', 'Rất mạnh'][sc];
      box.dataset.s = input.value ? sc : ''; box.querySelector('span').textContent = input.value ? lbl : '';
    };
    input.addEventListener('input', upd); upd();
  }
  function genPw(n = 10) {
    const a = 'abcdefghjkmnpqrstuvwxyz', A = 'ABCDEFGHJKLMNPQRSTUVWXYZ', d = '23456789', all = a + A + d;
    const r = (set) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
    const out = [r(A), r(a), r(d), r(d)];
    while (out.length < n) out.push(r(all));
    return out.sort(() => crypto.getRandomValues(new Uint8Array(1))[0] - 128).join('');
  }

  function videoLabel(url) {
    let u; try { u = new URL(/^https?:\/\//i.test(url) ? url : 'https://' + url); } catch { return ''; }
    const h = u.hostname.replace(/^(www|m|vm|vt)\./, '');
    if (/(^|\.)tiktok\.com$/.test(h)) return 'TikTok';
    if (h === 'youtu.be' || /(^|\.)youtube(-nocookie)?\.com$/.test(h)) return u.pathname.startsWith('/shorts/') ? 'YouTube Shorts' : 'YouTube';
    if (/^(facebook\.com|fb\.watch|fb\.com)$/.test(h)) return /\/reel/.test(u.pathname) ? 'Facebook Reels' : 'Facebook';
    if (h === 'drive.google.com') return 'Google Drive';
    return h;
  }

  const roomHead = (r, attr = '', tag = 'h3') => {
    const area = [r.ward, r.district].filter(Boolean).join(', ');
    const head = r.address || area || 'Chưa có địa chỉ';
    return `<${tag} class="rhead" ${attr}><span class="code">${esc(r.code || '—')}</span> <span class="rh-addr">${esc(head)}</span></${tag}>`
      + (r.address && area ? `<p class="addr">${icon('pin')}<span>${esc(area)}</span></p>` : '')
      + (r.title ? `<p class="rfeat">${icon('sparkle')}<span>${esc(r.title)}</span></p>` : '');
  };

  w.D = { APP, URLS, track, forcePw, pwMeter, pwScore, genPw, roomHead, videoLabel, askOtp, icon, esc, money, priceShort, timeAgo, dateTime, api, toast, debounce, $, $$, telHref, zaloHref, ICONS, logo, promiseItems, emph };
})(window);
