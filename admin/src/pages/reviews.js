(function () {
  'use strict';
  const { icon, esc, timeAgo, dateTime, toast, $, telHref } = D;
  const ADM = window.ADM = window.ADM || {};
  ADM.views = ADM.views || {};
  let filter = 'pending';

  const stars = (n) => '★★★★★'.slice(0, n) + '<span style="opacity:.25">' + '★★★★★'.slice(n) + '</span>';
  const STATUS = { pending: ['Chờ duyệt', 'warn'], approved: ['Đang hiện', 'ok'], hidden: ['Đã ẩn', 'hid'] };

  ADM.views.reviews = async function () {
    ADM.setTitle('Đánh giá', 'Duyệt đánh giá của khách thuê trước khi hiện lên trang web');
    const r = await ADM.call('/api/admin/reviews' + (filter === 'all' ? '' : '?status=' + filter));
    const c = r.counts;
    if (filter === 'pending' && !c.pending && c.total) { filter = 'all'; return ADM.views.reviews(); }
    const view = $('#view');
    view.innerHTML = `
      <div class="banner info"><p>${icon('shield')} <b>Chỉ hiện đánh giá thật.</b> Khách gửi đánh giá từ trang phòng, kèm số điện thoại (không hiển thị công khai).
        Đánh giá có số điện thoại trùng với khách từng liên hệ / hẹn xem phòng được tự gắn nhãn <b>Đã xác minh</b>. Hãy gọi kiểm tra nếu cần, và đừng sửa nội dung đánh giá của khách.</p></div>
      <div class="box">
        <div class="box-head"><div class="seg" id="rvTabs">${[['pending', 'Chờ duyệt', c.pending], ['approved', 'Đang hiện', c.approved], ['hidden', 'Đã ẩn', c.hidden], ['all', 'Tất cả', c.total]]
          .map(([k, t, n]) => `<button data-f="${k}" class="${k === filter ? 'on' : ''}">${t} <span class="muted">${n}</span></button>`).join('')}</div>
          <span class="muted">${r.summary.count ? `Điểm trung bình trên web: <b style="color:var(--ink)">${String(r.summary.avg).replace('.', ',')}/5</b> từ ${r.summary.count} đánh giá` : 'Chưa có đánh giá nào hiện trên web'}</span></div>
        ${r.items.length ? `<div class="rv-list">${r.items.map((x) => `
          <article class="rv" data-id="${x.id}">
            <div class="rv-head"><span class="rv-stars" title="${x.rating} sao">${stars(x.rating)}</span>
              <b>${esc(x.name)}</b> <a class="muted" href="${telHref(x.phone)}">${esc(x.phone)}</a>
              ${x.verified ? `<span class="pill ok">Đã xác minh</span>` : '<span class="pill hid">Chưa xác minh</span>'}
              <span class="pill ${STATUS[x.status][1]}">${STATUS[x.status][0]}</span>
              <span class="muted" style="margin-left:auto" title="${esc(dateTime(x.created_at))}">${timeAgo(x.created_at)}</span></div>
            ${x.listing_title ? `<div class="sub">Phòng: <a href="/phong/${esc(x.listing_slug)}" target="_blank">${esc(x.listing_code)} · ${esc(x.listing_title)}</a></div>` : '<div class="sub">Đánh giá chung về dịch vụ</div>'}
            <p class="rv-text">${esc(x.comment)}</p>
            <label class="field" style="margin:0"><span>Phản hồi của ${esc(ADM.ST.site.settings.site_name)} (hiện dưới đánh giá)</span>
              <textarea class="input" data-reply rows="2" placeholder="VD: Cảm ơn bạn đã tin tưởng…">${esc(x.reply)}</textarea></label>
            <div class="rv-actions">
              ${x.status !== 'approved' ? `<button class="btn btn-primary btn-sm" data-st="approved">${icon('check')} Duyệt & hiện</button>` : `<button class="btn btn-ghost btn-sm" data-st="hidden">${icon('eyeoff')} Ẩn</button>`}
              ${x.status === 'pending' ? `<button class="btn btn-ghost btn-sm" data-st="hidden">${icon('eyeoff')} Không duyệt</button>` : ''}
              <button class="btn btn-ghost btn-sm" data-ver>${icon(x.verified ? 'x' : 'shield')} ${x.verified ? 'Bỏ xác minh' : 'Đánh dấu đã xác minh'}</button>
              <button class="btn btn-soft btn-sm" data-save-reply>${icon('chat')} Lưu phản hồi</button>
              <button class="btn btn-danger btn-icon btn-sm" data-del title="Xoá đánh giá (VD: spam)" style="margin-left:auto">${icon('trash')}</button>
            </div>
          </article>`).join('')}</div>`
        : `<div class="empty" style="box-shadow:none;padding:30px"><div class="ic tone-0">${icon('star')}</div><h3>${filter === 'pending' ? 'Không có đánh giá chờ duyệt' : 'Chưa có đánh giá'}</h3>
            <p>Khách viết đánh giá ở cuối trang chi tiết phòng. Gợi ý: sau khi khách dọn vào 1–2 tuần, gửi link phòng qua Zalo và nhờ khách đánh giá.</p></div>`}
      </div>`;
    $('#rvTabs').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) { filter = b.dataset.f; ADM.views.reviews(); } };
    view.onclick = async (e) => {
      const card = e.target.closest('.rv'); if (!card) return;
      const id = +card.dataset.id, x = r.items.find((i) => i.id === id);
      const patch = async (body, msg) => {
        try { await ADM.call('/api/admin/reviews/' + id, { method: 'PATCH', body }); ADM.invalidate(); toast(msg, 'success'); ADM.refreshBadges(); ADM.views.reviews(); } catch (err) { toast(err.message, 'error'); }
      };
      const st = e.target.closest('[data-st]');
      if (st) return patch({ status: st.dataset.st, reply: $('[data-reply]', card).value }, st.dataset.st === 'approved' ? 'Đã duyệt – đánh giá đang hiện trên web' : 'Đã ẩn đánh giá');
      if (e.target.closest('[data-ver]')) return patch({ verified: !x.verified }, x.verified ? 'Đã bỏ nhãn xác minh' : 'Đã đánh dấu đã xác minh');
      if (e.target.closest('[data-save-reply]')) return patch({ reply: $('[data-reply]', card).value }, 'Đã lưu phản hồi');
      if (e.target.closest('[data-del]')) {
        if (!(await ADM.confirmBox('Xoá đánh giá?', `Đánh giá của “${x.name}” sẽ bị xoá vĩnh viễn. Chỉ nên xoá spam; đánh giá thật nhưng tiêu cực nên được trả lời thay vì xoá.`, 'Xoá'))) return;
        try { await ADM.call('/api/admin/reviews/' + id, { method: 'DELETE' }); ADM.invalidate(); toast('Đã xoá', 'success'); ADM.refreshBadges(); ADM.views.reviews(); } catch (err) { toast(err.message, 'error'); }
      }
    };
  };
})();
