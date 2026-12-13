(function () {
  const { icon, esc, $, $$, toast, priceShort } = window.D;
  const ADM = window.ADM;
  const ST = () => ADM.ST;
  const PARK = ['Miễn phí', '100.000đ/xe', '150.000đ/xe', '200.000đ/xe'];
  const STATUS_OPT = [['available', 'Còn trống'], ['soon', 'Sắp trống'], ['rented', 'Đã thuê'], ['hidden', 'Ẩn']];
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

  function parsePrice(v) {
    let t = fold(String(v || '')).toLowerCase().replace(/\s+/g, '').replace(/(vnd|d|dong)$/, '');
    if (!t) return 0;
    let m = /^(\d+)(?:tr|trieu|m)(\d{1,3})?$/.exec(t);
    if (m) return +m[1] * 1e6 + (m[2] ? +m[2].padEnd(3, '0') * 1e3 : 0);
    m = /^(\d+(?:[.,]\d+)?)(tr|trieu|m)$/.exec(t);
    if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 1e6);
    m = /^(\d+(?:[.,]\d+)?)k$/.exec(t);
    if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 1e3);
    if (/^\d{1,3}([.,]\d{3})+$/.test(t)) return +t.replace(/[.,]/g, '');
    const n = parseFloat(t.replace(',', '.'));
    if (!isFinite(n) || n <= 0) return 0;
    return n < 1000 ? Math.round(n * 1e6) : Math.round(n);
  }
  const parseArea = (v) => { const n = parseFloat(String(v || '').replace(',', '.')); return isFinite(n) && n > 0 ? n : 0; };
  function initials(name) {
    const w = fold(name).toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/)
      .filter((x) => x && !['TOA', 'NHA', 'DU', 'AN', 'CHUNG', 'CU', 'CHDV', 'CAN', 'HO'].includes(x));
    return (w.length === 1 ? w[0].slice(0, 3) : w.map((x) => x[0]).join('').slice(0, 3)) || 'P';
  }
  const nextCode = (c) => { const m = /^(.*?)(\d+)$/.exec(c || ''); return m ? m[1] + String(+m[2] + 1).padStart(m[2].length, '0') : ''; };

  const projectOf = (name) => (ST().projects || []).find((p) => p.name === name);
  const roomsOf = (name) => (ST().rooms || []).filter((r) => r.project === name);
  function sharedOf(name) {
    const info = { ...(projectOf(name)?.info || {}) };
    const f = roomsOf(name)[0];
    if (f) for (const k of ['address', 'ward', 'district', 'city', 'category_id', 'owner_name', 'owner_phone', 'commission', 'contact_name', 'contact_phone', 'electricity_price', 'water_price', 'internet_fee', 'service_fee', 'parking_fee']) if (!info[k] && f[k]) info[k] = f[k];
    return info;
  }

  async function projectModal(name = '', opts = {}) {
    await ADM.loadRooms().catch(() => []);
    const site = ST().site;
    const editing = !!name;
    const info = editing ? sharedOf(name) : { city: site.settings.default_city, ...(opts.preset || {}) };
    const nRooms = editing ? roomsOf(name).length : 0;
    let images = (info.images || []).map((i) => ({ ...i }));
    const v = (k) => esc(info[k] ?? '');
    const inp = (k, label, ph = '', attrs = '') => `<label class="field"><span>${label}</span><input class="input" name="${k}" value="${v(k)}" placeholder="${esc(ph)}" ${attrs}></label>`;
    const districts = [...new Set([...site.districts.map((d) => d.name), ...(ST().rooms || []).map((r) => r.district)].filter(Boolean))];
    const m = ADM.modal(`<div class="mhead"><h2>${icon('building')} ${editing ? 'Sửa dự án / toà nhà' : 'Thêm dự án / toà nhà'}</h2><button class="xbtn" data-close aria-label="Đóng">×</button></div>
      <form id="pjF" class="mbody pj-form" novalidate>
        <p class="hint2" style="margin-top:0">Nhập thông tin <b>chung của cả toà nhà một lần</b>. Mỗi phòng thêm vào dự án sẽ tự kế thừa – bạn chỉ cần gõ mã phòng, tầng, giá, diện tích.</p>
        <div class="pj-sec"><h4>${icon('building')} Dự án</h4>
          <div class="grid-2"><label class="field"><span>Tên dự án / toà nhà *</span><input class="input" name="name" value="${esc(name)}" placeholder="VD: DACOPO Văn Lang" required maxlength="120"></label>
            <label class="field"><span>Loại phòng mặc định</span><select class="input" name="category_id"><option value="">— Chọn —</option>${site.categories.map((c) => `<option value="${c.id}" ${c.id === info.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label></div></div>
        <div class="pj-sec"><h4>${icon('pin')} Địa chỉ</h4>
          ${inp('address', 'Số nhà, tên đường *', 'VD: 45 Nguyễn Gia Trí')}
          <div class="grid-3">${inp('ward', 'Phường / Xã', 'VD: Phường 25')}${inp('district', 'Quận / Huyện *', 'VD: Bình Thạnh', 'list="pjDist"')}${inp('city', 'Tỉnh / Thành phố')}</div>
          <datalist id="pjDist">${districts.map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
          <label class="field"><span>Vị trí trên bản đồ <small class="muted">(dán link Google Maps hoặc toạ độ – không bắt buộc)</small></span>
            <input class="input" name="geo" value="${info.lat != null ? esc(info.lat + ', ' + info.lng) : ''}" placeholder="https://maps.app.goo.gl/… hoặc 10.8045, 106.7148"><small class="muted" id="pjGeo"></small></label></div>
        <div class="pj-sec"><h4>${icon('user')} Chủ nhà & hoa hồng <small class="muted">(chỉ admin & sale thấy)</small></h4>
          <div class="grid-3">${inp('owner_name', 'Tên chủ nhà', 'VD: Cô Lan')}${inp('owner_phone', 'SĐT chủ nhà', '0909…', 'inputmode="tel"')}${inp('commission', 'Hoa hồng', 'VD: 50% tháng đầu')}</div></div>
        <div class="pj-sec"><h4>${icon('money')} Chi phí chung</h4>
          <div class="grid-3">${inp('electricity_price', 'Tiền điện', '3.800đ/kWh')}${inp('water_price', 'Tiền nước', '100.000đ/người')}${inp('internet_fee', 'Internet / Wifi', 'Miễn phí')}
            ${inp('service_fee', 'Phí dịch vụ / quản lý', '150.000đ/phòng')}</div>
          <label class="field"><span>Gửi xe</span><input class="input" name="parking_fee" value="${v('parking_fee')}" placeholder="VD: Miễn phí 1 xe">
            <span class="ph-chips" style="margin-top:6px">${PARK.map((p) => `<button type="button" data-park="${esc(p)}">${esc(p)}</button>`).join('')}</span></label></div>
        <div class="pj-sec"><h4>${icon('area')} Mặc định cho phòng mới <small class="muted">(mỗi phòng sửa lại được)</small></h4>
          <div class="grid-3">${inp('price', 'Giá thuê', 'VD: 3tr5', 'inputmode="decimal"')}${inp('deposit', 'Tiền cọc', 'Trống = bằng giá thuê', 'inputmode="decimal"')}${inp('area', 'Diện tích (m²)', 'VD: 25', 'inputmode="decimal"')}
            ${inp('max_people', 'Số người tối đa', '2', 'inputmode="numeric"')}${inp('bedrooms', 'Phòng ngủ', '1', 'inputmode="numeric"')}${inp('bathrooms', 'WC', '1', 'inputmode="numeric"')}</div></div>
        <div class="pj-sec"><h4>${icon('sparkle')} Tiện ích chung</h4>
          <div class="amen-pick">${site.amenities.map((a) => `<label><input type="checkbox" name="amenities" value="${a.id}" ${(info.amenities || []).includes(a.id) ? 'checked' : ''}>${icon(a.icon)} ${esc(a.name)}</label>`).join('')}</div></div>
        <div class="pj-sec"><h4>${icon('image')} Ảnh chung toà nhà <small class="muted">(mặt tiền, hành lang, thang máy… – tự gắn vào mỗi phòng mới, tối đa 12)</small></h4>
          <div class="pj-imgs" id="pjImgs"></div><input type="file" id="pjFile" accept="image/*" multiple hidden></div>
        <div class="pj-sec"><h4>${icon('edit')} Mô tả & ghi chú</h4>
          ${inp('highlights', 'Điểm nổi bật', 'VD: Mới xây · Thang máy · 5 phút tới ĐH Văn Lang', 'maxlength="300"')}
          <label class="field"><span>Mô tả chung (hiện trên trang phòng)</span><textarea class="input" name="description" rows="3" maxlength="10000" placeholder="Giờ giấc tự do, khoá vân tay, bảo vệ 24/7…">${v('description')}</textarea></label>
          <div class="grid-2">${inp('album_url', 'Link album ảnh (Drive, Zalo…)', 'https://…')}
            <label class="field"><span>Video toà nhà <small class="muted">(mỗi dòng 1 link)</small></span><textarea class="input" name="video_url" rows="1" placeholder="https://www.tiktok.com/…">${v('video_url')}</textarea></label></div>
          <div class="grid-2">${inp('contact_name', 'Người liên hệ cho khách', 'Trống = dùng thông tin chung')}${inp('contact_phone', 'SĐT liên hệ cho khách', '', 'inputmode="tel"')}</div>
          <label class="field"><span>Ghi chú nội bộ</span><textarea class="input" name="note" rows="2" maxlength="2000" placeholder="VD: Chìa khoá gửi bảo vệ · dẫn khách báo trước 30 phút">${v('note')}</textarea></label></div>
        ${editing && nRooms ? `<label class="pj-apply"><input type="checkbox" name="apply"> <span>Cập nhật địa chỉ, chủ nhà, chi phí, hoa hồng cho <b>${nRooms} phòng hiện có</b> của dự án <small class="muted">(giá, diện tích, ảnh, tiện ích từng phòng giữ nguyên)</small></span></label>` : ''}
      </form>
      <div class="mfoot">${editing ? `<button type="button" class="btn btn-ghost" id="pjDel" style="color:var(--bad)">${icon('trash')} Xoá dự án</button>` : ''}<span class="spacer"></span>
        <button type="button" class="btn btn-ghost" data-close>Huỷ</button>
        <button type="button" class="btn btn-soft" id="pjSave">${icon('check')} Lưu</button>
        <button type="button" class="btn btn-primary" id="pjSaveAdd">${icon('plus')} Lưu & thêm phòng</button></div>`, 'wide');
    const f = $('#pjF', m);
    const drawImgs = () => {
      $('#pjImgs', m).innerHTML = images.map((im, i) => `<div class="pj-img">${im.uploading ? '<span class="spin"></span>' : `<img src="${esc(im.thumb)}" alt="">`}
        ${im.uploading ? '' : `<button type="button" data-rmimg="${i}" title="Bỏ ảnh">${icon('x')}</button>`}</div>`).join('')
        + (images.length < 12 ? `<button type="button" class="pj-add-img" id="pjPick">${icon('upload')}<span>Thêm ảnh</span></button>` : '');
    };
    drawImgs();
    const geoInfo = () => { const g = ADM.parseGeo(f.geo.value); $('#pjGeo', m).textContent = f.geo.value.trim() ? (g ? `✓ ${g.lat.toFixed(5)}, ${g.lng.toFixed(5)}` : 'Chưa đọc được toạ độ – thử dán link đầy đủ hoặc “10.80, 106.71”') : ''; return g; };
    f.geo.oninput = geoInfo; geoInfo();
    m.addEventListener('click', async (e) => {
      const pk = e.target.closest('[data-park]'); if (pk) { f.parking_fee.value = pk.dataset.park; return; }
      if (e.target.closest('#pjPick')) return $('#pjFile', m).click();
      const rm = e.target.closest('[data-rmimg]'); if (rm) { images.splice(+rm.dataset.rmimg, 1); return drawImgs(); }
    });
    $('#pjFile', m).onchange = async (e) => {
      const files = [...e.target.files].filter((x) => x.type.startsWith('image/')).slice(0, 12 - images.length); e.target.value = '';
      for (const file of files) {
        const item = { uploading: true }; images.push(item); drawImgs();
        try {
          const [data, thumb] = await Promise.all([ADM.compress(file, 1600, 0.82), ADM.compress(file, 560, 0.75)]);
          const r = await ADM.call('/api/admin/upload', { method: 'POST', body: { data, thumb } });
          Object.assign(item, { f: r.f, t: r.t, thumb: r.thumb, uploading: false });
        } catch (err) { images.splice(images.indexOf(item), 1); toast(`Không tải được “${file.name}”: ${err.message}`, 'error'); }
        drawImgs();
      }
    };
    const collect = () => {
      const o = {};
      for (const k of ['address', 'ward', 'district', 'city', 'owner_name', 'owner_phone', 'commission', 'electricity_price', 'water_price', 'internet_fee', 'service_fee', 'parking_fee',
        'highlights', 'description', 'album_url', 'video_url', 'contact_name', 'contact_phone', 'note', 'max_people', 'bedrooms', 'bathrooms', 'category_id']) o[k] = f[k].value.trim();
      o.price = parsePrice(f.price.value); o.deposit = parsePrice(f.deposit.value); o.area = parseArea(f.area.value);
      o.amenities = $$('input[name=amenities]:checked', f).map((c) => +c.value);
      o.images = images.filter((i) => !i.uploading).map(({ f: ff, t }) => ({ f: ff, t }));
      const g = geoInfo(); if (g) Object.assign(o, g);
      return o;
    };
    const save = async (thenAdd, btn) => {
      const nm = f.name.value.trim();
      if (nm.length < 2) { f.name.focus(); return toast('Nhập tên dự án / toà nhà', 'error'); }
      if (images.some((i) => i.uploading)) return toast('Vui lòng chờ ảnh tải lên xong', 'error');
      const info2 = collect();
      if (!info2.district) { f.district.focus(); return toast('Nhập Quận / Huyện để phòng trong dự án có mã & bộ lọc đúng', 'error'); }
      btn.disabled = true;
      try {
        const r = await ADM.call('/api/admin/projects/save', { method: 'POST', body: { name: nm, original: editing ? name : '', info: info2, apply: !!f.apply?.checked } });
        m.close(); ADM.invalidate();
        toast(`Đã lưu dự án “${r.name}”${r.applied ? ` · cập nhật ${r.applied} phòng` : ''}`, 'success');
        await ADM.loadRooms(true).catch(() => []);
        if (thenAdd) return addRoomsModal(r.name, opts);
        opts.onDone?.(r.name);
      } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
    };
    $('#pjSave', m).onclick = (e) => save(false, e.currentTarget);
    $('#pjSaveAdd', m).onclick = (e) => save(true, e.currentTarget);
    $('#pjDel', m)?.addEventListener('click', async () => {
      const ok = await ADM.confirmBox('Xoá dự án?', nRooms ? `${nRooms} phòng của “${name}” được GIỮ LẠI và chuyển về “Chưa gán dự án”. Chỉ thông tin chung, ảnh chung và phân cấp của dự án bị xoá.` : `Xoá dự án “${name}” cùng thông tin chung và ảnh chung.`, 'Xoá dự án');
      if (!ok) return;
      try { await ADM.call('/api/admin/projects/delete', { method: 'POST', body: { name, rooms: 'detach' } }); m.close(); ADM.invalidate(); toast('Đã xoá dự án', 'success'); opts.onDone?.(''); } catch (err) { toast(err.message, 'error'); }
    });
    setTimeout(() => (editing ? f.address : f.name).focus(), 30);
  }

  async function addRoomsModal(name, opts = {}) {
    await ADM.loadRooms().catch(() => []);
    const info = sharedOf(name);
    const pre = initials(name) + '-';
    const existing = new Set((ST().rooms || []).map((r) => r.code));
    const lastCode = roomsOf(name).map((r) => r.code).filter((c) => c.startsWith(pre)).sort().pop();
    const fmtTr = (n) => (n % 1e5 ? String(n) : Math.floor(n / 1e6) + 'tr' + (n % 1e6 ? (n % 1e6) / 1e5 : ''));
    const blank = (from) => ({ code: '', floor: '', price: from?.price || (info.price ? fmtTr(info.price) : ''), area: from?.area || (info.area ? String(info.area) : ''), max_people: from?.max_people || '', status: 'available', title: '' });
    let rows = [{ ...blank(), code: lastCode ? nextCode(lastCode) : pre + '101', floor: lastCode ? '' : '1' }];
    const imgN = (info.images || []).length;
    const chips = [info.address && [info.address, info.ward, info.district].filter(Boolean).join(', '), info.owner_name || info.owner_phone ? 'Chủ: ' + [info.owner_name, info.owner_phone].filter(Boolean).join(' ') : '',
      info.commission && 'HH ' + info.commission, info.electricity_price && 'Điện ' + info.electricity_price, info.water_price && 'Nước ' + info.water_price, info.parking_fee && 'Xe ' + info.parking_fee,
      info.amenities?.length && info.amenities.length + ' tiện ích', imgN && imgN + ' ảnh chung'].filter(Boolean);
    const m = ADM.modal(`<div class="mhead"><h2>${icon('plus')} Thêm phòng vào “${esc(name)}”</h2><button class="xbtn" data-close aria-label="Đóng">×</button></div>
      <div class="mbody ar-body">
        <div class="ar-inherit"><span class="muted">Mỗi phòng tự có:</span> ${chips.length ? chips.map((c) => `<span class="chip">${esc(c)}</span>`).join('') : '<span class="muted">chưa có thông tin chung</span>'}
          <button type="button" class="btn btn-ghost btn-sm" id="arEditP">${icon('edit')} Sửa thông tin chung</button></div>
        ${info.district ? '' : `<div class="banner bad"><p>${icon('alert')} Dự án chưa có Quận / Huyện. Bấm <b>Sửa thông tin chung</b> để nhập địa chỉ trước khi tạo phòng.</p></div>`}
        <details class="ar-gen" ${roomsOf(name).length ? '' : 'open'}><summary>${icon('zap')} Tạo nhanh dãy phòng theo tầng</summary>
          <div class="ar-gen-grid">
            <label class="field"><span>Từ tầng</span><input class="input" id="gFrom" type="number" min="0" value="1"></label>
            <label class="field"><span>Đến tầng</span><input class="input" id="gTo" type="number" min="0" value="3"></label>
            <label class="field"><span>Phòng / tầng</span><input class="input" id="gPer" type="number" min="1" max="40" value="4"></label>
            <label class="field"><span>Tiền tố mã</span><input class="input" id="gPre" value="${esc(pre)}" maxlength="10" style="text-transform:uppercase"></label>
            <label class="field"><span>Giá mỗi phòng</span><input class="input" id="gPrice" value="${esc(blank().price)}" placeholder="VD: 3tr5"></label>
            <label class="field"><span>Diện tích</span><input class="input" id="gArea" value="${esc(blank().area)}" placeholder="VD: 25"></label>
          </div>
          <div class="ar-gen-foot"><span class="muted" id="gPrev"></span><span class="spacer"></span><button type="button" class="btn btn-soft btn-sm" id="gGo">${icon('zap')} Điền vào bảng</button></div></details>
        <div class="ar-tip muted">${icon('info')}<span>Giá gõ tắt được: <b>3tr5</b>, <b>3.5tr</b>, <b>3500k</b>. Có sẵn bảng Excel? Copy các cột <b>Mã · Tầng · Giá · Diện tích · Số người</b> rồi dán vào ô mã đầu tiên. <b>Enter</b> ở dòng cuối để thêm dòng.</span></div>
        <div class="ar-table-wrap"><table class="ar-table"><thead><tr><th>#</th><th>Mã phòng</th><th>Tầng</th><th>Giá thuê *</th><th>DT m² *</th><th>Người</th><th>Tình trạng</th><th class="ar-wide">Đặc điểm <small>(trống = tự đặt)</small></th><th></th></tr></thead><tbody id="arRows"></tbody></table></div>
        <div class="ar-more"><button type="button" class="btn btn-ghost btn-sm" id="arAdd">${icon('plus')} Thêm dòng</button><button type="button" class="btn btn-ghost btn-sm" id="arAdd5">${icon('plus')} Thêm 5 dòng</button>
          <span class="spacer"></span>${imgN ? `<label class="mini"><input type="checkbox" id="arImgs" checked> Gắn ${imgN} ảnh chung vào mỗi phòng</label>` : ''}</div>
      </div>
      <div class="mfoot"><a class="btn btn-ghost btn-sm" id="arOne" href="#/listings/new" data-close>${icon('edit')} Thêm 1 phòng đầy đủ (ảnh riêng, mô tả…)</a><span class="spacer"></span>
        <button type="button" class="btn btn-ghost" data-close>Huỷ</button><button type="button" class="btn btn-primary" id="arGo">${icon('check')} Tạo phòng</button></div>`, 'wide ar-modal');
    const COLS = ['code', 'floor', 'price', 'area', 'max_people', 'status', 'title'];
    const tbody = $('#arRows', m);
    const draw = (focus) => {
      tbody.innerHTML = rows.map((r, i) => {
        const p = parsePrice(r.price), dup = r.code && (existing.has(r.code.toUpperCase()) || rows.findIndex((x) => x.code.toUpperCase() === r.code.toUpperCase()) !== i);
        return `<tr data-i="${i}"><td class="ar-n"><span>${i + 1}</span></td>
          <td data-l="Mã phòng"><input class="input ${dup ? 'bad' : ''}" data-k="code" value="${esc(r.code)}" placeholder="Tự tạo" maxlength="20" title="${dup ? 'Mã bị trùng' : ''}" aria-label="Mã phòng dòng ${i + 1}"></td>
          <td data-l="Tầng"><input class="input" data-k="floor" value="${esc(r.floor)}" placeholder="1" aria-label="Tầng"></td>
          <td data-l="Giá thuê *"><input class="input" data-k="price" value="${esc(r.price)}" placeholder="3tr5" inputmode="decimal" aria-label="Giá"><small class="ar-hint">${p ? priceShort(p) : ''}</small></td>
          <td data-l="DT m² *"><input class="input" data-k="area" value="${esc(r.area)}" placeholder="25" inputmode="decimal" aria-label="Diện tích"></td>
          <td data-l="Số người"><input class="input" data-k="max_people" value="${esc(r.max_people)}" placeholder="${info.max_people || 2}" inputmode="numeric" aria-label="Số người"></td>
          <td data-l="Tình trạng"><select class="input" data-k="status" aria-label="Tình trạng">${STATUS_OPT.map(([k, l]) => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
          <td class="ar-wide" data-l="Đặc điểm (trống = tự đặt)"><input class="input" data-k="title" value="${esc(r.title)}" placeholder="VD: Có ban công, cửa sổ lớn" maxlength="200" aria-label="Đặc điểm"></td>
          <td class="ar-act"><button type="button" class="btn btn-ghost btn-icon" data-dup title="Nhân bản dòng">${icon('copy')}</button><button type="button" class="btn btn-ghost btn-icon" data-del title="Xoá dòng">${icon('x')}</button></td></tr>`;
      }).join('');
      const ok = rows.filter(filled).length;
      $('#arGo', m).innerHTML = `${icon('check')} Tạo ${ok || ''} phòng`;
      $('#arGo', m).disabled = !ok;
      if (focus) { const el = $(`tr[data-i="${focus[0]}"] [data-k="${focus[1]}"]`, tbody); if (el) { el.focus(); el.select?.(); } }
    };
    const filled = (r) => r.code || r.price || r.area || r.floor || r.title;
    const addRow = (n = 1) => {
      for (let k = 0; k < n; k++) { const last = rows[rows.length - 1]; rows.push({ ...blank(last), code: nextCode(last?.code), floor: last?.floor || '', max_people: last?.max_people || '', status: last?.status || 'available' }); }
      draw([rows.length - n, 'code']);
    };
    tbody.addEventListener('input', (e) => {
      const el = e.target.closest('[data-k]'); if (!el) return;
      const i = +el.closest('tr').dataset.i; rows[i][el.dataset.k] = el.value; rows[i]._t = 1;
      if (el.dataset.k === 'price') el.nextElementSibling.textContent = parsePrice(el.value) ? priceShort(parsePrice(el.value)) : '';
      if (el.dataset.k === 'code') { const c = el.value.toUpperCase(); const dup = c && (existing.has(c) || rows.some((x, j) => j !== i && x.code.toUpperCase() === c)); el.classList.toggle('bad', !!dup); el.title = dup ? 'Mã bị trùng' : ''; }
      const ok = rows.filter(filled).length; $('#arGo', m).innerHTML = `${icon('check')} Tạo ${ok || ''} phòng`; $('#arGo', m).disabled = !ok;
    });
    tbody.addEventListener('change', (e) => { const el = e.target.closest('select[data-k]'); if (el) rows[+el.closest('tr').dataset.i][el.dataset.k] = el.value; });
    tbody.addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-i]'); if (!tr) return; const i = +tr.dataset.i;
      if (e.target.closest('[data-del]')) { rows.splice(i, 1); if (!rows.length) rows.push(blank()); draw(); }
      if (e.target.closest('[data-dup]')) { rows.splice(i + 1, 0, { ...rows[i], code: nextCode(rows[i].code) }); draw([i + 1, 'code']); }
    });
    tbody.addEventListener('keydown', (e) => {
      const el = e.target.closest('[data-k]'); if (!el || e.key !== 'Enter') return;
      e.preventDefault();
      const i = +el.closest('tr').dataset.i;
      if (i === rows.length - 1) addRow(); else $(`tr[data-i="${i + 1}"] [data-k="${el.dataset.k}"]`, tbody)?.focus();
    });
    tbody.addEventListener('paste', (e) => {
      const el = e.target.closest('[data-k]'); if (!el) return;
      const text = e.clipboardData?.getData('text') || '';
      if (!/[\t\n]/.test(text.trim())) return;
      e.preventDefault();
      const grid = text.replace(/\r/g, '').split('\n').filter((l) => l.trim()).map((l) => l.split('\t'));
      const i0 = +el.closest('tr').dataset.i, c0 = COLS.indexOf(el.dataset.k);
      grid.forEach((cells, di) => {
        if (!rows[i0 + di]) rows.push(blank());
        cells.forEach((val, dc) => {
          const k = COLS[c0 + dc]; if (!k) return;
          let v = val.trim();
          if (k === 'status') v = /sắp|sap|soon/i.test(v) ? 'soon' : /đã|da thue|rented|thuê rồi/i.test(v) ? 'rented' : /ẩn|an|hidden/i.test(v) && v.length < 6 ? 'hidden' : 'available';
          if (k === 'area' || k === 'max_people') v = (v.match(/\d+(?:[.,]\d+)?/) || [''])[0];
          rows[i0 + di][k] = v; rows[i0 + di]._t = 1;
        });
      });
      draw([i0 + grid.length - 1, el.dataset.k]);
      toast(`Đã dán ${grid.length} dòng`, 'success');
    });
    const genList = () => {
      const a = Math.max(0, +$('#gFrom', m).value || 0), b = Math.max(a, +$('#gTo', m).value || a), per = Math.min(40, Math.max(1, +$('#gPer', m).value || 1));
      const px = $('#gPre', m).value.trim().toUpperCase().replace(/\s+/g, '');
      const out = [];
      for (let fl = a; fl <= b && out.length < 300; fl++) for (let k = 1; k <= per && out.length < 300; k++) out.push({ ...blank(), code: px + fl + String(k).padStart(2, '0'), floor: String(fl), price: $('#gPrice', m).value.trim(), area: $('#gArea', m).value.trim() });
      return out;
    };
    const prev = () => { const g = genList(); $('#gPrev', m).textContent = g.length ? `${g.length} phòng: ${g[0].code}${g.length > 1 ? ' … ' + g[g.length - 1].code : ''}` : ''; };
    $$('.ar-gen input', m).forEach((x) => { x.oninput = prev; }); prev();
    $('#gGo', m).onclick = () => { const g = genList(); const codes = new Set(g.map((x) => x.code)); rows = [...rows.filter((r) => r._t && filled(r) && !codes.has(r.code.toUpperCase())), ...g]; draw(); toast(`Đã điền ${g.length} phòng – kiểm tra rồi bấm Tạo phòng`, 'success'); };
    $('#arAdd', m).onclick = () => addRow();
    $('#arAdd5', m).onclick = () => addRow(5);
    $('#arEditP', m).onclick = () => { m.close(); projectModal(name, { onDone: () => addRoomsModal(name, opts) }); };
    $('#arOne', m).onclick = async (e) => {
      e.preventDefault(); m.close();
      await prefillOne(name);
      location.hash = '#/listings/new';
    };
    $('#arGo', m).onclick = async (e) => {
      const list = rows.filter(filled).map((r) => ({ ...r, price: parsePrice(r.price), area: parseArea(r.area), max_people: +r.max_people || 0 }));
      const bad = list.findIndex((r) => !r.price || !r.area);
      if (bad >= 0) { const i = rows.indexOf(rows.filter(filled)[bad]); draw([i, list[bad].price ? 'area' : 'price']); return toast(`Dòng ${i + 1}: cần giá thuê và diện tích`, 'error'); }
      const btn = e.currentTarget; btn.disabled = true;
      try {
        const r = await ADM.call('/api/admin/projects/rooms', { method: 'POST', body: { project: name, rooms: list, images: $('#arImgs', m) ? $('#arImgs', m).checked : false } });
        ADM.invalidate(); await ADM.loadRooms(true).catch(() => []);
        $('.mbody', m).innerHTML = `<div class="ar-done"><div class="ic tone-2">${icon('check')}</div><h3>Đã tạo ${r.created} phòng trong “${esc(name)}”</h3>
          <p class="muted">Phòng đã hiện trong giỏ hàng${list.some((x) => x.status === 'hidden') ? ' (trừ phòng để Ẩn)' : ''}. Bấm vào mã để thêm ảnh riêng / chỉnh chi tiết.</p>
          <div class="ar-codes">${r.rooms.map((x) => `<a class="code" href="#/listings/${x.id}" data-close>${esc(x.code)}</a>`).join('')}</div></div>`;
        $('.mfoot', m).innerHTML = `<button type="button" class="btn btn-ghost" id="arAgain">${icon('plus')} Thêm tiếp</button><span class="spacer"></span><button type="button" class="btn btn-primary" id="arSee">${icon('grid')} Xem phòng của dự án</button>`;
        $('#arAgain', m).onclick = () => { m.close(); addRoomsModal(name, opts); };
        $('#arSee', m).onclick = () => { m.close(); ADM.openProject(name); };
        opts.onDone?.();
      } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
    };
    draw([0, 'code']);
  }

  async function prefillOne(name) {
    const info = sharedOf(name);
    const pre = { project: name };
    for (const k of ['address', 'ward', 'district', 'city', 'category_id', 'owner_name', 'owner_phone', 'commission', 'contact_name', 'contact_phone', 'electricity_price', 'water_price',
      'internet_fee', 'service_fee', 'parking_fee', 'album_url', 'highlights', 'description', 'note', 'video_url', 'price', 'deposit', 'area', 'max_people', 'bedrooms', 'bathrooms', 'amenities', 'lat', 'lng']) if (info[k] != null && info[k] !== '') pre[k] = info[k];
    if (info.lat != null) Object.assign(pre, { lat_raw: info.lat, lng_raw: info.lng });
    if ((info.images || []).length) {
      try { pre.images = (await ADM.call('/api/admin/projects/copy-images', { method: 'POST', body: { name } })).images; } catch {}
    }
    ST().prefill = pre;
  }

  Object.assign(ADM, { projectModal, addRoomsModal, prefillProject: prefillOne, parsePrice, sharedOf });
})();
