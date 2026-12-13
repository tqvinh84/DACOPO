(function () {
  'use strict';
  const { icon, esc, timeAgo, dateTime, toast, $ } = D;
  const ADM = window.ADM = window.ADM || {};
  ADM.views = ADM.views || {};
  let logKind = '';

  const KIND_TONE = { login_ok: 'ok', login_fail: 'off', lockout: 'bad', ban: 'bad', waf_block: 'bad', allowlist_block: 'bad', '2fa_fail': 'bad', flood: 'bad', unban: 'ok', '2fa_on': 'ok' };
  const until = (t) => t > Date.now() + 50 * 365 * 864e5 ? 'Vĩnh viễn' : 'đến ' + dateTime(new Date(t).toISOString());
  const stat = (...a) => ADM.stat(...a);
  const codesHtml = (codes) => `<div class="sec-codes">${codes.map((c) => `<code>${esc(c)}</code>`).join('')}</div>
    <p class="muted" style="font-size:.85rem">Mỗi mã dùng được <b>1 lần</b> để đăng nhập khi mất điện thoại. Hãy chép ra giấy hoặc lưu ở nơi an toàn (không lưu chung với mật khẩu).</p>
    <div class="modal-actions"><button class="btn btn-ghost" data-copy>${icon('copy')} Chép các mã</button><button class="btn btn-primary" data-close>Tôi đã lưu</button></div>`;
  function showCodes(codes, title) {
    const m = ADM.modal(`<h3>${icon('key')} ${esc(title)}</h3>${codesHtml(codes)}`);
    $('[data-copy]', m).onclick = () => navigator.clipboard.writeText(codes.join('\n')).then(() => toast('Đã chép mã dự phòng', 'success'), () => toast('Không chép được, hãy ghi tay', 'error'));
  }

  function tfaHtml(me) {
    return `<div class="box" id="tfaBox">
          <div class="box-head"><h3>${icon('key')} Xác thực 2 lớp của bạn</h3>${me.totp_on ? '<span class="pill ok">Đang bật</span>' : '<span class="pill bad">Chưa bật</span>'}</div>
          ${me.totp_on ? `
            <p>Mỗi lần đăng nhập, ngoài mật khẩu bạn cần nhập mã 6 số trên điện thoại. Kẻ gian có mật khẩu cũng không vào được.</p>
            <p class="muted">Còn <b>${me.backup_left}</b> mã dự phòng chưa dùng.</p>
            <div class="row-btns"><button class="btn btn-soft btn-sm" id="tfaBackup">${icon('key')} Tạo mã dự phòng mới</button>
              <button class="btn btn-ghost btn-sm" id="tfaOff">${icon('x')} Tắt xác thực 2 lớp</button></div>`
          : `<ol class="sec-steps"><li>Cài ứng dụng <b>Google Authenticator</b> hoặc <b>Microsoft Authenticator</b> trên điện thoại (miễn phí).</li>
              <li>Bấm nút bên dưới, dùng ứng dụng quét mã QR.</li><li>Nhập mã 6 số ứng dụng hiện ra để xác nhận.</li></ol>
            <button class="btn btn-primary" id="tfaStart">${icon('shield')} Bắt đầu cài đặt</button><div id="tfaSetup"></div>`}
        </div>`;
  }
  function tfaWire(me, reload) {
    if (!me.totp_on) {
      $('#tfaStart').onclick = async () => {
        let x; try { x = await ADM.call('/api/admin/security/2fa/setup', { method: 'POST' }); } catch (e) { return toast(e.message, 'error'); }
        $('#tfaStart').hidden = true;
        const pretty = x.secret.match(/.{1,4}/g).join(' ');
        $('#tfaSetup').innerHTML = `<div class="sec-qr">
            <div class="qr">${D.qrSvg(x.uri, 4)}</div>
            <div><p><b>Bước 2:</b> Trong ứng dụng, chọn <b>+</b> → <b>Quét mã QR</b> và quét mã bên cạnh.</p>
              <p class="muted" style="font-size:.85rem">Không quét được? Chọn “Nhập khoá thiết lập” và gõ khoá: <br><code class="sec-key">${esc(pretty)}</code></p>
              <p class="muted" style="font-size:.85rem">Đang mở trên điện thoại? <a href="${esc(x.uri)}">Bấm vào đây để thêm vào ứng dụng</a>.</p></div></div>
          <form id="tfaForm" class="row-btns" style="margin-top:12px"><input class="input otp-input" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456" required style="max-width:160px">
            <button class="btn btn-primary">${icon('check')} Xác nhận & bật</button></form>`;
        $('#tfaForm').onsubmit = async (e) => {
          e.preventDefault();
          try {
            const y = await ADM.call('/api/admin/security/2fa/enable', { method: 'POST', body: { code: e.target.code.value } });
            ADM.ST.user.totp_on = true;
            toast('Đã bật xác thực 2 lớp', 'success'); reload();
            showCodes(y.backup_codes, 'Lưu lại mã dự phòng');
          } catch (err) { toast(err.message, 'error'); e.target.code.select(); }
        };
        $('#tfaForm').code.focus();
      };
    } else {
      const askPw = (title, text, ok) => new Promise((resolve) => {
        const m = ADM.modal(`<h3>${esc(title)}</h3><p class="muted">${esc(text)}</p><label class="field"><span>Mật khẩu của bạn</span><input class="input" type="password" name="pw" autocomplete="current-password"></label>
          <div class="modal-actions"><button class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary" data-ok>${esc(ok)}</button></div>`);
        $('[name=pw]', m).focus();
        $('[data-ok]', m).onclick = () => { const v = $('[name=pw]', m).value; m.close(); resolve(v); };
        $('[name=pw]', m).onkeydown = (e) => { if (e.key === 'Enter') $('[data-ok]', m).click(); };
      });
      $('#tfaBackup').onclick = async () => {
        const pw = await askPw('Tạo mã dự phòng mới', 'Các mã dự phòng cũ sẽ không dùng được nữa.', 'Tạo mã mới'); if (!pw) return;
        try { const y = await ADM.call('/api/admin/security/2fa/backup', { method: 'POST', body: { password: pw } }); showCodes(y.backup_codes, 'Mã dự phòng mới'); reload(); } catch (e) { toast(e.message, 'error'); }
      };
      $('#tfaOff').onclick = async () => {
        const pw = await askPw('Tắt xác thực 2 lớp?', 'Tài khoản sẽ chỉ còn được bảo vệ bằng mật khẩu.', 'Tắt'); if (!pw) return;
        try { await ADM.call('/api/admin/security/2fa/disable', { method: 'POST', body: { password: pw } }); toast('Đã tắt xác thực 2 lớp', 'success'); reload(); } catch (e) { toast(e.message, 'error'); }
      };
    }
  }
  ADM.tfaHtml = tfaHtml; ADM.tfaWire = tfaWire;

  ADM.views.security = async function () {
    ADM.setTitle('Bảo mật & tường lửa', 'Bảo vệ trang quản trị khỏi người lạ và các cuộc dò quét tự động');
    const r = await ADM.call('/api/admin/security' + (logKind ? '?kind=' + logKind : ''));
    const c = r.counts || {}, s = r.settings, view = $('#view');
    const noTwoFa = r.users.filter((u) => u.role !== 'sale' && u.active && !u.totp_on);
    const attacks = (c.waf_block || 0) + (c.ban || 0) + (c.flood || 0);
    view.innerHTML = `
      ${r.firewall_off ? `<div class="banner bad"><p>${icon('alert')} <b>Tường lửa đang TẮT</b> do máy chủ chạy với <code>DACOPO_FIREWALL_OFF=1</code> (chế độ khẩn cấp). Không chặn IP, không giới hạn IP quản trị. Hãy bỏ biến này và khởi động lại sau khi xử lý xong.</p></div>` : ''}
      ${!r.me.totp_on ? `<div class="banner bad"><p>${icon('shield')} <b>Tài khoản của bạn chưa bật xác thực 2 lớp.</b> Chỉ cần lộ mật khẩu là người khác vào được trang quản trị. Bật ngay ở mục bên dưới (mất khoảng 1 phút).</p></div>` : ''}
      <div class="stat-grid sec-stats">
        ${stat('shield', 'tone-2', 'Chặn tấn công (24 giờ)', attacks, `${c.waf_block || 0} yêu cầu độc hại bị chặn`)}
        ${stat('alert', 'tone-1', 'Đăng nhập sai (24 giờ)', c.login_fail || 0, `${c.lockout || 0} lần tạm khoá`)}
        ${stat('x', 'tone-5', 'IP đang bị chặn', r.bans.length, r.bans.length ? 'Xem danh sách bên dưới' : 'Không có')}
        ${stat('user', 'tone-0', 'Phiên đang đăng nhập', r.sessions.length, `${r.sessions.filter((x) => x.role === 'admin').length} phiên quản trị`)}
      </div>

      <div class="sec-grid">
        ${tfaHtml(r.me)}
        <div class="box">
          <div class="box-head"><h3>${icon('settings')} Chính sách đăng nhập</h3></div>
          <label class="switch"><input type="checkbox" id="optReq" ${s.require_2fa ? 'checked' : ''}> Bắt buộc mọi tài khoản quản trị dùng xác thực 2 lớp</label>
          ${noTwoFa.length ? `<p class="muted" style="font-size:.85rem;margin:4px 0 12px 46px">Chưa bật: ${noTwoFa.map((u) => '<b>' + esc(u.display_name || u.username) + '</b>').join(', ')}${s.require_2fa ? ' – họ sẽ phải bật ngay khi vào trang quản trị.' : ''}</p>` : '<p class="muted" style="font-size:.85rem;margin:4px 0 12px 46px">Mọi tài khoản quản trị đều đã bật.</p>'}
          <label class="switch"><input type="checkbox" id="optWaf" ${s.waf ? 'checked' : ''}> Tường lửa ứng dụng: chặn dò quét & chèn mã độc (nên bật)</label>
          <label class="field" style="margin-top:12px"><span>Tự đăng xuất phiên quản trị khi không dùng</span>
            <select class="input" id="optIdle">${[[60, '1 giờ'], [240, '4 giờ'], [480, '8 giờ (khuyên dùng)'], [1440, '1 ngày'], [0, 'Không tự đăng xuất']].map(([v, t]) => `<option value="${v}" ${+s.idle_min === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <p class="muted" style="font-size:.85rem;margin:0">Luôn bật sẵn: khoá 15 phút khi sai mật khẩu 5 lần; tự chặn IP 1 giờ (tái phạm 24 giờ) khi dò mật khẩu, dò tệp nhạy cảm hoặc dùng công cụ tấn công.</p>
        </div>
      </div>

      <div class="box">
        <div class="box-head"><h3>${icon('pin')} Chỉ cho vào trang quản trị từ các IP sau</h3>${s.admin_ips.trim() ? '<span class="pill ok">Đang giới hạn</span>' : '<span class="pill off">Không giới hạn</span>'}</div>
        <p>Để trống = đăng nhập quản trị từ bất kỳ đâu. Nếu văn phòng có <b>IP tĩnh</b>, hãy điền vào đây: người ngoài có mật khẩu cũng không mở được trang quản trị. <b>Tài khoản sale không bị ảnh hưởng.</b></p>
        <p>IP hiện tại của bạn: <code>${esc(r.ip)}</code> <button class="btn btn-ghost btn-sm" id="addMyIp">${icon('plus')} Thêm IP này</button>
          ${!r.trust_proxy && /^(127\.|::1)/.test(r.ip) ? '<br><span class="muted" style="font-size:.85rem">Bạn đang mở trên chính máy chủ. Khi chạy trên web sau Caddy/Nginx, hãy bật TRUST_PROXY=1 để thấy IP thật.</span>' : ''}</p>
        <textarea class="input" id="optIps" rows="4" placeholder="Mỗi dòng 1 IP hoặc dải mạng, có thể ghi chú sau dấu #&#10;VD:  113.161.20.15   # văn phòng&#10;     14.232.0.0/16   # nhà mạng của anh Nam">${esc(s.admin_ips)}</textarea>
        <div class="row-btns" style="margin-top:10px"><button class="btn btn-primary btn-sm" id="saveIps">${icon('check')} Lưu danh sách IP</button>
          <span class="muted" style="font-size:.85rem">Lỡ tự khoá mình? Chạy máy chủ với <code>DACOPO_FIREWALL_OFF=1</code> hoặc chạy <code>reset-password</code> để gỡ.</span></div>
      </div>

      <div class="box">
        <div class="box-head"><h3>${icon('x')} IP đang bị chặn</h3><button class="btn btn-ghost btn-sm" id="banAdd">${icon('plus')} Chặn 1 IP</button></div>
        ${r.bans.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>IP</th><th>Lý do</th><th class="hide-md">Số lần</th><th>Thời hạn</th><th></th></tr></thead><tbody>
          ${r.bans.map((b) => `<tr><td><code>${esc(b.ip)}</code></td><td>${esc(b.reason)}<br><span class="muted" style="font-size:.8rem">${esc(b.banned_by)} · ${timeAgo(b.created_at)}</span></td>
            <td class="hide-md">${b.times}</td><td>${esc(until(b.until))}</td><td><button class="btn btn-soft btn-sm" data-unban="${esc(b.ip)}">Bỏ chặn</button></td></tr>`).join('')}
          </tbody></table></div>` : '<p class="muted">Chưa có IP nào bị chặn.</p>'}
      </div>

      <div class="box">
        <div class="box-head"><h3>${icon('user')} Phiên đăng nhập đang hoạt động</h3><button class="btn btn-ghost btn-sm" id="revokeAll">${icon('logout')} Đăng xuất tất cả nơi khác</button></div>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>Tài khoản</th><th>Thiết bị · IP</th><th class="hide-md">Đăng nhập</th><th>Hoạt động</th><th></th></tr></thead><tbody>
          ${r.sessions.map((x) => `<tr><td><b>${esc(x.display_name || x.username)}</b> <span class="pill ${x.role === 'admin' ? 'bad' : 'off'}">${x.role === 'admin' ? 'Quản trị' : 'Sale'}</span>${x.current ? ' <span class="pill ok">Phiên này</span>' : ''}</td>
            <td>${esc(x.ua)}<br><code style="font-size:.8rem">${esc(x.ip || '–')}</code></td>
            <td class="hide-md">${x.created_at ? timeAgo(new Date(x.created_at).toISOString()) : '–'}</td><td>${x.last_seen ? timeAgo(new Date(x.last_seen).toISOString()) : '–'}</td>
            <td>${x.current ? '' : `<button class="btn btn-ghost btn-sm" data-revoke="${x.sid}">Đăng xuất</button>`}</td></tr>`).join('')}
        </tbody></table></div>
      </div>

      <div class="box">
        <div class="box-head"><h3>${icon('book')} Nhật ký bảo mật</h3>
          <select class="input" id="logKind" style="width:auto"><option value="">Tất cả sự kiện</option>${Object.entries(r.kinds).map(([k, t]) => `<option value="${k}" ${k === logKind ? 'selected' : ''}>${esc(t)}${c[k] ? ` (${c[k]} hôm nay)` : ''}</option>`).join('')}</select></div>
        ${r.log.length ? `<div class="table-wrap"><table class="tbl sec-log"><thead><tr><th>Thời gian</th><th>Sự kiện</th><th>IP</th><th class="hide-md">Chi tiết</th><th></th></tr></thead><tbody>
          ${r.log.map((l) => `<tr><td title="${esc(dateTime(l.at))}">${timeAgo(l.at)}</td><td><span class="pill ${KIND_TONE[l.kind] || 'off'}">${esc(r.kinds[l.kind] || l.kind)}</span>${l.username ? `<br><b>${esc(l.username)}</b>` : ''}</td>
            <td><code style="font-size:.8rem">${esc(l.ip)}</code></td><td class="hide-md sec-detail">${esc(l.detail)}</td>
            <td>${l.ip && l.ip !== r.ip && !r.bans.some((b) => b.ip === l.ip) && ['waf_block', 'login_fail', 'lockout', '2fa_fail', 'allowlist_block', 'flood'].includes(l.kind) ? `<button class="btn btn-ghost btn-sm" data-ban="${esc(l.ip)}">Chặn</button>` : ''}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="muted">Chưa có sự kiện nào.</p>'}
      </div>`;

    const reload = () => ADM.views.security();
    const save = async (body, msg) => { try { await ADM.call('/api/admin/security/settings', { method: 'PUT', body }); toast(msg, 'success'); reload(); } catch (e) { toast(e.message, 'error'); reload(); } };
    $('#optReq').onchange = (e) => save({ require_2fa: e.target.checked }, e.target.checked ? 'Đã bắt buộc xác thực 2 lớp cho quản trị' : 'Đã bỏ bắt buộc');
    $('#optWaf').onchange = (e) => save({ waf: e.target.checked }, e.target.checked ? 'Đã bật tường lửa ứng dụng' : 'Đã tắt tường lửa ứng dụng');
    $('#optIdle').onchange = (e) => save({ idle_min: +e.target.value }, 'Đã lưu');
    $('#addMyIp').onclick = () => { const t = $('#optIps'); if (!t.value.includes(r.ip)) t.value = (t.value.trim() ? t.value.trim() + '\n' : '') + r.ip + '   # IP hiện tại'; t.focus(); };
    $('#saveIps').onclick = async () => {
      const v = $('#optIps').value;
      if (v.trim() && !(await ADM.confirmBox('Giới hạn IP quản trị?', 'Sau khi lưu, chỉ các IP trong danh sách mới mở được trang quản trị. Nếu văn phòng đổi mạng/IP, bạn sẽ cần sửa lại danh sách từ một IP được phép.', 'Lưu & giới hạn'))) return;
      save({ admin_ips: v }, v.trim() ? 'Đã giới hạn IP quản trị' : 'Đã bỏ giới hạn IP');
    };
    $('#logKind').onchange = (e) => { logKind = e.target.value; reload(); };
    $('#revokeAll').onclick = async () => {
      if (!(await ADM.confirmBox('Đăng xuất tất cả nơi khác?', 'Mọi tài khoản (cả sale) trên các máy khác sẽ phải đăng nhập lại. Dùng khi nghi lộ mật khẩu.', 'Đăng xuất tất cả'))) return;
      try { const x = await ADM.call('/api/admin/security/sessions/revoke-all', { method: 'POST' }); toast(`Đã đăng xuất ${x.removed} phiên`, 'success'); reload(); } catch (e) { toast(e.message, 'error'); }
    };
    $('#banAdd').onclick = () => banModal('');
    function banModal(ip) {
      const m = ADM.modal(`<h3>${icon('x')} Chặn địa chỉ IP</h3>
        <label class="field"><span>Địa chỉ IP</span><input class="input" name="ip" value="${esc(ip)}" placeholder="VD: 103.21.4.9"></label>
        <label class="field"><span>Thời hạn</span><select class="input" name="hours"><option value="1">1 giờ</option><option value="24" selected>1 ngày</option><option value="168">7 ngày</option><option value="0">Vĩnh viễn</option></select></label>
        <label class="field"><span>Lý do (ghi chú)</span><input class="input" name="reason" placeholder="VD: Spam đặt lịch xem phòng"></label>
        <div class="modal-actions"><button class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary" data-ok>Chặn</button></div>`);
      $('[data-ok]', m).onclick = async () => {
        try { await ADM.call('/api/admin/security/bans', { method: 'POST', body: { ip: $('[name=ip]', m).value.trim(), hours: +$('[name=hours]', m).value, reason: $('[name=reason]', m).value } }); m.close(); toast('Đã chặn IP', 'success'); reload(); } catch (e) { toast(e.message, 'error'); }
      };
    }
    view.onclick = async (e) => {
      const ub = e.target.closest('[data-unban]'), rv = e.target.closest('[data-revoke]'), bn = e.target.closest('[data-ban]');
      try {
        if (ub) { await ADM.call('/api/admin/security/bans/' + encodeURIComponent(ub.dataset.unban), { method: 'DELETE' }); toast('Đã bỏ chặn', 'success'); reload(); }
        else if (rv) { await ADM.call('/api/admin/security/sessions/' + rv.dataset.revoke, { method: 'DELETE' }); toast('Đã đăng xuất phiên đó', 'success'); reload(); }
        else if (bn) banModal(bn.dataset.ban);
      } catch (err) { toast(err.message, 'error'); }
    };

    tfaWire(r.me, reload);
  };
})();
