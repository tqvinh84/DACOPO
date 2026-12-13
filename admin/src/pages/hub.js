(function () {
  'use strict';
  const { icon, esc, timeAgo, dateTime, toast, $, $$, telHref, zaloHref } = D;
  const ADM = window.ADM = window.ADM || {};
  ADM.views = ADM.views || {};
  const TONE = { new: 'bad', processing: 'warn', resolved: 'ok', rejected: 'off' };

  const cst = { status: '', q: '', page: 1 };
  ADM.views.complaints = async function () {
    ADM.setTitle('Góp ý khách hàng', 'Khách gửi từ nút “Góp ý” trên web khách – tiếp nhận, xử lý và trả lời (khách tra cứu được bằng mã)');
    const view = $('#view');
    view.innerHTML = `<div class="banner info"><p>${icon('info')} Khách gửi góp ý tại <a href="${D.URLS.site}gop-y" target="_blank" style="color:var(--primary);font-weight:600">${esc(D.URLS.site.replace(/^https?:\/\//, ''))}gop-y</a> và nhận <b>mã theo dõi</b> (VD: GY-AB12CD). Nội dung bạn ghi ở ô <b>Phản hồi cho khách</b> sẽ hiện khi khách tra cứu bằng mã + số điện thoại. Ô <b>Ghi chú nội bộ</b> khách không thấy.</p></div>
      <div class="box"><div class="box-head"><div class="tabs" id="kTabs"></div>
        <input class="input" id="kQ" type="search" placeholder="Tìm mã, tên, SĐT, mã phòng…" style="max-width:260px" value="${esc(cst.q)}"></div>
        <div id="kList"></div><nav class="pagination" id="kPager"></nav></div>`;
    const load = async () => {
      const r = await ADM.call('/api/admin/complaints?' + new URLSearchParams(Object.entries(cst).filter(([, v]) => v)));
      if (!$('#kTabs')) return;
      const total = Object.values(r.counts).reduce((a, b) => a + b, 0);
      $('#kTabs').innerHTML = [['', 'Tất cả', total], ...Object.entries(r.statuses).map(([k, t]) => [k, t, r.counts[k] || 0])].map(([k, t, n]) => `<button data-s="${k}" class="${cst.status === k ? 'active' : ''}">${t} <small>${n}</small></button>`).join('');
      $('#kList').innerHTML = r.items.map((c) => `<div class="kn ${c.priority === 'high' ? 'hi' : ''}" data-id="${c.id}">
        <div class="kn-head"><span class="code">${esc(c.code)}</span> <span class="pill ${TONE[c.status]}">${esc(r.statuses[c.status])}</span> <span class="pill">${esc(r.kinds[c.kind] || c.kind)}</span>
          ${c.priority === 'high' ? `<span class="pill bad">${icon('alert')} Gấp</span>` : ''}<span class="muted" style="margin-left:auto;font-size:.85rem">${dateTime(c.created_at)} · ${timeAgo(c.created_at)}</span></div>
        <div class="who"><b>${esc(c.name)}</b> · <a href="${telHref(c.phone)}" style="color:var(--primary);font-weight:600">${icon('phone')} ${esc(c.phone)}</a> · <a href="${zaloHref(c.phone)}" target="_blank" rel="noopener">Zalo</a>${c.email ? ` · <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}${c.listing_code ? ` · Phòng <span class="code">${esc(c.listing_code)}</span>` : ''}</div>
        <div class="msg">${esc(c.content)}</div>
        <div class="kn-form">
          <label class="field"><span>Phản hồi cho khách (khách thấy khi tra cứu)</span><textarea class="input" data-f="response" rows="2" placeholder="VD: DACOPO đã liên hệ chủ nhà, hoàn cọc trong 3 ngày…">${esc(c.response)}</textarea></label>
          <label class="field"><span>Ghi chú nội bộ</span><textarea class="input" data-f="note" rows="2" placeholder="Chỉ quản trị thấy">${esc(c.note)}</textarea></label>
          <div class="kn-bar"><select class="input" data-f="status">${Object.entries(r.statuses).map(([k, t]) => `<option value="${k}" ${k === c.status ? 'selected' : ''}>${t}</option>`).join('')}</select>
            <select class="input" data-f="priority"><option value="normal" ${c.priority !== 'high' ? 'selected' : ''}>Bình thường</option><option value="high" ${c.priority === 'high' ? 'selected' : ''}>Gấp</option></select>
            <input class="input" data-f="handler" placeholder="Người xử lý" value="${esc(c.handler)}">
            <button class="btn btn-primary btn-sm" data-save>${icon('check')} Lưu</button><button class="btn btn-danger btn-icon" data-del title="Xoá">${icon('trash')}</button></div>
          ${c.resolved_at ? `<small class="muted">Đóng lúc ${dateTime(c.resolved_at)}</small>` : ''}</div></div>`).join('')
        || `<div class="empty" style="box-shadow:none"><div class="ic tone-2">${icon('check')}</div><h3>Chưa có góp ý</h3><p>Khi khách gửi góp ý từ web khách, nội dung sẽ hiện ở đây.</p></div>`;
      $('#kPager').innerHTML = r.pages > 1 ? Array.from({ length: r.pages }, (_, i) => `<button data-p="${i + 1}" class="${i + 1 === r.page ? 'active' : ''}">${i + 1}</button>`).join('') : '';
      ADM.refreshBadges();
    };
    $('#kTabs').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; cst.status = b.dataset.s; cst.page = 1; load(); };
    $('#kQ').oninput = D.debounce((e) => { cst.q = e.target.value; cst.page = 1; load(); }, 300);
    $('#kPager').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) { cst.page = +b.dataset.p; load(); } };
    $('#kList').onclick = async (e) => {
      const card = e.target.closest('.kn'); if (!card) return;
      const id = card.dataset.id;
      if (e.target.closest('[data-save]')) {
        const body = Object.fromEntries($$('[data-f]', card).map((x) => [x.dataset.f, x.value]));
        try { await ADM.call('/api/admin/complaints/' + id, { method: 'PATCH', body }); toast('Đã lưu góp ý', 'success'); load(); } catch (err) { toast(err.message, 'error'); }
      }
      if (e.target.closest('[data-del]')) {
        if (!(await ADM.confirmBox('Xoá góp ý này?', 'Khách sẽ không tra cứu được mã này nữa.', 'Xoá'))) return;
        try { await ADM.call('/api/admin/complaints/' + id, { method: 'DELETE' }); toast('Đã xoá', 'success'); load(); } catch (err) { toast(err.message, 'error'); }
      }
    };
    await load();
  };

  ADM.views.pages = async function () {
    ADM.setTitle('Quản lý các trang', 'Một nơi điều khiển chung: web khách, trang sale, trang quản lý dự án');
    const r = await ADM.call('/api/admin/pages');
    const view = $('#view');
    const card = (o) => `<div class="page-card ${o.off ? 'is-off' : ''}">
      <div class="pc-top"><span class="ic ${o.tone}">${icon(o.ic)}</span><div><h3>${o.name}</h3><a href="${o.path}" target="_blank">${esc(o.path.replace(/^https?:\/\//, '').replace(/\/$/, ''))} ${icon('external')}</a></div>
        <span class="pill ${o.off ? 'bad' : 'ok'}" style="margin-left:auto">${o.off ? o.offText : 'Đang hoạt động'}</span></div>
      <p class="muted">${o.desc}</p>
      <div class="pc-nums">${o.nums.map(([v, t]) => `<div><b>${v}</b><small>${t}</small></div>`).join('')}</div>
      ${o.ctrl || ''}
      <div class="row-btns">${o.links.map(([h, t, ic]) => `<a class="btn btn-soft btn-sm" href="${h}" ${h.startsWith('#') ? '' : 'target="_blank"'}>${icon(ic)} ${t}</a>`).join('')}</div></div>`;
    view.innerHTML = `<div class="pages-grid">
      ${card({ name: 'Web khách', path: D.URLS.site, ic: 'home', tone: 'tone-0', off: r.guest.maintenance, offText: 'Đang bảo trì',
        desc: 'Trang công khai: tìm phòng, bản đồ, so sánh, liên hệ, đánh giá, góp ý.',
        nums: [[r.guest.open, 'phòng còn / sắp trống'], [r.guest.views.toLocaleString('vi-VN'), 'lượt xem phòng'], [r.guest.leads7, 'khách liên hệ / 7 ngày'], [r.guest.complaints, 'góp ý đang mở']],
        ctrl: `<label class="switch"><input type="checkbox" data-k="site_maintenance" ${r.guest.maintenance ? 'checked' : ''}> Chế độ bảo trì (khách thấy trang thông báo, Admin vẫn xem được)</label>
          <label class="field" style="margin:8px 0"><span>Lời nhắn khi bảo trì</span><input class="input" id="mMsg" maxlength="500" value="${esc(r.guest.message)}" placeholder="Trang web đang được nâng cấp, vui lòng quay lại sau ít phút."></label>
          <label class="switch"><input type="checkbox" data-k="complaint_on" ${r.guest.complaint_on ? 'checked' : ''}> Nhận góp ý trực tuyến (nút “Góp ý” trên web khách)</label>`,
        links: [[D.URLS.site, 'Mở web khách', 'external'], ['#/settings', 'Cài đặt nội dung', 'settings'], ['#/complaints', 'Góp ý', 'chat']] })}
      ${card({ name: 'Quản lý dự án (web riêng)', path: D.URLS.pm, ic: 'building', tone: 'tone-2', off: r.pm.off, offText: 'Tạm ngừng',
        desc: 'Giỏ hàng phòng, dự án / toà nhà, nhắc chủ nhà, nhóm Facebook, tips cho sale. Dành cho tài khoản Quản lý dự án (Admin luôn vào được).',
        nums: [[r.pm.active + '/' + r.pm.accounts, 'tài khoản hoạt động'], [r.pm.online, 'đang trực tuyến'], [ADM.fmtMin ? ADM.fmtMin(r.pm.minutes_today) : r.pm.minutes_today + 'p', 'dùng hôm nay'], [r.pm.users_today, 'người vào hôm nay']],
        ctrl: `<label class="switch"><input type="checkbox" data-k="page_pm_off" data-inv ${r.pm.off ? '' : 'checked'}> Cho phép tài khoản Quản lý dự án đăng nhập</label>`,
        links: [[D.URLS.pm, 'Mở trang', 'external'], ['#/accounts', 'Tài khoản', 'key']] })}
      ${card({ name: 'Trang sale', path: D.URLS.sale, ic: 'share', tone: 'tone-1', off: r.sale.off, offText: 'Tạm ngừng',
        desc: 'Nhân viên sale lấy hàng, soạn bài và đăng hội nhóm. Tắt khi cần tạm ngưng đăng bài (VD: dữ liệu đang cập nhật lớn).',
        nums: [[r.sale.active + '/' + r.sale.accounts, 'tài khoản hoạt động'], [r.sale.online, 'đang trực tuyến'], [ADM.fmtMin ? ADM.fmtMin(r.sale.minutes_today) : r.sale.minutes_today + 'p', 'dùng hôm nay'], [r.sale.users_today, 'người vào hôm nay']],
        ctrl: `<label class="switch"><input type="checkbox" data-k="page_sale_off" data-inv ${r.sale.off ? '' : 'checked'}> Cho phép nhân viên sale đăng nhập & đăng bài</label>`,
        links: [[D.URLS.sale, 'Mở trang', 'external'], ['#/hr', 'Nhân sự', 'users']] })}
      ${card({ name: 'Quản trị chung (Admin)', path: D.URLS.admin, ic: 'shield', tone: 'tone-3', off: false,
        desc: 'Trang này: khách hàng, góp ý, tài khoản, nhân sự, danh mục, cài đặt, bảo mật. Luôn hoạt động.',
        nums: [[r.admin.accounts, 'tài khoản Admin'], [r.admin.online, 'đang trực tuyến']],
        links: [['#/security', 'Bảo mật & tường lửa', 'shield'], [D.URLS.guide, 'Hướng dẫn', 'book']] })}
    </div>`;
    const save = async (body, msg) => { try { await ADM.call('/api/admin/pages', { method: 'PUT', body }); toast(msg, 'success'); ADM.invalidate(); ADM.views.pages(); } catch (err) { toast(err.message, 'error'); } };
    view.onchange = async (e) => {
      const k = e.target.dataset?.k; if (!k) return;
      const v = e.target.dataset.inv !== undefined ? !e.target.checked : e.target.checked;
      if (k === 'site_maintenance' && v && !(await ADM.confirmBox('Bật chế độ bảo trì web khách?', 'Khách truy cập sẽ chỉ thấy trang thông báo kèm hotline. Trang sale và quản lý vẫn dùng bình thường.', 'Bật bảo trì'))) { e.target.checked = false; return; }
      if ((k === 'page_sale_off' || k === 'page_pm_off') && v && !(await ADM.confirmBox('Tạm ngừng trang này?', 'Người đang dùng sẽ không thao tác được nữa cho tới khi bạn bật lại. Tài khoản Admin không bị ảnh hưởng.', 'Tạm ngừng'))) { e.target.checked = true; return; }
      save({ [k]: v, ...(k === 'site_maintenance' ? { maintenance_msg: $('#mMsg').value } : {}) }, 'Đã cập nhật');
    };
    $('#mMsg').onchange = (e) => save({ maintenance_msg: e.target.value }, 'Đã lưu lời nhắn bảo trì');
  };

  ADM.views.me = async function () {
    ADM.setTitle('Tài khoản của tôi', 'Đổi mật khẩu và bật xác thực 2 lớp cho tài khoản của bạn');
    const me = await D.api('/api/auth/me');
    const u = me.user, view = $('#view');
    view.innerHTML = `<div class="sec-grid">
      <form class="box" id="meF"><h3>${icon('user')} ${esc(u.display_name || u.username)}</h3>
        <p class="muted" style="margin-top:-8px">Tên đăng nhập <code>${esc(u.username)}</code> · Quyền <b>${esc(me.role_name)}</b>. Muốn đổi tên hiển thị, SĐT: liên hệ Admin.</p>
        <h4>${icon('key')} Đổi mật khẩu</h4>
        <label class="field"><span>Mật khẩu hiện tại</span><input class="input" name="current" type="password" autocomplete="current-password" required></label>
        <label class="field"><span>Mật khẩu mới (ít nhất 6 ký tự)</span><input class="input" name="next" type="password" autocomplete="new-password" required minlength="6"></label>
        <div class="pw-meter" id="meMeter"><i></i><span></span></div>
        <label class="field"><span>Nhập lại mật khẩu mới</span><input class="input" name="next2" type="password" autocomplete="new-password" required></label>
        <button class="btn btn-accent">${icon('key')} Đổi mật khẩu</button>
        <p class="hint2" style="margin-top:10px">Đổi mật khẩu sẽ đăng xuất bạn khỏi các thiết bị khác.</p></form>
      ${ADM.tfaHtml({ totp_on: u.totp_on, backup_left: me.backup_left })}</div>`;
    D.pwMeter($('#meF').next, $('#meMeter'));
    $('#meF').onsubmit = async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
      if (d.next !== d.next2) return toast('Hai lần nhập mật khẩu mới không khớp', 'error');
      try { await ADM.call('/api/auth/password', { method: 'POST', body: d }); ADM.ST.defaultPw = false; toast('Đã đổi mật khẩu', 'success'); ADM.views.me(); } catch (err) { toast(err.message, 'error'); }
    };
    ADM.tfaWire({ totp_on: u.totp_on }, () => ADM.views.me());
  };
})();
