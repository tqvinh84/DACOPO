(function () {
  'use strict';
  const { icon, esc, timeAgo, toast, $, $$ } = D;
  const ADM = window.ADM = window.ADM || {};
  ADM.views = ADM.views || {};
  let tab = 'tips';

  ADM.views.content = async function () {
    ADM.setTitle('Tips & bài mẫu', 'Chia sẻ kinh nghiệm đăng bài cho sale · dạy AI viết đúng giọng văn hội nhóm');
    const view = $('#view');
    const [tips, samples, ai] = await Promise.all([ADM.call('/api/admin/tips'), ADM.call('/api/admin/post-samples'), ADM.call('/api/admin/assistant/status')]);
    view.innerHTML = `<div class="box" style="padding:10px 14px"><div class="seg" id="ctTabs">
        <button data-t="tips" class="${tab === 'tips' ? 'on' : ''}">${icon('bulb')} Tips đăng bài <span class="muted">${tips.items.length}</span></button>
        <button data-t="samples" class="${tab === 'samples' ? 'on' : ''}">${icon('sparkle')} Bài mẫu cho AI <span class="muted">${samples.length}</span></button></div></div>
      <div id="ctBody"></div>`;
    $('#ctTabs').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; ADM.views.content(); } };
    if (tab === 'tips') drawTips(tips); else drawSamples(samples, ai.ai);
  };

  function drawTips(data) {
    const items = data.items;
    const body = $('#ctBody');
    body.innerHTML = `<div class="banner info"><p>${icon('bulb')} Tips hiện ở mục <b>Tips đăng bài</b> trên trang sale (<a href="${D.URLS.sale}#tips" target="_blank">xem như sale</a>).
        Tip <b>📌 quan trọng</b> còn hiện ngay cạnh khung soạn bài. Thêm <b>ảnh chụp màn hình từng bước</b> để sale làm theo dễ hơn.</p></div>
      <div class="box"><div class="box-head"><h3>${icon('bulb')} Tips đăng bài (${items.length})</h3><button class="btn btn-primary btn-sm" id="tipNew">${icon('plus')} Thêm tip</button></div>
      ${items.length ? `<div class="ct-list">${items.map((t) => `<article class="ct-item ${t.published ? '' : 'off'}" data-id="${t.id}">
          ${t.images[0] ? `<img class="ct-cover" src="${esc(t.images[0].thumb)}" alt="">` : `<div class="ct-cover ph">${icon('bulb')}</div>`}
          <div class="ct-main"><div class="ct-h">${t.pinned ? '📌 ' : ''}<b>${esc(t.title)}</b></div>
            <div class="ct-meta"><span class="pill">${esc(t.platform)}</span>${t.published ? '<span class="pill ok">Đang chia sẻ</span>' : '<span class="pill hid">Bản nháp – sale chưa thấy</span>'}
              ${t.images.length ? `<span class="muted">${icon('image')} ${t.images.length} ảnh</span>` : ''}<span class="muted">sửa ${timeAgo(t.updated_at)}</span></div>
            <p class="ct-ex">${esc(t.content)}</p></div>
          <div class="ct-act"><button class="btn btn-soft btn-sm" data-edit>${icon('edit')} Sửa</button>
            <button class="btn btn-ghost btn-sm" data-pub>${t.published ? icon('eyeoff') + ' Ẩn' : icon('eye') + ' Chia sẻ'}</button>
            <button class="btn btn-danger btn-icon btn-sm" data-del title="Xoá">${icon('trash')}</button></div></article>`).join('')}</div>`
        : `<div class="empty" style="box-shadow:none"><div class="ic tone-2">${icon('bulb')}</div><h3>Chưa có tip nào</h3><p>Viết tip đầu tiên, ví dụ “Cách né spam khi đăng nhiều hội nhóm”.</p></div>`}</div>`;
    $('#tipNew').onclick = () => editTip(null, data.platforms);
    body.onclick = async (e) => {
      const it = e.target.closest('[data-id]'); if (!it) return;
      const t = items.find((x) => x.id === +it.dataset.id);
      if (e.target.closest('[data-edit]')) return editTip(t, data.platforms);
      if (e.target.closest('[data-pub]')) {
        try { await ADM.call('/api/admin/tips/' + t.id, { method: 'PUT', body: { ...t, published: !t.published } }); toast(t.published ? 'Đã ẩn tip khỏi trang sale' : 'Đã chia sẻ tip cho sale', 'success'); ADM.views.content(); } catch (err) { toast(err.message, 'error'); }
      }
      if (e.target.closest('[data-del]')) {
        if (!(await ADM.confirmBox('Xoá tip?', `Tip “${t.title}” và ảnh minh hoạ của nó sẽ bị xoá.`, 'Xoá'))) return;
        try { await ADM.call('/api/admin/tips/' + t.id, { method: 'DELETE' }); toast('Đã xoá tip', 'success'); ADM.views.content(); } catch (err) { toast(err.message, 'error'); }
      }
    };
  }

  function editTip(t, platforms) {
    const st = { images: (t?.images || []).map((i) => ({ ...i })) };
    const m = ADM.modal(`<div class="mhead"><h3 style="margin:0">${t ? 'Sửa tip' : 'Thêm tip đăng bài'}</h3><button class="xbtn" data-close>×</button></div>
      <form id="tf" class="tip-form">
        <label class="field"><span>Tiêu đề *</span><input class="input" name="title" maxlength="150" required value="${esc(t?.title || '')}" placeholder="VD: Né spam khi đăng nhiều hội nhóm"></label>
        <div class="grid-2">
          <label class="field"><span>Nền tảng</span><input class="input" name="platform" list="tipPfs" maxlength="40" value="${esc(t?.platform || 'Facebook')}">
            <datalist id="tipPfs">${platforms.map((p) => `<option value="${esc(p)}">`).join('')}</datalist></label>
          <label class="field"><span>Thứ tự (số nhỏ hiện trước)</span><input class="input" name="sort" type="number" value="${t?.sort ?? 0}"></label>
        </div>
        <label class="field"><span>Nội dung – mỗi ý một dòng, bắt đầu bằng “- ” để thành gạch đầu dòng</span>
          <textarea class="input" name="content" rows="9" maxlength="8000" placeholder="- Bước 1: …&#10;- Bước 2: …">${esc(t?.content || '')}</textarea></label>
        <div class="field"><span>Ảnh minh hoạ / thực hiện mẫu (tối đa 12) – ảnh chụp màn hình từng bước, bài đăng mẫu đẹp…</span>
          <div class="tip-imgs-ed" id="tImgs"></div>
          <div style="margin-top:8px"><button type="button" class="btn btn-ghost btn-sm" id="tPick">${icon('upload')} Chọn ảnh</button><input type="file" id="tFile" accept="image/*" multiple hidden></div></div>
        <div style="display:flex;gap:18px;flex-wrap:wrap">
          <label class="mini"><input type="checkbox" name="pinned" ${t?.pinned ? 'checked' : ''} style="width:auto"> 📌 Quan trọng – hiện cạnh khung soạn bài</label>
          <label class="mini"><input type="checkbox" name="published" ${!t || t.published ? 'checked' : ''} style="width:auto"> Chia sẻ cho sale ngay</label></div>
        <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary" id="tSave">${icon('check')} Lưu tip</button></div>
      </form>`, 'wide');
    const draw = () => {
      $('#tImgs', m).innerHTML = st.images.map((im, i) => `<div class="ti" data-i="${i}">
          ${im.uploading ? `<div class="ph"><span class="spin"></span></div>` : `<img src="${esc(im.thumb)}" alt="">`}
          <input class="input" data-cap value="${esc(im.caption || '')}" maxlength="200" placeholder="Chú thích (VD: Bước 1 – bấm Tham gia nhóm)">
          <div class="ti-act"><button type="button" class="btn btn-ghost btn-icon btn-sm" data-left title="Lên trước">${icon('left')}</button>
            <button type="button" class="btn btn-danger btn-icon btn-sm" data-rm title="Bỏ ảnh">${icon('x')}</button></div></div>`).join('')
        || '<p class="muted" style="margin:4px 0">Chưa có ảnh.</p>';
    };
    $('#tImgs', m).oninput = (e) => { const c = e.target.closest('[data-cap]'); if (c) st.images[+c.closest('[data-i]').dataset.i].caption = c.value; };
    $('#tImgs', m).onclick = (e) => {
      const it = e.target.closest('[data-i]'); if (!it) return; const i = +it.dataset.i;
      if (e.target.closest('[data-rm]')) { st.images.splice(i, 1); draw(); }
      if (e.target.closest('[data-left]') && i > 0) { [st.images[i - 1], st.images[i]] = [st.images[i], st.images[i - 1]]; draw(); }
    };
    $('#tPick', m).onclick = () => $('#tFile', m).click();
    $('#tFile', m).onchange = async (e) => {
      const files = [...e.target.files].slice(0, 12 - st.images.length); e.target.value = '';
      if (!files.length) return toast('Tối đa 12 ảnh mỗi tip', 'error');
      for (const file of files) {
        const item = { uploading: true, caption: '' }; st.images.push(item); draw();
        try {
          const [data, thumb] = await Promise.all([ADM.compress(file, 1600, 0.85), ADM.compress(file, 560, 0.78)]);
          const r = await ADM.call('/api/admin/upload', { method: 'POST', body: { data, thumb } });
          Object.assign(item, { f: r.f, t: r.t, thumb: r.thumb, uploading: false });
        } catch (err) { st.images.splice(st.images.indexOf(item), 1); toast(`Không tải được “${file.name}”: ${err.message}`, 'error'); }
        draw();
      }
    };
    $('#tf', m).onsubmit = async (e) => {
      e.preventDefault();
      if (st.images.some((i) => i.uploading)) return toast('Đợi ảnh tải lên xong đã nhé', 'error');
      const fd = new FormData(e.target);
      const body = { title: fd.get('title'), platform: fd.get('platform'), sort: +fd.get('sort') || 0, content: fd.get('content'),
        pinned: !!fd.get('pinned'), published: !!fd.get('published'), images: st.images.map(({ f, t: th, caption }) => ({ f, t: th, caption })) };
      const btn = $('#tSave', m); btn.disabled = true;
      try {
        await ADM.call(t ? '/api/admin/tips/' + t.id : '/api/admin/tips', { method: t ? 'PUT' : 'POST', body });
        m.close(); toast(body.published ? 'Đã lưu – sale thấy tip ngay' : 'Đã lưu bản nháp', 'success'); ADM.views.content();
      } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
    };
    draw();
  }

  const PF = ['Facebook', 'Zalo', 'TikTok', 'Chợ Tốt', 'Khác'];
  function drawSamples(items, aiOn) {
    const body = $('#ctBody');
    body.innerHTML = `<div class="banner info"><p>${icon('sparkle')} <b>Dạy AI viết giống bài cho thuê “ăn khách”.</b> Copy những bài đăng nhiều tương tác trong các hội nhóm cho thuê
        (bài của công ty hoặc bài bạn thấy hay) rồi dán vào đây. Khi sale bấm <b>Viết bằng AI</b>, AI học <b>giọng văn, cách mở bài, nhịp câu</b> từ các bài này – không chép nguyên câu, không lấy thông tin phòng của bài mẫu.
        Nên có 5–20 bài mẫu đa dạng; xoá các bài mẫu ví dụ có sẵn khi đã có bài thật.
        ${aiOn ? '' : `<br><b style="color:var(--warn)">Chưa cài khoá AI</b> – vào ${D.URLS.admin ? `<a href="${D.URLS.admin}#/settings" target="_blank">Trang Admin → Cài đặt website → Trợ lý AI</a>` : '<b>Trang Admin → Cài đặt website → Trợ lý AI</b>'} (Admin cài). Khi chưa có AI, sale vẫn dùng được “Soạn nhanh theo mẫu”.`}</p></div>
      <div class="box"><h3>${icon('plus')} Thêm bài mẫu</h3>
        <form id="sf">
          <label class="field"><span>Dán nội dung bài đăng – nhiều bài thì ngăn cách bằng một dòng chỉ có <code>---</code></span>
            <textarea class="input" name="content" rows="8" required placeholder="🔥 PHÒNG ĐẸP VỪA TRỐNG …&#10;---&#10;📢 Cập nhật phòng trống …"></textarea></label>
          <div class="grid-2">
            <label class="field"><span>Nền tảng</span><select class="input" name="platform">${PF.map((p) => `<option>${p}</option>`).join('')}</select></label>
            <label class="field"><span>Nguồn (tên nhóm / link – để ghi nhớ)</span><input class="input" name="source" maxlength="200" placeholder="VD: Nhóm Phòng trọ Bình Thạnh – 120 bình luận"></label>
          </div>
          <div class="modal-actions" style="justify-content:flex-start"><button class="btn btn-primary">${icon('plus')} Thêm vào thư viện</button><span class="muted" id="sfN"></span></div>
        </form></div>
      <div class="box"><h3>${icon('book')} Thư viện bài mẫu (${items.length}) <span class="muted" style="font-weight:500">· AI dùng tối đa 8 bài đang bật, ưu tiên đúng nền tảng</span></h3>
        ${items.length ? `<div class="ct-samples">${items.map((x) => `<article class="ct-sample ${x.active ? '' : 'off'}" data-id="${x.id}">
            <div class="ct-meta"><span class="pill">${esc(x.platform)}</span>${x.active ? '<span class="pill ok">AI đang học</span>' : '<span class="pill hid">Tạm tắt</span>'}
              ${x.source ? `<span class="muted" title="${esc(x.source)}">${esc(x.source)}</span>` : ''}</div>
            <pre class="ct-pre">${esc(x.content)}</pre>
            <div class="ct-act"><button class="btn btn-ghost btn-sm" data-tog>${x.active ? 'Tắt' : 'Bật'}</button><button class="btn btn-soft btn-sm" data-edit>${icon('edit')} Sửa</button>
              <button class="btn btn-danger btn-icon btn-sm" data-del>${icon('trash')}</button></div></article>`).join('')}</div>`
          : '<p class="muted">Chưa có bài mẫu nào.</p>'}</div>`;
    const ta = $('#sf textarea');
    const split = () => ta.value.split(/^\s*-{3,}\s*$/m).map((x) => x.trim()).filter((x) => x.length);
    ta.oninput = () => { const n = split().length; $('#sfN').textContent = n > 1 ? `${n} bài sẽ được thêm` : ''; };
    $('#sf').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const list = split();
      if (list.some((x) => x.length < 30)) return toast('Có bài quá ngắn (dưới 30 ký tự) – kiểm tra lại dấu ---', 'error');
      try {
        const r = await ADM.call('/api/admin/post-samples', { method: 'POST', body: { platform: fd.get('platform'), source: fd.get('source'), items: list.map((content) => ({ content })) } });
        toast(`Đã thêm ${r.added} bài mẫu`, 'success'); ADM.views.content();
      } catch (err) { toast(err.message, 'error'); }
    };
    body.onclick = async (e) => {
      const it = e.target.closest('.ct-sample'); if (!it) return;
      const x = items.find((s) => s.id === +it.dataset.id);
      const put = async (patch, msg) => { try { await ADM.call('/api/admin/post-samples/' + x.id, { method: 'PUT', body: { ...x, ...patch } }); toast(msg, 'success'); ADM.views.content(); } catch (err) { toast(err.message, 'error'); } };
      if (e.target.closest('[data-tog]')) return put({ active: !x.active }, x.active ? 'Đã tắt bài mẫu' : 'Đã bật bài mẫu');
      if (e.target.closest('[data-del]')) {
        if (!(await ADM.confirmBox('Xoá bài mẫu?', 'AI sẽ không học từ bài này nữa.', 'Xoá'))) return;
        try { await ADM.call('/api/admin/post-samples/' + x.id, { method: 'DELETE' }); toast('Đã xoá', 'success'); ADM.views.content(); } catch (err) { toast(err.message, 'error'); }
      }
      if (e.target.closest('[data-edit]')) {
        const m = ADM.modal(`<h3>Sửa bài mẫu</h3><form id="ef"><label class="field"><span>Nội dung</span><textarea class="input" name="content" rows="12">${esc(x.content)}</textarea></label>
          <div class="grid-2"><label class="field"><span>Nền tảng</span><select class="input" name="platform">${PF.map((p) => `<option ${p === x.platform ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
          <label class="field"><span>Nguồn</span><input class="input" name="source" value="${esc(x.source)}" maxlength="200"></label></div>
          <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary">Lưu</button></div></form>`, 'wide');
        $('#ef', m).onsubmit = (ev) => { ev.preventDefault(); const fd = new FormData(ev.target); m.close(); put({ content: fd.get('content'), platform: fd.get('platform'), source: fd.get('source') }, 'Đã lưu bài mẫu'); };
      }
    };
  }
  void $$;
})();
