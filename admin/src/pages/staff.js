(function () {
  'use strict';
  const { icon, esc, timeAgo, dateTime, toast, $ } = D;
  const ADM = window.ADM = window.ADM || {};
  ADM.views = ADM.views || {};

  ADM.views.groups = async function () {
    ADM.setTitle('Nhóm Facebook & nhật ký đăng bài', 'Danh sách hội nhóm cho sale đăng bài và lịch sử đăng của từng nhân viên');
    const [groups, logs] = await Promise.all([ADM.call('/api/admin/groups'), ADM.call('/api/admin/sale-activity')]);
    const saleUrl = D.URLS.sale;
    const view = $('#view');
    const people = [...new Set(logs.map((l) => l.display_name || l.username || '(đã xoá)'))];
    view.innerHTML = `
      <div class="banner info"><p>${icon('info')} Nhân viên sale đăng nhập tại <b><a href="${esc(saleUrl)}" target="_blank" style="color:var(--primary)">${esc(saleUrl)}</a></b> và chỉ đăng vào các nhóm <b>đang dùng</b> dưới đây. Tài khoản sale do <b>Admin</b> tạo ở trang quản trị chung (mục Tài khoản).</p>
        <button class="btn btn-sm btn-soft" id="copySale">${icon('copy')} Sao chép link</button></div>

      <div class="box"><div class="box-head"><h3>${icon('share')} Hội nhóm Facebook cho thuê <span class="muted" style="font-weight:500">(${groups.length})</span></h3>
        <button class="btn btn-primary btn-sm" id="addGroup">${icon('plus')} Thêm hội nhóm</button></div>
        <p class="hint2" style="margin-top:-6px">Mở hội nhóm trên Facebook → sao chép đường link trên thanh địa chỉ (dạng <code>https://www.facebook.com/groups/…</code>) → dán vào đây. Sale chỉ đăng vào các nhóm trong danh sách này.</p>
        ${groups.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Hội nhóm</th><th>Khu vực</th><th class="hide-md">Thành viên</th><th>Lượt đăng</th><th class="hide-md">Gần nhất</th><th></th></tr></thead><tbody>
          ${groups.map((g) => `<tr data-g="${g.id}" style="${g.active ? '' : 'opacity:.55'}"><td><a href="${esc(g.url)}" target="_blank" rel="noopener" style="font-weight:600;color:var(--primary)">${esc(g.name)} ${icon('external')}</a>${g.note ? `<div class="sub">${esc(g.note)}</div>` : ''}${g.active ? '' : ' <span class="pill hid">Đã tắt</span>'}</td>
            <td>${esc(g.area || '—')}</td><td class="hide-md">${esc(g.members || '—')}</td><td>${g.shares}</td><td class="hide-md">${g.last_share ? timeAgo(g.last_share) : '—'}</td>
            <td><div class="actions"><button class="btn btn-ghost btn-icon" data-gedit title="Sửa">${icon('edit')}</button><button class="btn btn-danger btn-icon" data-gdel title="Xoá">${icon('trash')}</button></div></td></tr>`).join('')}
        </tbody></table></div>` : `<div class="empty" style="box-shadow:none;padding:30px"><div class="ic tone-1">${icon('share')}</div><h3>Chưa có hội nhóm</h3><p>VD: “Phòng trọ Bình Thạnh – Phú Nhuận giá rẻ”, “Cho thuê căn hộ mini Quận 7”…</p></div>`}
      </div>

      <div class="box"><div class="box-head"><h3>${icon('clock')} Nhật ký đăng bài gần đây</h3>
        ${people.length > 1 ? `<select class="input" id="logWho" style="max-width:220px"><option value="">Tất cả nhân viên</option>${people.map((p) => `<option>${esc(p)}</option>`).join('')}</select>` : ''}</div>
        ${logs.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Thời gian</th><th>Nhân viên</th><th>Hội nhóm</th><th>Phòng</th><th>Bài đăng</th></tr></thead><tbody id="logBody">
          ${logs.map((l) => `<tr data-who="${esc(l.display_name || l.username || '(đã xoá)')}"><td>${dateTime(l.created_at)}</td><td>${esc(l.display_name || l.username || '(đã xoá)')}</td><td>${esc(l.group_name)}</td><td><span class="code">${esc(l.listing_codes)}</span></td>
            <td>${l.post_url ? `<a href="${esc(l.post_url)}" target="_blank" rel="noopener" style="color:var(--primary)">Xem bài ${icon('external')}</a>` : '<span class="muted">Chưa gửi link</span>'}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="muted">Chưa có bài đăng nào.</p>'}
      </div>`;

    $('#copySale').onclick = () => navigator.clipboard?.writeText(saleUrl).then(() => toast('Đã sao chép link trang sale', 'success'), () => toast(saleUrl));
    $('#addGroup').onclick = () => groupForm();
    $('#logWho')?.addEventListener('change', (e) => { for (const tr of view.querySelectorAll('#logBody tr')) tr.hidden = !!e.target.value && tr.dataset.who !== e.target.value; });
    view.onclick = async (e) => {
      const gr = e.target.closest('tr[data-g]');
      if (gr) {
        const g = groups.find((x) => x.id === +gr.dataset.g);
        if (e.target.closest('[data-gedit]')) return groupForm(g);
        if (e.target.closest('[data-gdel]')) {
          if (!(await ADM.confirmBox(`Xoá hội nhóm “${g.name}”?`, 'Sale sẽ không thấy nhóm này nữa. Nếu chỉ muốn tạm ngưng, hãy bấm Sửa và tắt “Đang dùng”.', 'Xoá'))) return;
          try { await ADM.call('/api/admin/groups/' + g.id, { method: 'DELETE' }); toast('Đã xoá', 'success'); ADM.views.groups(); } catch (err) { toast(err.message, 'error'); }
        }
      }
    };
  };

  function groupForm(g) {
    const m = ADM.modal(`<h3>${g ? 'Sửa hội nhóm' : 'Thêm hội nhóm Facebook'}</h3><form id="gf">
      <label class="field"><span>Tên hội nhóm *</span><input class="input" name="name" required maxlength="150" value="${esc(g?.name || '')}" placeholder="VD: Phòng trọ Bình Thạnh giá rẻ"></label>
      <label class="field"><span>Link hội nhóm *</span><input class="input" name="url" required value="${esc(g?.url || '')}" placeholder="https://www.facebook.com/groups/…"></label>
      <div class="grid-2"><label class="field"><span>Khu vực</span><input class="input" name="area" maxlength="120" value="${esc(g?.area || '')}" placeholder="VD: Bình Thạnh, Phú Nhuận"></label>
        <label class="field"><span>Số thành viên</span><input class="input" name="members" maxlength="30" value="${esc(g?.members || '')}" placeholder="VD: 120k"></label></div>
      <label class="field"><span>Lưu ý cho sale (luật nhóm…)</span><input class="input" name="note" maxlength="500" value="${esc(g?.note || '')}" placeholder="VD: Chỉ đăng 1 bài/ngày, cấm đăng link"></label>
      <label class="switch" style="margin-bottom:12px"><input type="checkbox" name="active" ${!g || g.active ? 'checked' : ''}> Đang dùng (sale nhìn thấy)</label>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary">${icon('check')} Lưu</button></div></form>`);
    $('input', m).focus();
    $('#gf', m).onsubmit = async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target)); body.active = e.target.active.checked;
      try { await ADM.call('/api/admin/groups' + (g ? '/' + g.id : ''), { method: g ? 'PUT' : 'POST', body }); m.close(); toast('Đã lưu hội nhóm', 'success'); ADM.views.groups(); } catch (err) { toast(err.message, 'error'); }
    };
  }
})();
