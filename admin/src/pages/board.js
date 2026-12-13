(function () {
  'use strict';
  const { icon, esc, toast, $, $$ } = D;
  const ADM = window.ADM = window.ADM || {};
  ADM.views = ADM.views || {};
  const MAX = 10;

  ADM.views.board = async function () {
    ADM.setTitle('Bảng tin trang chủ', 'Ảnh lớn ở đầu trang chủ web khách: ưu đãi, dự án mới, tin tuyển dụng… tự chuyển ảnh sau vài giây');
    const r = await ADM.call('/api/admin/hero-board');
    const st = { on: r.on, interval: r.interval, slides: r.slides.map((x) => ({ ...x })) };
    const view = $('#view');
    view.innerHTML = `
      <div class="box hb-head">
        <label class="switch"><input type="checkbox" id="hbOn" ${st.on ? 'checked' : ''}> Hiện bảng tin ảnh ở trang chủ</label>
        <label class="inline" style="gap:8px"><span class="muted">Tự chuyển ảnh sau</span>
          <select class="input" id="hbInt" style="width:auto">${[3, 4, 5, 6, 8, 10, 15].map((n) => `<option value="${n}" ${n === st.interval ? 'selected' : ''}>${n} giây</option>`).join('')}</select></label>
        <span style="flex:1"></span>
        <a class="btn btn-ghost btn-sm" href="${D.URLS.site}" target="_blank">${icon('external')} Xem trang chủ</a>
        <button class="btn btn-primary" id="hbSave">${icon('check')} Lưu bảng tin</button>
      </div>
      <p class="muted hb-note">${icon('info')} Ảnh nên chụp/thiết kế theo khổ <b>dọc gần vuông (4:5)</b>, tối thiểu 1000px. Tắt bảng tin hoặc chưa có ảnh thì trang chủ hiện ảnh phòng nổi bật như trước.</p>
      <div class="hb-list" id="hbList"></div>
      <label class="hb-add" id="hbAddWrap">${icon('plus')}<b>Thêm ảnh</b><small>Chọn 1 hoặc nhiều ảnh JPG / PNG / WEBP</small><input type="file" id="hbFile" accept="image/jpeg,image/png,image/webp" multiple hidden></label>`;

    const mark = () => { ADM.ST.dirty = true; $('#hbSave').classList.add('pulse'); };
    function draw() {
      $('#hbList').innerHTML = st.slides.map((x, i) => `
        <div class="hb-item" data-i="${i}">
          <div class="hb-img">${x.uploading ? `<div class="hb-up">${icon('upload')} Đang tải…</div>` : `<img src="${esc(x.thumb || x.url)}" alt="">`}
            <span class="hb-no">${String(i + 1).padStart(2, '0')}</span>
            <label class="btn btn-sm hb-swap">${icon('image')} Đổi ảnh<input type="file" accept="image/jpeg,image/png,image/webp" data-swap hidden></label></div>
          <div class="hb-fields">
            <div class="grid-2"><label class="field"><span>Tiêu đề</span><input class="input" data-k="title" maxlength="90" value="${esc(x.title || '')}" placeholder="VD: Ưu đãi tháng 12 – giảm 50% phí môi giới"></label>
              <label class="field"><span>Nhãn nhỏ (tuỳ chọn)</span><input class="input" data-k="tag" maxlength="30" value="${esc(x.tag || '')}" placeholder="VD: Ưu đãi · Dự án mới · Tuyển dụng"></label></div>
            <label class="field"><span>Mô tả ngắn</span><input class="input" data-k="text" maxlength="220" value="${esc(x.text || '')}" placeholder="VD: Áp dụng cho khách ký hợp đồng trước 31/12 tại Bình Thạnh, Gò Vấp"></label>
            <div class="grid-2"><label class="field"><span>Link khi bấm vào (tuỳ chọn)</span><input class="input" data-k="link" maxlength="300" value="${esc(x.link || '')}" placeholder="/tim-phong?district=Bình Thạnh hoặc https://…"></label>
              <label class="field"><span>Chữ trên nút</span><input class="input" data-k="btn" maxlength="30" value="${esc(x.btn || '')}" placeholder="Xem ngay"></label></div>
          </div>
          <div class="hb-tools">
            <button class="btn btn-ghost btn-icon btn-sm" data-mv="-1" title="Lên trước" ${i ? '' : 'disabled'}><span style="display:inline-flex;transform:rotate(180deg)">${icon('down')}</span></button>
            <button class="btn btn-ghost btn-icon btn-sm" data-mv="1" title="Xuống sau" ${i < st.slides.length - 1 ? '' : 'disabled'}>${icon('down')}</button>
            <button class="btn btn-ghost btn-icon btn-sm danger" data-del title="Bỏ ảnh này">${icon('trash')}</button>
          </div>
        </div>`).join('') || `<div class="empty" style="box-shadow:none;padding:30px"><div class="ic tone-1">${icon('image')}</div><h3>Chưa có ảnh nào</h3><p>Bấm “Thêm ảnh” bên dưới để tạo bảng tin cho trang chủ.</p></div>`;
      $('#hbAddWrap').style.display = st.slides.length >= MAX ? 'none' : '';
    }
    draw();

    async function upload(file) {
      const [data, thumb] = await Promise.all([ADM.compress(file, 1800, 0.86), ADM.compress(file, 520, 0.78)]);
      return ADM.call('/api/admin/upload', { method: 'POST', body: { data, thumb } });
    }
    $('#hbFile').onchange = async (e) => {
      const files = [...e.target.files].slice(0, MAX - st.slides.length); e.target.value = '';
      for (const file of files) {
        const item = { uploading: true, title: '', text: '', tag: '', link: '', btn: '' }; st.slides.push(item); draw(); mark();
        try { const u = await upload(file); Object.assign(item, { f: u.f, t: u.t, url: u.url, thumb: u.thumb, uploading: false }); }
        catch (err) { st.slides.splice(st.slides.indexOf(item), 1); toast(`Không tải được “${file.name}”: ${err.message}`, 'error'); }
        draw();
      }
    };
    $('#hbList').addEventListener('input', (e) => {
      const k = e.target.dataset.k, it = e.target.closest('.hb-item'); if (!k || !it) return;
      st.slides[+it.dataset.i][k] = e.target.value; mark();
    });
    $('#hbList').addEventListener('change', async (e) => {
      if (!e.target.matches('[data-swap]')) return;
      const file = e.target.files[0], it = st.slides[+e.target.closest('.hb-item').dataset.i]; if (!file) return;
      it.uploading = true; draw();
      try { const u = await upload(file); Object.assign(it, { f: u.f, t: u.t, url: u.url, thumb: u.thumb }); mark(); }
      catch (err) { toast(err.message, 'error'); }
      it.uploading = false; draw();
    });
    $('#hbList').addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const i = +b.closest('.hb-item').dataset.i;
      if (b.dataset.mv) { const j = i + +b.dataset.mv; [st.slides[i], st.slides[j]] = [st.slides[j], st.slides[i]]; draw(); mark(); }
      if (b.hasAttribute('data-del') && await ADM.confirmBox('Bỏ ảnh này khỏi bảng tin?', 'Ảnh sẽ bị xoá khi bạn bấm “Lưu bảng tin”.', 'Bỏ ảnh')) { st.slides.splice(i, 1); draw(); mark(); }
    });
    $('#hbOn').onchange = mark; $('#hbInt').onchange = mark;
    $('#hbSave').onclick = async () => {
      if (st.slides.some((x) => x.uploading)) return toast('Ảnh đang tải lên, vui lòng đợi', 'error');
      const btn = $('#hbSave'); btn.disabled = true;
      try {
        await ADM.call('/api/admin/hero-board', { method: 'PUT', body: { on: $('#hbOn').checked, interval: +$('#hbInt').value, slides: st.slides.map(({ f, t, title, text, tag, link, btn: b }) => ({ f, t, title, text, tag, link, btn: b })) } });
        ADM.ST.dirty = false; btn.classList.remove('pulse'); toast('Đã lưu bảng tin – trang chủ cập nhật sau tối đa 1 phút');
      } catch (err) { toast(err.message, 'error'); }
      btn.disabled = false;
    };
  };
})();
