(function () {
  'use strict';
  const { icon, esc, priceShort, timeAgo, dateTime, toast, $, telHref, zaloHref } = D;
  const ADM = window.ADM = window.ADM || {};
  ADM.views = ADM.views || {};
  const ST_LABEL = { available: ['Còn trống', 'ok'], soon: ['Sắp trống', 'warn'] };

  function message(tpl, it) {
    const o = it.owners[0] || {};
    const codes = it.rooms.map((r) => r.code + (r.address ? ' (' + r.address + ')' : '')).join(', ');
    const me = ADM.ST.user.display_name || ADM.ST.user.username;
    return String(tpl || '')
      .split('{chu_nha}').join(o.name || '')
      .split('{nguoi_gui}').join(me)
      .split('{ten_web}').join(ADM.ST.site.settings.site_name)
      .split('{du_an}').join(it.project ? 'dự án ' + it.project : 'các phòng của anh/chị')
      .split('{phong}').join('phòng ' + codes)
      .replace(/\s{2,}/g, ' ').replace(' ,', ',');
  }

  ADM.views.reminders = async function () {
    ADM.setTitle('Nhắc hỏi chủ nhà', 'Dự án lâu chưa cập nhật – gọi hỏi chủ nhà phòng còn hay không');
    const r = await ADM.call('/api/admin/reminders');
    ADM.refreshBadges();
    const view = $('#view');
    const open = r.items.filter((x) => x.status === 'open'), snoozed = r.items.filter((x) => x.status === 'snoozed');
    const card = (it) => `
      <article class="rm-card ${it.status === 'snoozed' ? 'snoozed' : ''}" data-id="${it.id}">
        <div class="rm-head">
          <div><h3>${icon(it.project ? 'building' : 'user')} ${esc(it.label)}</h3>
            <p class="muted">Không cập nhật <b class="rm-days">${it.quiet_days} ngày</b> · lần cuối ${esc(dateTime(it.last_activity))}${it.status === 'snoozed' ? ` · <span class="pill warn">Nhắc lại ${timeAgo(it.snooze_until).replace('trước', 'sau')}</span>` : ''}</p></div>
          <div class="rm-owner">${it.owners.length ? it.owners.map((o) => `<div class="rm-o"><b>${esc(o.name || 'Chủ nhà')}</b>${o.phone ? ` <span class="muted">${esc(o.phone)}</span>
              <a class="btn btn-primary btn-sm" href="${telHref(o.phone)}">${icon('phone')} Gọi</a><a class="btn btn-soft btn-sm" href="${zaloHref(o.phone)}" target="_blank" rel="noopener">${icon('chat')} Zalo</a>` : ''}</div>`).join('')
            : `<span class="muted">${icon('alert')} Chưa có SĐT chủ nhà – thêm trong thông tin phòng</span>`}</div>
        </div>
        <div class="rm-rooms">${it.rooms.map((x) => `
          <div class="rm-room ${x.fresh ? 'fresh' : ''}" data-room="${x.id}">
            <div class="rm-info"><span class="code">${esc(x.code)}</span> <b>${esc(x.address || x.title)}</b>
              <span class="muted">${esc([x.address ? x.district : '', x.title].filter(Boolean).join(' · '))} · ${priceShort(x.price)}</span>
              <span class="pill ${ST_LABEL[x.status][1]}">${ST_LABEL[x.status][0]}${x.status === 'soon' && x.available_from ? ' ' + esc(x.available_from.split('-').reverse().join('/')) : ''}</span>
              ${x.fresh ? `<span class="pill ok">Đã xác nhận</span>` : `<span class="muted rm-q">${x.quiet_days} ngày chưa kiểm tra</span>`}</div>
            ${x.fresh ? '' : `<div class="rm-acts"><button class="btn btn-soft btn-sm" data-act="confirm">${icon('check')} Vẫn còn</button>
              <button class="btn btn-ghost btn-sm" data-act="rented">Đã cho thuê</button>
              <button class="btn btn-ghost btn-sm" data-act="hidden">Ẩn</button>
              <a class="btn btn-ghost btn-sm btn-icon" href="#/listings/${x.id}" title="Sửa giá / thông tin">${icon('edit')}</a></div>`}
          </div>`).join('')}</div>
        <details class="rm-msg"><summary>${icon('copy')} Tin nhắn mẫu gửi chủ nhà</summary><p class="rm-text">${esc(message(r.template, it))}</p>
          <button class="btn btn-ghost btn-sm" data-copy>${icon('copy')} Chép tin nhắn</button></details>
        <div class="rm-foot">
          <button class="btn btn-primary btn-sm" data-do="confirm_all">${icon('check')} Chủ nhà xác nhận còn tất cả</button>
          <button class="btn btn-ghost btn-sm" data-do="snooze" data-days="1">${icon('clock')} Nhắc lại ngày mai</button>
          <button class="btn btn-ghost btn-sm" data-do="done">Đã xử lý xong</button>
          <button class="btn btn-ghost btn-sm" data-do="dismiss" style="margin-left:auto" title="Không nhắc lần này (sẽ nhắc lại khi dự án lại im lặng ${r.days} ngày)">Bỏ qua</button>
        </div>
      </article>`;
    view.innerHTML = `
      <div class="banner info"><p>${icon('clock')} Mỗi giờ hệ thống tự kiểm tra: dự án nào (hoặc chủ nhà có phòng lẻ) <b>quá ${r.days} ngày</b> không có cập nhật / xác nhận phòng trống sẽ được nhắc <b>1 lần</b>.
        Lời nhắc tự đóng khi mọi phòng trong đó đã được xác nhận, và chỉ nhắc lại khi dự án lại im lặng ${r.days} ngày.</p></div>
      ${open.length ? open.map(card).join('') : `<div class="empty"><div class="ic tone-2">${icon('check')}</div><h3>Không có dự án nào cần hỏi lại</h3><p>Mọi phòng trống đều đã được cập nhật trong ${r.days} ngày qua.</p></div>`}
      ${snoozed.length ? `<h3 class="rm-sec">${icon('clock')} Đang hẹn nhắc lại (${snoozed.length})</h3>${snoozed.map(card).join('')}` : ''}
      ${r.upcoming.length ? `<div class="box"><h3>${icon('calendar')} Sắp đến hạn hỏi</h3><div class="rm-up">${r.upcoming.map((u) => `<span class="chip">${esc(u.label)} · ${u.rooms} phòng · còn ${u.due_in} ngày</span>`).join('')}</div></div>` : ''}
      <div class="box"><div class="box-head"><h3>${icon('settings')} Cài đặt nhắc</h3></div>
        <form id="rmSet" class="rm-set">
          <label class="field"><span>Nhắc khi dự án không cập nhật quá</span><select class="input" name="remind_days">${[3, 5, 7, 10, 14, 21, 30].map((d) => `<option value="${d}" ${d === r.days ? 'selected' : ''}>${d} ngày</option>`).join('')}</select></label>
          <label class="field"><span>Tin nhắn mẫu gửi chủ nhà <small class="muted">– tự điền: {chu_nha} {nguoi_gui} {ten_web} {du_an} {phong}</small></span>
            <textarea class="input" name="remind_template" rows="3">${esc(r.template)}</textarea></label>
          <button class="btn btn-primary btn-sm">${icon('check')} Lưu cài đặt</button>
        </form></div>
      ${r.history.length ? `<div class="box"><h3>${icon('book')} Đã xử lý gần đây</h3><div class="table-wrap"><table class="tbl"><thead><tr><th>Dự án / chủ nhà</th><th>Nhắc lúc</th><th>Kết quả</th></tr></thead><tbody>
        ${r.history.map((h) => `<tr><td>${esc(h.label)}</td><td>${timeAgo(h.created_at)}</td><td><span class="pill ${h.status === 'done' ? 'ok' : 'off'}">${h.status === 'done' ? 'Xong' : 'Bỏ qua'}</span> <span class="muted">${esc(h.resolved_by)} · ${timeAgo(h.resolved_at)}</span></td></tr>`).join('')}
        </tbody></table></div></div>` : ''}`;

    $('#rmSet').onsubmit = async (e) => {
      e.preventDefault();
      try { await ADM.call('/api/admin/settings', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) }); ADM.ST.settings = null; toast('Đã lưu cài đặt nhắc', 'success'); ADM.views.reminders(); } catch (err) { toast(err.message, 'error'); }
    };
    view.onclick = async (e) => {
      const c = e.target.closest('.rm-card'); if (!c) return;
      const it = r.items.find((x) => x.id === +c.dataset.id);
      try {
        if (e.target.closest('[data-copy]')) {
          await navigator.clipboard.writeText(message(r.template, it)); return toast('Đã chép tin nhắn – dán vào Zalo', 'success');
        }
        const act = e.target.closest('[data-act]');
        if (act) {
          const id = +act.closest('[data-room]').dataset.room, a = act.dataset.act;
          await ADM.call('/api/admin/listings/' + id, { method: 'PATCH', body: a === 'confirm' ? { confirm: true } : { status: a } });
          ADM.invalidate();
          toast(a === 'confirm' ? 'Đã ghi nhận phòng vẫn còn' : a === 'rented' ? 'Đã chuyển sang Đã cho thuê' : 'Đã ẩn phòng', 'success');
          return ADM.views.reminders();
        }
        const d = e.target.closest('[data-do]');
        if (d) {
          if (d.dataset.do === 'confirm_all' && !(await ADM.confirmBox('Chủ nhà xác nhận còn tất cả?', `Ghi nhận ${it.rooms.filter((x) => !x.fresh).length} phòng của “${it.label}” vẫn còn đúng thông tin (giá, tình trạng). Phòng nào đã có người thuê hãy bấm “Đã cho thuê” trước.`, 'Xác nhận'))) return;
          const x = await ADM.call('/api/admin/reminders/' + it.id, { method: 'PATCH', body: { action: d.dataset.do, days: +d.dataset.days || 1 } });
          if (d.dataset.do === 'confirm_all') ADM.invalidate();
          toast({ confirm_all: `Đã xác nhận ${x.confirmed} phòng`, snooze: 'Sẽ nhắc lại vào ngày mai', done: 'Đã xong', dismiss: 'Đã bỏ qua lần nhắc này' }[d.dataset.do], 'success');
          ADM.views.reminders();
        }
      } catch (err) { toast(err.message, 'error'); }
    };
  };
})();
