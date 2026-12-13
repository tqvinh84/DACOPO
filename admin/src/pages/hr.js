(function () {
  'use strict';
  const { icon, esc, timeAgo, dateTime, toast, $, $$, telHref } = D;
  const ADM = window.ADM = window.ADM || {};
  ADM.views = ADM.views || {};
  const ROLE_NAME = { admin: 'Admin', manager: 'Quản lý dự án', sale: 'Sale' };
  const STATUS_TONE = { probation: 'warn', official: 'ok', parttime: '', leave: 'off', quit: 'bad' };
  const fmtMin = (m) => !m ? '0' : m >= 60 ? `${Math.floor(m / 60)}g${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m}p`;
  const hhmm = (iso) => iso ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
  const vnDate = (d) => d ? d.split('-').reverse().join('/') : '';
  const st = { q: '', status: 'active' };
  let DATA = null;

  ADM.views.hr = async function () {
    ADM.setTitle('Nhân sự', 'Hồ sơ nhân viên, thời gian sử dụng web, số bài đăng & bảng chấm công');
    DATA = await ADM.call('/api/admin/hr');
    const S = DATA.staff, working = S.filter((x) => x.status !== 'quit');
    const month = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 7), mm = month.slice(5);
    const bday = working.filter((x) => x.birthday && x.birthday.slice(5, 7) === mm);
    const sum = (k) => working.reduce((a, x) => a + (x[k] || 0), 0);
    const view = $('#view');
    view.innerHTML = `
      <div class="stat-grid">
        ${stat('users', 'tone-0', 'Đang làm việc', working.length, `${S.filter((x) => x.status === 'probation').length} thử việc · ${S.filter((x) => x.status === 'quit').length} đã nghỉ`)}
        ${stat('zap', 'tone-2', 'Đang trực tuyến', working.filter((x) => x.online).length, 'Hoạt động trong 5 phút')}
        ${stat('clock', 'tone-3', 'Giờ làm hôm nay', fmtMin(sum('min_today')), `${working.filter((x) => x.min_today).length} người đã vào web`)}
        ${stat('share', 'tone-1', 'Bài đăng hôm nay', sum('shares_today'), `${sum('shares7')} bài trong 7 ngày`)}
        ${stat('calendar', 'tone-5', 'Sinh nhật tháng này', bday.length, bday.map((x) => esc(x.full_name.split(' ').pop()) + ' ' + vnDate(x.birthday).slice(0, 5)).join(', ') || 'Không có')}
      </div>
      ${DATA.no_profile.length ? `<div class="banner info"><p>${icon('info')} <b>${DATA.no_profile.length} tài khoản chưa có hồ sơ nhân sự:</b> ${DATA.no_profile.map((u) => `<a href="#" data-mk="${u.user_id}" style="color:var(--primary);font-weight:600">${esc(u.display_name || u.username)}</a>`).join(', ')} – bấm tên để tạo hồ sơ.</p></div>` : ''}
      <div class="box">
        <div class="box-head"><div class="tabs" id="hrTabs">${[['active', 'Đang làm'], ['probation', 'Thử việc'], ['official', 'Chính thức'], ['leave', 'Tạm nghỉ'], ['quit', 'Đã nghỉ'], ['', 'Tất cả']].map(([k, t]) => `<button data-s="${k}" class="${st.status === k ? 'active' : ''}">${t}</button>`).join('')}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input class="input" id="hrQ" type="search" placeholder="Tìm tên, SĐT, vị trí…" value="${esc(st.q)}" style="max-width:220px">
            <button class="btn btn-primary" id="hrAdd">${icon('plus')} Thêm nhân viên</button></div></div>
        <div class="table-wrap"><table class="tbl hr-tbl"><thead><tr><th>Nhân viên</th><th>Tài khoản</th><th>Trạng thái</th><th title="Thời gian dùng web hôm nay">Hôm nay</th><th class="hide-md">7 ngày</th><th class="hide-md">30 ngày</th><th>Bài đăng</th><th></th></tr></thead><tbody id="hrBody"></tbody></table></div>
        <p class="hint2" style="margin:12px 0 0">${icon('info')} <b>Thời gian dùng web</b> được tự ghi nhận mỗi phút khi nhân viên mở trang Sale / Quản lý dự án trên màn hình <b>và có thao tác</b> (để trang mở rồi bỏ đi quá 3 phút không tính). Dùng để tham khảo chuyên cần, không thay thế chấm công vân tay.</p>
      </div>
      <div class="box"><div class="box-head"><h3>${icon('download')} Bảng chấm công theo tháng</h3></div>
        <p class="hint2" style="margin-top:-6px">Tệp Excel (CSV): mỗi nhân viên 1 dòng, mỗi ngày 1 cột (số giờ dùng web), kèm số ngày làm, tổng giờ, số bài đã đăng.</p>
        <div class="row-btns"><input class="input" type="month" id="tsMonth" value="${month}" max="${month}" style="max-width:190px"><a class="btn btn-soft" id="tsBtn" href="/api/admin/hr/timesheet.csv?month=${month}">${icon('download')} Tải bảng chấm công</a></div></div>`;
    const draw = () => {
      const q = st.q.toLowerCase();
      const rows = S.filter((x) => (st.status === 'active' ? x.status !== 'quit' : !st.status || x.status === st.status)
        && (!q || [x.full_name, x.phone, x.position, x.department, x.username].join(' ').toLowerCase().includes(q)));
      $('#hrBody').innerHTML = rows.map((x) => {
        const target = x.target_posts ? Math.round((x.shares_today / x.target_posts) * 100) : 0;
        return `<tr data-id="${x.id}" class="${x.status === 'quit' ? 'row-off' : ''}">
          <td><div class="who-cell"><span class="avatar">${esc(x.full_name.trim().split(/\s+/).pop().charAt(0).toUpperCase())}${x.online ? '<i class="dot-on" title="Đang trực tuyến"></i>' : ''}</span>
            <div><a href="#" data-a="detail"><b>${esc(x.full_name)}</b></a><div class="sub">${esc([x.position, x.department].filter(Boolean).join(' · ') || '—')}${x.phone ? ` · <a href="${telHref(x.phone)}">${esc(x.phone)}</a>` : ''}</div></div></div></td>
          <td>${x.user_id ? `<code>${esc(x.username)}</code><div class="sub">${ROLE_NAME[x.role] || ''}${x.active ? '' : ' · <span style="color:var(--danger)">đã khoá</span>'}</div>` : '<span class="muted">Chưa có</span>'}</td>
          <td><span class="pill ${STATUS_TONE[x.status] || ''}">${esc(DATA.statuses[x.status] || x.status)}</span>${x.start_date ? `<div class="sub">Từ ${vnDate(x.start_date)}</div>` : ''}</td>
          <td>${x.user_id ? `<b>${fmtMin(x.min_today)}</b><div class="sub">${x.first_today ? 'Vào lúc ' + hhmm(x.first_today) : x.last_seen ? 'Gần nhất ' + timeAgo(x.last_seen) : 'Chưa vào'}</div>` : '—'}</td>
          <td class="hide-md">${x.user_id ? fmtMin(x.min7) : '—'}</td>
          <td class="hide-md">${x.user_id ? `${fmtMin(x.min30)}<div class="sub">${x.days30} ngày · ${x.logins30} lần đăng nhập</div>` : '—'}</td>
          <td>${x.user_id ? `<b>${x.shares_today}</b>${x.target_posts ? `<span class="muted">/${x.target_posts}</span><div class="kpi-bar"><i style="width:${Math.min(100, target)}%" class="${target >= 100 ? 'ok' : ''}"></i></div>` : ''}<div class="sub">${x.shares7} / 7 ngày · ${x.shares30} / 30 ngày</div>` : '—'}</td>
          <td><div class="actions"><button class="btn btn-ghost btn-icon" data-a="detail" title="Xem chi tiết">${icon('zap')}</button><button class="btn btn-ghost btn-icon" data-a="edit" title="Sửa hồ sơ">${icon('edit')}</button><button class="btn btn-danger btn-icon" data-a="del" title="Xoá hồ sơ">${icon('trash')}</button></div></td></tr>`;
      }).join('') || `<tr><td colspan="8"><div class="empty" style="box-shadow:none;padding:26px"><div class="ic tone-0">${icon('users')}</div><h3>Chưa có nhân viên</h3><p>Bấm “Thêm nhân viên”, hoặc tạo tài khoản ở mục Tài khoản (hồ sơ được tạo kèm).</p></div></td></tr>`;
    };
    draw();
    $('#hrTabs').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; st.status = b.dataset.s; $$('#hrTabs button').forEach((x) => x.classList.toggle('active', x === b)); draw(); };
    $('#hrQ').oninput = D.debounce((e) => { st.q = e.target.value; draw(); }, 150);
    $('#hrAdd').onclick = () => form(null);
    $('#tsMonth').onchange = (e) => { $('#tsBtn').href = '/api/admin/hr/timesheet.csv?month=' + e.target.value; };
    view.onclick = async (e) => {
      const mk = e.target.closest('[data-mk]');
      if (mk) { e.preventDefault(); const u = DATA.no_profile.find((x) => x.user_id === +mk.dataset.mk); return form(null, u); }
      const b = e.target.closest('[data-a]'); if (!b) return;
      e.preventDefault();
      const x = S.find((y) => y.id === +b.closest('tr').dataset.id);
      if (b.dataset.a === 'edit') return form(x);
      if (b.dataset.a === 'detail') return detail(x);
      if (b.dataset.a === 'del') {
        if (!(await ADM.confirmBox(`Xoá hồ sơ ${x.full_name}?`, 'Chỉ xoá hồ sơ nhân sự. Tài khoản đăng nhập (nếu có) và dữ liệu sử dụng không bị xoá.', 'Xoá hồ sơ'))) return;
        try { await ADM.call('/api/admin/hr/' + x.id, { method: 'DELETE' }); toast('Đã xoá hồ sơ', 'success'); ADM.views.hr(); } catch (err) { toast(err.message, 'error'); }
      }
    };
  };
  const stat = (...a) => ADM.stat(...a);

  function form(x, fromUser) {
    const d = x || { full_name: fromUser?.display_name || '', user_id: fromUser?.user_id || '', status: 'official', position: fromUser ? ROLE_NAME[fromUser.role] : '' };
    const accounts = [...DATA.no_profile, ...(x?.user_id ? [{ user_id: x.user_id, username: x.username, display_name: x.display_name || x.full_name, role: x.role }] : [])];
    const I = (k, label, type = 'text', ph = '') => `<label class="field"><span>${label}</span><input class="input" name="${k}" type="${type}" value="${esc(d[k] ?? '')}" placeholder="${esc(ph)}"></label>`;
    const m = ADM.modal(`<h3>${x ? 'Sửa hồ sơ nhân viên' : 'Thêm nhân viên'}</h3><form id="hrF">
      <div class="grid-2">${I('full_name', 'Họ tên *', 'text', 'Nguyễn Văn A')}
        <label class="field"><span>Tài khoản đăng nhập</span><select class="input" name="user_id"><option value="">— Không gắn tài khoản —</option>${accounts.map((u) => `<option value="${u.user_id}" ${+d.user_id === u.user_id ? 'selected' : ''}>${esc(u.display_name || u.username)} (${esc(u.username)} · ${ROLE_NAME[u.role]})</option>`).join('')}</select>
          <small>Gắn tài khoản để theo dõi thời gian dùng web & bài đăng.</small></label></div>
      <div class="grid-2">${I('position', 'Vị trí / chức danh', 'text', 'VD: Nhân viên sale')}${I('department', 'Bộ phận / nhóm', 'text', 'VD: Nhóm Bình Thạnh')}</div>
      <div class="grid-2"><label class="field"><span>Trạng thái</span><select class="input" name="status">${Object.entries(DATA.statuses).map(([k, t]) => `<option value="${k}" ${d.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        ${I('target_posts', 'Chỉ tiêu bài đăng / ngày', 'number', 'VD: 10')}</div>
      <div class="grid-2">${I('start_date', 'Ngày vào làm', 'date')}${I('end_date', 'Ngày nghỉ việc', 'date')}</div>
      <div class="grid-2">${I('phone', 'Số điện thoại', 'tel')}${I('email', 'Email', 'email')}</div>
      <div class="grid-2">${I('birthday', 'Ngày sinh', 'date')}${I('id_number', 'Số CCCD', 'text')}</div>
      ${I('address', 'Địa chỉ thường trú / tạm trú')}
      <div class="grid-2">${I('emergency', 'Liên hệ khẩn cấp', 'text', 'VD: Mẹ – 0909…')}${I('bank', 'Tài khoản nhận lương', 'text', 'VD: VCB 0123… Nguyễn Văn A')}</div>
      <label class="field"><span>Ghi chú (đánh giá, lương thưởng, kỷ luật…)</span><textarea class="input" name="note" rows="3">${esc(d.note || '')}</textarea></label>
      <label class="switch" id="lockRow" hidden><input type="checkbox" name="lock_account" checked> Khoá tài khoản đăng nhập khi chuyển sang “Đã nghỉ việc”</label>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary">${icon('check')} Lưu</button></div></form>`, 'modal-lg');
    const f = $('#hrF', m);
    f.full_name.focus();
    const sync = () => { $('#lockRow', m).hidden = !(f.status.value === 'quit' && f.user_id.value); };
    f.status.onchange = sync; f.user_id.onchange = sync; sync();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(f)); body.lock_account = f.lock_account.checked;
      if (body.status === 'quit' && !body.end_date) body.end_date = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
      try {
        const r = await ADM.call('/api/admin/hr' + (x ? '/' + x.id : ''), { method: x ? 'PUT' : 'POST', body });
        m.close(); toast(r.locked ? 'Đã lưu & khoá tài khoản đăng nhập' : 'Đã lưu hồ sơ', 'success'); ADM.views.hr();
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  async function detail(x) {
    let r; try { r = await ADM.call(`/api/admin/hr/${x.id}/detail?days=30`); } catch (e) { return toast(e.message, 'error'); }
    const ser = r.series, max = Math.max(60, ...ser.map((d) => d.sale + d.pm + d.admin));
    const tot = ser.reduce((a, d) => a + d.sale + d.pm + d.admin, 0), days = ser.filter((d) => d.sale + d.pm + d.admin).length;
    const shares = ser.reduce((a, d) => a + d.shares, 0);
    const h = r.staff;
    const info = [['Vị trí', h.position], ['Bộ phận', h.department], ['Trạng thái', DATA.statuses[h.status]], ['Ngày vào làm', vnDate(h.start_date)], ['Ngày nghỉ', vnDate(h.end_date)],
      ['Điện thoại', h.phone], ['Email', h.email], ['Ngày sinh', vnDate(h.birthday)], ['CCCD', h.id_number], ['Địa chỉ', h.address], ['Khẩn cấp', h.emergency], ['Nhận lương', h.bank],
      ['Tài khoản', h.username ? `${h.username} (${ROLE_NAME[h.role]})` : ''], ['Chỉ tiêu', h.target_posts ? h.target_posts + ' bài / ngày' : '']].filter(([, v]) => v);
    const m = ADM.modal(`<h3>${icon('user')} ${esc(h.full_name)}</h3>
      <div class="hr-info">${info.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('')}</div>
      ${h.note ? `<p class="hr-note">${esc(h.note)}</p>` : ''}
      ${h.user_id ? `<div class="stat-grid hr-mini">
        ${stat('clock', 'tone-3', 'Dùng web 30 ngày', fmtMin(tot), `${days} ngày có làm · TB ${fmtMin(Math.round(tot / Math.max(1, days)))}/ngày`)}
        ${stat('share', 'tone-1', 'Bài đăng 30 ngày', shares, h.target_posts ? `Chỉ tiêu ${h.target_posts * days} (theo ngày làm)` : '')}
      </div>
      <h4>Thời gian dùng web mỗi ngày (30 ngày)</h4>
      <div class="legend"><span class="lg-sale">Trang sale</span><span class="lg-pm">Quản lý dự án</span><span class="lg-admin">Admin</span></div>
      <div class="bars hr-bars">${ser.map((d) => `<div class="bar" title="${vnDate(d.day)}: ${fmtMin(d.sale + d.pm + d.admin)}${d.first ? ` (${hhmm(d.first)}–${hhmm(d.last)})` : ''} · ${d.shares} bài">
        <div class="stack" style="height:${((d.sale + d.pm + d.admin) / max) * 100}%"><i class="s" style="flex:${d.sale}"></i><i class="p" style="flex:${d.pm}"></i><i class="a" style="flex:${d.admin}"></i></div>${d.shares ? `<em>${d.shares}</em>` : ''}<span>${d.day.slice(8)}</span></div>`).join('')}</div>
      <p class="hint2">Số nhỏ trên cột = số bài đăng trong ngày. Rê chuột / chạm vào cột để xem giờ bắt đầu – kết thúc.</p>
      <div class="two-col" style="gap:14px"><div><h4>Bài đăng gần đây</h4>${r.recent.length ? `<div class="mini-list">${r.recent.map((p) => `<div class="row"><div>${esc(p.group_name)}<br><small class="muted">${dateTime(p.created_at)} · ${esc(p.listing_codes)}</small></div>${p.post_url ? `<a href="${esc(p.post_url)}" target="_blank" rel="noopener">${icon('external')}</a>` : ''}</div>`).join('')}</div>` : '<p class="muted">Chưa có.</p>'}</div>
        <div><h4>Đăng nhập & tài khoản</h4>${r.logins.length ? `<div class="mini-list">${r.logins.map((l) => `<div class="row"><div>${esc(l.kind_name)}<br><small class="muted">${dateTime(l.at)} · IP ${esc(l.ip)}</small></div></div>`).join('')}</div>` : '<p class="muted">Chưa có.</p>'}</div></div>`
      : '<div class="banner"><p>' + icon('info') + ' Hồ sơ chưa gắn tài khoản đăng nhập nên chưa có số liệu sử dụng web & bài đăng. Bấm <b>Sửa</b> để gắn tài khoản.</p></div>'}
      <div class="modal-actions"><button class="btn btn-ghost" data-edit>${icon('edit')} Sửa hồ sơ</button><button class="btn btn-primary" data-close>Đóng</button></div>`, 'modal-lg');
    $('[data-edit]', m).onclick = () => { m.close(); form(x); };
  }
})();
