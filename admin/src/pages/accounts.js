(function () {
  'use strict';
  const { icon, esc, timeAgo, dateTime, toast, $, $$, telHref } = D;
  const ADM = window.ADM = window.ADM || {};
  ADM.views = ADM.views || {};

  const ROLES = {
    admin: { name: 'Admin', url: () => D.URLS.admin, tone: 'role-admin', ic: 'shield', desc: 'Trang quản trị chung: khách liên hệ, góp ý khách hàng, đánh giá, tài khoản, nhân sự, danh mục, cài đặt, bảo mật. Vào được cả trang Quản lý dự án.' },
    manager: { name: 'Quản lý dự án', url: () => D.URLS.pm, tone: 'role-pm', ic: 'building', desc: 'Giỏ hàng phòng, dự án / toà nhà, thêm & sửa phòng, nhắc chủ nhà, nhóm Facebook, tips & mẫu bài. Không thấy khách hàng, tài khoản, bảo mật.' },
    sale: { name: 'Sale', url: () => D.URLS.sale, tone: 'role-sale', ic: 'share', desc: 'Lấy hàng, soạn & đăng bài vào hội nhóm. Chỉ xem phòng còn / sắp trống, không sửa được thông số phòng.' },
  };
  const MARKS = new RegExp('[' + String.fromCharCode(0x300) + '-' + String.fromCharCode(0x36f) + ']', 'g');
  const fold = (s) => String(s || '').normalize('NFD').replace(MARKS, '').replace(/[đĐ]/g, 'd').toLowerCase();
  const suggestUser = (name) => {
    const w = fold(name).replace(/[^a-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (!w.length) return '';
    return (w.length > 1 ? w[w.length - 1] + '.' + w[0] : w[0]).slice(0, 40);
  };
  const st = { q: '', role: '' };
  const roleTag = (r) => `<span class="pill ${ROLES[r]?.tone || ''}">${icon(ROLES[r]?.ic || 'user')} ${ROLES[r]?.name || r}</span>`;
  const ago = (iso) => iso ? `<span title="${esc(dateTime(iso))}">${timeAgo(iso)}</span>` : '<span class="muted">Chưa đăng nhập</span>';
  const credText = (role, username, password) => `Thông tin đăng nhập ${ROLES[role].name} – ${ADM.ST.site.settings.site_name}\nTrang: ${ROLES[role].url()}\nTên đăng nhập: ${username}\nMật khẩu: ${password}\n(Lần đầu đăng nhập hệ thống sẽ yêu cầu đổi mật khẩu)`;

  ADM.views.accounts = async function () {
    ADM.setTitle('Tài khoản', 'Tạo tài khoản & phân quyền cho Admin, Quản lý dự án, nhân viên Sale');
    const list = await ADM.call('/api/admin/staff');
    const view = $('#view');
    const n = (f) => list.filter(f).length;
    const noTfa = n((u) => u.role !== 'sale' && u.active && !u.totp_on);
    view.innerHTML = `
      <div class="stat-grid acc-stats">
        ${stat('users', 'tone-0', 'Tổng tài khoản', list.length, `${n((u) => u.active)} đang hoạt động`)}
        ${stat('shield', 'tone-3', 'Admin', n((u) => u.role === 'admin'), 'Quản trị chung')}
        ${stat('building', 'tone-2', 'Quản lý dự án', n((u) => u.role === 'manager'), 'Đăng nhập web riêng')}
        ${stat('share', 'tone-1', 'Sale', n((u) => u.role === 'sale'), 'Đăng nhập /sale')}
        ${stat('zap', 'tone-2', 'Đang trực tuyến', n((u) => u.online), 'Hoạt động trong 5 phút')}
        ${stat('key', 'tone-5', 'Chưa bật 2 lớp', noTfa, 'Tài khoản Admin / Quản lý')}
      </div>
      <div class="role-cards">${Object.entries(ROLES).map(([k, r]) => `<div class="role-card ${r.tone}"><div class="rc-h">${icon(r.ic)} <b>${r.name}</b><a href="${r.url()}" target="_blank">${esc(r.url().replace(/^https?:\/\//, '').replace(/\/$/, ''))} ${icon('external')}</a></div><p>${r.desc}</p></div>`).join('')}</div>
      <div class="box">
        <div class="box-head"><div class="tabs" id="accTabs">${[['', 'Tất cả'], ['admin', 'Admin'], ['manager', 'Quản lý dự án'], ['sale', 'Sale'], ['locked', 'Đã khoá']].map(([k, t]) => `<button data-r="${k}" class="${st.role === k ? 'active' : ''}">${t}</button>`).join('')}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><input class="input" id="accQ" type="search" placeholder="Tìm tên, tên đăng nhập, SĐT…" value="${esc(st.q)}"><button class="btn btn-primary" id="accAdd">${icon('plus')} Thêm tài khoản</button></div></div>
        <div class="table-wrap"><table class="tbl acc-tbl"><thead><tr><th>Người dùng</th><th>Quyền</th><th class="hide-md">Liên hệ</th><th>Đăng nhập gần nhất</th><th class="hide-md">Hoạt động</th><th>Trạng thái</th><th></th></tr></thead><tbody id="accBody"></tbody></table></div>
        <p class="hint2" style="margin:12px 0 0">${icon('info')} Đổi quyền, khoá hoặc đặt lại mật khẩu sẽ <b>đăng xuất ngay</b> người đó trên mọi thiết bị. Luôn phải còn ít nhất 1 Admin đang hoạt động.</p>
      </div>`;
    const draw = () => {
      const q = fold(st.q);
      const rows = list.filter((u) => (st.role === 'locked' ? !u.active : !st.role || u.role === st.role)
        && (!q || fold([u.display_name, u.username, u.phone, u.email].join(' ')).includes(q)));
      $('#accBody').innerHTML = rows.map((u) => `<tr data-id="${u.id}" class="${u.active ? '' : 'row-off'}">
        <td><div class="who-cell"><span class="avatar">${esc((u.display_name || u.username).trim().split(/\s+/).pop().charAt(0).toUpperCase())}${u.online ? '<i class="dot-on" title="Đang trực tuyến"></i>' : ''}</span>
          <div><b>${esc(u.display_name)}</b>${u.me ? ' <span class="muted">(bạn)</span>' : ''}<div class="sub"><code>${esc(u.username)}</code>${u.note ? ' · ' + esc(u.note) : ''}</div></div></div></td>
        <td>${roleTag(u.role)}<div class="sub" style="margin-top:4px">${u.totp_on ? `<span class="pill ok" title="Đã bật xác thực 2 lớp">${icon('shield')} 2 lớp</span>` : ''}${u.must_change_pw ? ' <span class="pill warn" title="Phải đổi mật khẩu khi đăng nhập">Chờ đổi mật khẩu</span>' : ''}</div></td>
        <td class="hide-md">${u.phone ? `<a href="${telHref(u.phone)}">${esc(u.phone)}</a>` : '<span class="muted">—</span>'}${u.email ? `<div class="sub">${esc(u.email)}</div>` : ''}</td>
        <td>${ago(u.last_login)}<div class="sub">${u.sessions ? `${u.sessions} thiết bị đang đăng nhập` : 'Không có phiên'}${u.fails7 ? ` · <span style="color:var(--danger)">${u.fails7} lần sai MK / 7 ngày</span>` : ''}</div></td>
        <td class="hide-md">${u.role === 'sale' ? `<b>${u.shares}</b> bài <span class="muted">(${u.shares7} / 7 ngày)</span>` : '<span class="muted">—</span>'}<div class="sub">${u.minutes30 ? `${fmtMin(u.minutes30)} dùng web / 30 ngày` : 'Chưa ghi nhận thời gian'}</div></td>
        <td>${u.active ? '<span class="pill ok">Hoạt động</span>' : '<span class="pill off">Đã khoá</span>'}</td>
        <td><div class="actions">
          <button class="btn btn-ghost btn-icon" data-a="edit" title="Sửa thông tin & quyền">${icon('edit')}</button>
          <button class="btn btn-ghost btn-icon" data-a="pw" title="Đặt lại mật khẩu">${icon('key')}</button>
          <button class="btn btn-ghost btn-icon" data-a="hist" title="Lịch sử đăng nhập & thiết bị">${icon('clock')}</button>
          ${u.me ? '' : `<button class="btn btn-ghost btn-icon" data-a="more" title="Thêm">${icon('menu')}</button>`}</div></td></tr>`).join('')
        || `<tr><td colspan="7"><div class="empty" style="box-shadow:none;padding:26px"><div class="ic tone-0">${icon('users')}</div><h3>Không có tài khoản phù hợp</h3><p>Đổi bộ lọc hoặc bấm “Thêm tài khoản”.</p></div></td></tr>`;
    };
    draw();
    $('#accTabs').onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; st.role = b.dataset.r; $$('#accTabs button').forEach((x) => x.classList.toggle('active', x === b)); draw(); };
    $('#accQ').oninput = D.debounce((e) => { st.q = e.target.value; draw(); }, 150);
    $('#accAdd').onclick = () => accountForm(null);
    view.onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const u = list.find((x) => x.id === +b.closest('tr').dataset.id);
      const a = b.dataset.a;
      if (a === 'edit') return accountForm(u);
      if (a === 'pw') return resetPw(u);
      if (a === 'hist') return history(u);
      if (a === 'more') return moreMenu(u);
    };
  };
  const stat = (...a) => ADM.stat(...a);
  const fmtMin = (m) => m >= 60 ? `${Math.floor(m / 60)} giờ ${m % 60 ? (m % 60) + ' phút' : ''}`.trim() : `${m} phút`;
  ADM.fmtMin = fmtMin;
  const reload = () => ADM.views.accounts();

  function pwField(name = 'password', label = 'Mật khẩu') {
    return `<div class="field"><span>${label}</span><div class="pw-row"><div class="pw-wrap" style="flex:1"><input class="input" name="${name}" type="text" autocomplete="new-password" minlength="6" required spellcheck="false">
        <button type="button" data-eye aria-label="Ẩn / hiện">${icon('eyeoff')}</button></div><button type="button" class="btn btn-soft" data-gen>${icon('zap')} Tạo ngẫu nhiên</button></div>
      <div class="pw-meter" data-meter><i></i><span></span></div></div>`;
  }
  function wirePw(m, name = 'password') {
    const inp = $(`[name=${name}]`, m);
    D.pwMeter(inp, $('[data-meter]', m));
    $('[data-gen]', m).onclick = () => { inp.value = D.genPw(10); inp.type = 'text'; inp.dispatchEvent(new Event('input')); };
    $('[data-eye]', m).onclick = (e) => { const t = inp.type === 'password'; inp.type = t ? 'text' : 'password'; e.currentTarget.innerHTML = icon(t ? 'eyeoff' : 'eye'); };
    return inp;
  }
  function showCred(role, username, password, title) {
    const txt = credText(role, username, password);
    const m = ADM.modal(`<h3>${icon('check')} ${esc(title)}</h3>
      <div class="cred-card"><div><small>Trang đăng nhập</small><b>${esc(ROLES[role].url())}</b></div><div><small>Tên đăng nhập</small><b>${esc(username)}</b></div><div><small>Mật khẩu</small><b><code>${esc(password)}</code></b></div></div>
      <p class="hint2">Gửi thông tin này cho người dùng qua Zalo / tin nhắn riêng. Mật khẩu <b>chỉ hiện một lần</b> – hệ thống chỉ lưu bản mã hoá, không xem lại được.</p>
      <div class="modal-actions"><button class="btn btn-ghost" data-close>Đóng</button><button class="btn btn-primary" data-copy>${icon('copy')} Sao chép thông tin đăng nhập</button></div>`);
    $('[data-copy]', m).onclick = () => navigator.clipboard?.writeText(txt).then(() => toast('Đã sao chép – dán vào Zalo để gửi', 'success'), () => toast('Không sao chép được, hãy chép tay', 'error'));
  }

  function accountForm(u) {
    const me = u?.me, role = u?.role || 'sale';
    const m = ADM.modal(`<h3>${u ? 'Sửa tài khoản' : 'Thêm tài khoản'}</h3><form id="accF" autocomplete="off">
      ${me ? '' : `<div class="field"><span>Quyền *</span><div class="role-pick">${Object.entries(ROLES).map(([k, r]) => `<label class="${r.tone}"><input type="radio" name="role" value="${k}" ${role === k ? 'checked' : ''}>
        <span><b>${icon(r.ic)} ${r.name}</b><small>${esc(r.desc)}</small><em>Đăng nhập: ${esc(r.url().replace(/^https?:\/\//, ''))}</em></span></label>`).join('')}</div></div>`}
      <div class="grid-2"><label class="field"><span>Họ tên (hiện trong bài đăng) *</span><input class="input" name="display_name" required maxlength="80" value="${esc(u?.display_name || '')}" placeholder="VD: Nguyễn Thị Linh"></label>
        <label class="field"><span>Tên đăng nhập *</span><input class="input" name="username" required pattern="[a-z0-9._\\-]{3,40}" maxlength="40" value="${esc(u?.username || '')}" placeholder="VD: linh.nguyen" autocapitalize="off" spellcheck="false">
          <small>3–40 ký tự: chữ thường không dấu, số, dấu chấm, gạch.</small></label></div>
      <div class="grid-2"><label class="field"><span>SĐT / Zalo</span><input class="input" name="phone" type="tel" maxlength="30" value="${esc(u?.phone || '')}" placeholder="0909…"></label>
        <label class="field"><span>Email</span><input class="input" name="email" type="email" maxlength="120" value="${esc(u?.email || '')}" placeholder="ten@congty.vn"></label></div>
      <label class="field"><span>Ghi chú (chỉ Admin thấy)</span><input class="input" name="note" maxlength="500" value="${esc(u?.note || '')}" placeholder="VD: Phụ trách khu Bình Thạnh"></label>
      ${u ? `${me ? '' : `<label class="switch"><input type="checkbox" name="must_change_pw" ${u.must_change_pw ? 'checked' : ''}> Buộc đổi mật khẩu ở lần đăng nhập tới</label>`}
        <p class="hint2">Muốn đổi mật khẩu? Dùng nút ${icon('key')} <b>Đặt lại mật khẩu</b> ở danh sách.</p>`
      : `${pwField()}
        <label class="switch"><input type="checkbox" name="must_change_pw" checked> Buộc đổi mật khẩu ở lần đăng nhập đầu (khuyên dùng)</label>
        <label class="switch"><input type="checkbox" name="hr" checked> Tạo hồ sơ nhân sự (theo dõi thời gian làm việc, số bài đăng)</label>`}
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary">${icon('check')} ${u ? 'Lưu' : 'Tạo tài khoản'}</button></div></form>`, 'modal-lg');
    const f = $('#accF', m);
    f.display_name.focus();
    if (!u) {
      const pw = wirePw(m); pw.value = D.genPw(10); pw.dispatchEvent(new Event('input'));
      let touched = false;
      f.username.oninput = () => { touched = true; f.username.value = f.username.value.toLowerCase().replace(/\s+/g, '.'); };
      f.display_name.oninput = () => { if (!touched) f.username.value = suggestUser(f.display_name.value); };
    }
    f.onsubmit = async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(f));
      body.must_change_pw = !!f.must_change_pw?.checked;
      if (!u) body.hr = f.hr.checked;
      if (me) delete body.must_change_pw;
      const newRole = body.role || role;
      if (u && !me && newRole !== u.role && !(await ADM.confirmBox(`Đổi quyền ${u.display_name} thành ${ROLES[newRole].name}?`, `Người này sẽ bị đăng xuất và phải đăng nhập lại tại ${ROLES[newRole].url()}.`, 'Đổi quyền'))) return;
      try {
        await ADM.call('/api/admin/staff' + (u ? '/' + u.id : ''), { method: u ? 'PUT' : 'POST', body });
        m.close(); reload();
        if (u) toast('Đã lưu', 'success'); else showCred(newRole, body.username, body.password, 'Đã tạo tài khoản');
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  function resetPw(u) {
    const m = ADM.modal(`<h3>${icon('key')} Đặt lại mật khẩu – ${esc(u.display_name)}</h3><form id="rpF">
      ${pwField('password', 'Mật khẩu mới')}
      ${u.me ? '<p class="hint2">Bạn đang đổi mật khẩu của chính mình: các thiết bị khác sẽ bị đăng xuất.</p>' : `<label class="switch"><input type="checkbox" name="must" checked> Buộc đổi mật khẩu khi đăng nhập</label>
      <p class="hint2">${esc(u.display_name)} sẽ bị đăng xuất khỏi mọi thiết bị.</p>`}
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary">${icon('check')} Đặt lại</button></div></form>`);
    const pw = wirePw(m); pw.value = D.genPw(10); pw.dispatchEvent(new Event('input')); pw.select();
    $('#rpF', m).onsubmit = async (e) => {
      e.preventDefault();
      try {
        await ADM.call('/api/admin/staff/' + u.id, { method: 'PUT', body: { password: pw.value, ...(u.me ? {} : { must_change_pw: e.target.must.checked }) } });
        m.close(); reload(); showCred(u.role, u.username, pw.value, 'Đã đặt lại mật khẩu');
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  function moreMenu(u) {
    const m = ADM.modal(`<h3>${esc(u.display_name)} <span class="muted" style="font-weight:500">(${esc(u.username)})</span></h3>
      <div class="menu-list">
        <button data-m="lock">${icon(u.active ? 'eyeoff' : 'eye')}<span><b>${u.active ? 'Khoá tài khoản' : 'Mở khoá tài khoản'}</b><small>${u.active ? 'Không đăng nhập được nữa, đăng xuất ngay. Dữ liệu vẫn giữ nguyên.' : 'Cho phép đăng nhập lại.'}</small></span></button>
        <button data-m="revoke" ${u.sessions ? '' : 'disabled'}>${icon('logout')}<span><b>Đăng xuất khỏi mọi thiết bị</b><small>${u.sessions ? `${u.sessions} thiết bị đang đăng nhập` : 'Không có thiết bị nào đang đăng nhập'}</small></span></button>
        ${u.totp_on ? `<button data-m="tfa">${icon('shield')}<span><b>Tắt xác thực 2 lớp giúp</b><small>Khi nhân viên mất / đổi điện thoại.</small></span></button>` : ''}
        <button data-m="del" class="danger">${icon('trash')}<span><b>Xoá tài khoản</b><small>${u.role === 'sale' ? 'Bài nháp của sale bị xoá, nhật ký đăng bài vẫn giữ.' : 'Không ảnh hưởng dữ liệu phòng.'} Nên dùng “Khoá” nếu chỉ tạm nghỉ.</small></span></button>
      </div><div class="modal-actions"><button class="btn btn-ghost" data-close>Đóng</button></div>`);
    m.onclick = async (e) => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      const k = b.dataset.m; m.close();
      try {
        if (k === 'lock') { await ADM.call('/api/admin/staff/' + u.id, { method: 'PUT', body: { active: !u.active } }); toast(u.active ? `Đã khoá ${u.display_name}` : 'Đã mở khoá', 'success'); }
        if (k === 'revoke') { const r = await ADM.call(`/api/admin/staff/${u.id}/revoke`, { method: 'POST' }); toast(`Đã đăng xuất ${r.removed} thiết bị`, 'success'); }
        if (k === 'tfa') {
          if (!(await ADM.confirmBox(`Tắt xác thực 2 lớp của ${u.display_name}?`, 'Họ sẽ bị đăng xuất và đăng nhập lại chỉ bằng mật khẩu, sau đó nên bật lại.', 'Tắt 2 lớp'))) return;
          await ADM.call('/api/admin/security/2fa/reset/' + u.id, { method: 'POST' }); toast('Đã tắt xác thực 2 lớp', 'success');
        }
        if (k === 'del') {
          if (!(await ADM.confirmBox(`Xoá tài khoản ${u.display_name}?`, 'Không thể hoàn tác. Hồ sơ nhân sự (nếu có) vẫn được giữ.', 'Xoá'))) return;
          await ADM.call('/api/admin/staff/' + u.id, { method: 'DELETE' }); toast('Đã xoá tài khoản', 'success');
        }
        reload();
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  async function history(u) {
    let r; try { r = await ADM.call(`/api/admin/staff/${u.id}/history`); } catch (e) { return toast(e.message, 'error'); }
    const tone = { login_ok: 'ok', login_fail: 'off', lockout: 'bad', password_change: 'ok', account: '', session_revoke: '', '2fa_on': 'ok', '2fa_off': 'off' };
    const m = ADM.modal(`<h3>${icon('clock')} ${esc(u.display_name)} – lịch sử</h3>
      <p class="muted" style="margin-top:-6px">Tạo ngày ${dateTime(r.user.created_at)} · Đăng nhập gần nhất: ${r.user.last_login ? dateTime(r.user.last_login) : 'chưa có'}</p>
      <h4>Thiết bị đang đăng nhập (${r.sessions.length})</h4>
      ${r.sessions.length ? `<div class="mini-list">${r.sessions.map((x) => `<div class="row" data-sid="${x.sid}"><div><b>${esc(x.ua)}</b> · ${esc(x.app_name)}<br><small class="muted">IP ${esc(x.ip)} · đăng nhập ${dateTime(new Date(x.created_at).toISOString())} · hoạt động ${timeAgo(new Date(x.last_seen).toISOString())}</small></div>
        <button class="btn btn-ghost btn-sm" data-kill>${icon('logout')} Đăng xuất</button></div>`).join('')}</div>` : '<p class="muted">Không có thiết bị nào.</p>'}
      <h4 style="margin-top:16px">Nhật ký (${r.log.length})</h4>
      ${r.log.length ? `<div class="table-wrap" style="max-height:300px;overflow:auto"><table class="tbl"><thead><tr><th>Thời gian</th><th>Sự kiện</th><th>IP</th><th class="hide-md">Chi tiết</th></tr></thead><tbody>
        ${r.log.map((l) => `<tr><td style="white-space:nowrap">${dateTime(l.at)}</td><td><span class="pill ${tone[l.kind] || ''}">${esc(l.kind_name)}</span></td><td><code>${esc(l.ip)}</code></td><td class="hide-md">${esc(l.detail)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Chưa có nhật ký.</p>'}
      <div class="modal-actions"><button class="btn btn-primary" data-close>Đóng</button></div>`, 'modal-lg');
    m.addEventListener('click', async (e) => {
      const row = e.target.closest('[data-kill]')?.closest('[data-sid]'); if (!row) return;
      try { await ADM.call('/api/admin/security/sessions/' + row.dataset.sid, { method: 'DELETE' }); row.remove(); toast('Đã đăng xuất thiết bị', 'success'); } catch (err) { toast(err.message, 'error'); }
    });
  }
})();
