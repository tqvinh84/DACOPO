(function () {
  'use strict';
  const { priceShort } = D;
  const MARKS = new RegExp('[' + String.fromCharCode(0x300) + '-' + String.fromCharCode(0x36f) + ']', 'g');
  const foldChar = (c) => c === 'đ' || c === 'Đ' ? 'd' : (c.normalize('NFD').replace(MARKS, '').charAt(0) || c).toLowerCase();
  const fold = (s) => { s = String(s ?? '').normalize('NFC'); let o = ''; for (const c of s) o += c.length === 1 ? foldChar(c) : ' '.repeat(c.length); return o; };
  const fz = (s) => fold(s).replace(/\s+/g, ' ').trim();
  const EMOJI = new RegExp('[\\p{Extended_Pictographic}' + String.fromCharCode(0xFE0F, 0x20E3, 0x200D) + ']', 'gu');

  const CAT_ALIAS = {
    'phong-tro': ['phong tro', 'nha tro', 'tro'],
    'can-ho-mini': ['can ho mini', 'chung cu mini', 'ccmn', 'studio', 'duplex', 'mini'],
    'can-ho-dich-vu': ['can ho dich vu', 'chdv', 'dich vu', 'serviced'],
    'can-ho-chung-cu': ['can ho chung cu', 'chung cu', 'can ho', 'apartment'],
    'nha-nguyen-can': ['nha nguyen can', 'nguyen can', 'nha rieng', 'nha pho'],
    'o-ghep': ['o ghep', 'sleepbox', 'sleep box', 'ktx', 'ky tuc xa', 'giuong tang', 'homestay'],
    'mat-bang': ['mat bang', 'van phong', 'kiot', 'kiosk', 'shophouse'],
  };
  const AMEN_ALIAS = {
    wifi: ['wifi', 'internet', 'wi-fi'], snow: ['may lanh', 'dieu hoa'], drop: ['nong lanh', 'may nuoc nong', 'binh nong lanh', 'nuoc nong'],
    fridge: ['tu lanh'], wash: ['may giat', 'giat say'], chef: ['ke bep', 'bep rieng', 'bep', 'nau an'], bath: ['wc rieng', 'toilet rieng', 've sinh rieng', 'wc khep kin', 'khep kin'],
    window: ['ban cong', 'cua so', 'view'], sofa: ['full noi that', 'noi that day du', 'day du noi that', 'noi that', 'full nt'], bike: ['cho de xe', 'de xe', 'giu xe', 'ham xe'],
    elevator: ['thang may'], shield: ['bao ve', 'camera', 'an ninh'], clock: ['gio giac tu do', 'gio tu do', 'tu do', 'khong chung gio'],
    key: ['khong chung chu', 'kcc', 'van tay', 'khoa van tay', 'rieng chu'], paw: ['thu cung', 'pet', 'nuoi meo', 'nuoi cho', 'meo', 'cho nuoi'], broom: ['don phong', 've sinh phong', 'don dep'],
  };
  const DISTRICT_NAMES = ['Bình Thạnh', 'Phú Nhuận', 'Gò Vấp', 'Tân Bình', 'Tân Phú', 'Bình Tân', 'Thủ Đức', 'Nhà Bè', 'Bình Chánh', 'Hóc Môn', 'Củ Chi'];
  const DISTRICT_ABBR = { 'binh thanh': 'bt', 'phu nhuan': 'pn', 'go vap': 'gv', 'tan binh': 'tb', 'tan phu': 'tp', 'binh tan': 'bta', 'thu duc': 'td', 'nha be': 'nb', 'binh chanh': 'bc', 'hoc mon': 'hm', 'cu chi': 'cc' };
  const STOP = new Set(('can tim cho khach muon thue o gan khu vuc quan phuong gia tam khoang co va hoac duoi tren tu den toi trieu tr nguoi la mot hai ba ' +
    'phong nha minh ban em anh chi a nhe nha voi thi duoc lam di ve sinh vien di lam cung loai kieu the nao bao nhieu thang k m2 met vuong rieng uu tien khong duoc nhung hay con trong nao').split(' '));

  function money(str, assumeMillion = true) {
    const s = fz(str).replace(/\s+/g, '');
    let m = s.match(/^(\d+)(?:tr|trieu|cu|m)(\d{1,3})$/);
    if (m) return Math.round((+m[1] + +('0.' + m[2])) * 1e6);
    m = s.match(/^(\d+(?:[.,]\d+)?)(tr|trieu|cu|m)?$/);
    if (m && (m[2] || assumeMillion)) { const n = parseFloat(m[1].replace(',', '.')); if (m[2] || n < 1000) return Math.round(n * 1e6); }
    m = s.match(/^(\d+(?:[.,]\d+)?)k$/); if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 1e3);
    const digits = s.replace(/[^\d]/g, '');
    if (digits && /^[\d.,]+(d|vnd|dong)?$/.test(s)) { const n = +digits; return n < 1000 && assumeMillion ? n * 1e6 : n; }
    return 0;
  }

  function create(ctx) {
  const cats = () => ctx.cats() || [], amens = () => ctx.amens() || [];
  const catBySlug = (slug) => cats().find((c) => c.slug === slug);
  const amenByIcon = (ic) => amens().filter((a) => a.icon === ic).map((a) => a.id);
  const amenName = (id) => amens().find((a) => a.id === id)?.name || '';
  const catName = (id) => cats().find((c) => c.id === id)?.name || '';
  const hay = (r) => r._hay || (r._hay = fz([r.code, r.title, r.address, r.ward, r.district, r.project, r.highlights, r.category, r.description, r.note, r.owner_name, r.parking_fee].join(' ')));
  const freePark = (r) => /mien phi|free|khong mat/.test(fz(r.parking_fee)) || fz(r.parking_fee) === '0';
  const NUM = '(\\d+(?:[.,]\\d+)?)';
  const UNIT = '\\s*(tr\\d{0,3}|trieu|cu|k)?';
  function parseQuery(text, rooms) {
    let t = ' ' + fz(text) + ' ';
    const out = { districts: [], projects: [], cats: [], amen: [], keywords: [], codes: [], pmin: 0, pmax: 0, people: 0, area: 0, bedrooms: 0, freePark: false };
    const take = (re, fn) => { t = t.replace(re, (...m) => (fn(m) === false ? m[0] : ' ')); };
    const toM = (n, u) => { const v = parseFloat(String(n).replace(',', '.')); if (u === 'k') return v * 1e3; if (u && /^tr\d+$/.test(u)) return money(n + u); return v < 1000 ? v * 1e6 : v; };
    const codeSet = new Map(rooms.map((r) => [fz(r.code), r.code]));
    take(/\b([a-z]{1,4}\d{0,2}-?\d{2,4})\b/g, (m) => { if (!codeSet.has(m[1])) return false; out.codes.push(codeSet.get(m[1])); });
    take(/(\d+)\s*(nguoi|ng)\b/g, (m) => { out.people = +m[1]; });
    take(/\b(cap doi|vo chong)\b/g, () => { out.people = Math.max(out.people, 2); });
    take(/(?:(\d+(?:[.,]\d+)?)\s*-\s*)?(\d+(?:[.,]\d+)?)\s*(m2|m²|met vuong|met)\b/g, (m) => { out.area = parseFloat((m[1] || m[2]).replace(',', '.')); });
    take(/\b(\d)\s*(pn|phong ngu)\b/g, (m) => { out.bedrooms = +m[1]; });
    take(/\b(free xe|xe free|gui xe mien phi|mien phi gui xe|free gui xe|xe mien phi)\b/g, () => { out.freePark = true; });
    take(new RegExp(NUM + UNIT + '\\s*tro (xuong|len)', 'g'), (m) => { const v = toM(m[1], m[2]); if (m[3] === 'xuong') out.pmax = v; else out.pmin = v; });
    take(new RegExp('(?:tu\\s*)?' + NUM + UNIT + '\\s*(?:-|den|toi|~|->)\\s*' + NUM + UNIT + '(?=\\s)', 'g'), (m) => {
      const u = m[4] || (m[2] && m[2].startsWith('tr') ? 'tr' : m[2]); const a = toM(m[1], m[2] || u), b = toM(m[3], u);
      if (b < 3e5) return false; out.pmin = a; out.pmax = b;
    });
    take(new RegExp('(duoi|<=|<|toi da|max|khong qua|tam|khoang|tren|>=|>|hon|it nhat|min|tu)\\s*' + NUM + UNIT + '(?=\\s)', 'g'), (m) => {
      const v = toM(m[2], m[3]); if (v < 3e5) return false;
      if (/duoi|<|toi da|max|khong qua/.test(m[1])) out.pmax = v;
      else if (/tam|khoang/.test(m[1])) { out.pmin = Math.round(v * 0.85); out.pmax = Math.round(v * 1.15); } else out.pmin = v;
    });
    take(new RegExp(NUM + '\\s*(tr\\d{0,3}|trieu|cu)(?=\\s)', 'g'), (m) => { out.pmax = toM(m[1], m[2]); });
    const projects = [...new Set(rooms.map((r) => r.project).filter(Boolean))].sort((a, b) => b.length - a.length);
    for (const p of projects) { const k = fz(p); if (k.length > 2 && t.includes(' ' + k + ' ')) { out.projects.push(p); t = t.replace(k, ' '); } }
    const ds = [...new Set(rooms.map((r) => r.district).filter(Boolean))];
    const dAlias = [];
    for (const d of ds) {
      const k = fz(d); dAlias.push([k, d]);
      const n = k.match(/^(?:quan|q\.?)\s*(\d+)$/); if (n) { dAlias.push(['q' + n[1], d], ['q.' + n[1], d], ['q ' + n[1], d], ['quan ' + n[1], d]); }
      if (DISTRICT_ABBR[k]) dAlias.push([DISTRICT_ABBR[k], d]);
      if (k === 'thu duc') dAlias.push(['tp thu duc', d]);
    }
    dAlias.sort((a, b) => b[0].length - a[0].length);
    for (const [k, d] of dAlias) {
      const re = new RegExp('(^|\\s)' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=\\s)', 'g');
      if (re.test(t)) { if (!out.districts.includes(d)) out.districts.push(d); t = t.replace(re, ' '); }
    }
    const catList = Object.entries(CAT_ALIAS).flatMap(([slug, al]) => al.map((a) => [a, slug])).sort((a, b) => b[0].length - a[0].length);
    for (const [a, slug] of catList) { if (t.includes(' ' + a + ' ')) { const c = catBySlug(slug); if (c && !out.cats.includes(c.id)) out.cats.push(c.id); t = t.replace(' ' + a + ' ', ' '); } }
    const amList = [...Object.entries(AMEN_ALIAS).flatMap(([ic, al]) => al.map((a) => [a, amenByIcon(ic)])), ...amens().map((a) => [fz(a.name), [a.id]])].sort((a, b) => b[0].length - a[0].length);
    for (const [a, ids] of amList) { if (ids.length && t.includes(' ' + a + ' ')) { ids.forEach((id) => { if (!out.amen.includes(id)) out.amen.push(id); }); t = t.split(' ' + a + ' ').join(' '); } }
    out.keywords = [...new Set(t.split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w)))];
    if (out.pmin && out.pmax && out.pmin > out.pmax) [out.pmin, out.pmax] = [out.pmax, out.pmin];
    return out;
  }

  function misses(r, F) {
    if (F.codes.length && !F.codes.includes(r.code)) return null;
    if (F.districts.length && !F.districts.includes(r.district)) return null;
    if (F.projects.length && !F.projects.includes(r.project)) return null;
    if (F.cats.length && !F.cats.includes(r.category_id)) return null;
    const m = [];
    if (F.pmin && r.price < F.pmin) { if (r.price < F.pmin * 0.8) return null; m.push('giá ' + priceShort(r.price)); }
    if (F.pmax !== Infinity && r.price > F.pmax) { if (r.price > F.pmax * 1.2) return null; m.push('giá ' + priceShort(r.price)); }
    if (F.area && r.area < F.area) { if (r.area < F.area * 0.8) return null; m.push(r.area + 'm²'); }
    if (F.people && r.max_people && r.max_people < F.people) m.push('tối đa ' + r.max_people + ' người');
    if (F.bedrooms && r.bedrooms < F.bedrooms) m.push(r.bedrooms + ' PN');
    const lack = F.amen.filter((a) => !r.amenities.includes(a));
    if (lack.length > 1) return null;
    lack.forEach((a) => m.push('thiếu ' + amenName(a).toLowerCase()));
    if (F.freePark && !freePark(r)) m.push('xe ' + (r.parking_fee || 'chưa rõ'));
    const h = hay(r); const kwMiss = F.keywords.filter((k) => !h.includes(k));
    if (kwMiss.length) { if (kwMiss.length === F.keywords.length) return null; m.push('không có “' + kwMiss.join(', ') + '”'); }
    return m;
  }

  return { parseQuery, misses, amenName, catName, hay, freePark };
  }
  const TIER_META = {
    exclusive: { rank: 1, icon: 'crown', label: 'Độc quyền', short: 'Độc quyền' },
    commission: { rank: 2, icon: 'money', label: 'Hoa hồng cao', short: 'HH cao' },
    featured: { rank: 3, icon: 'star', label: 'Nổi bật', short: 'Nổi bật' },
    maintain: { rank: 4, icon: 'layers', label: 'Duy trì', short: 'Duy trì' },
  };
  const { icon, esc } = D;
  const tierBadge = (tier, { showAll = false, short = false } = {}) => {
    const m = TIER_META[tier]; if (!m || (tier === 'maintain' && !showAll)) return '';
    return `<span class="tier-badge t-${tier}" title="Dự án ${esc(m.label.toLowerCase())}">${icon(m.icon)}${esc(short ? m.short : m.label)}</span>`;
  };
  const daysText = (d) => (d == null ? 'Chưa đặt hạn' : d <= 0 ? 'Hôm nay là ngày cuối' : `Còn ${d} ngày`);
  const fmtDate = (s) => (s ? s.split('-').reverse().join('/') : '');
  window.Finder = { TIER_META, tierBadge, daysText, fmtDate, create, fold, fz, money, CAT_ALIAS, AMEN_ALIAS, DISTRICT_NAMES, DISTRICT_ABBR, EMOJI };
})();
