'use strict';
const { int, str } = require('../utils/text');
const { HttpError } = require('../utils/http');

const FB_GROUP_RE = /^https:\/\/((www|m|web|mbasic)\.)?(facebook\.com|fb\.com)\/groups\/[^\s]+$/i;
function groupInput(b) {
  const name = str(b.name, 150), url = str(b.url, 300).replace(/^http:\/\//i, 'https://');
  if (!name) throw new HttpError(400, 'Vui lòng nhập tên hội nhóm');
  if (!FB_GROUP_RE.test(url)) throw new HttpError(400, 'Link hội nhóm phải có dạng https://www.facebook.com/groups/…');
  return { name, url, area: str(b.area, 120), members: str(b.members, 30), note: str(b.note, 500), active: b.active === false || b.active === 0 ? 0 : 1, sort: int(b.sort, 0) };
}

module.exports = { groupInput };
