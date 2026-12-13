# BÁO CÁO KIỂM THỬ DACOPO

Ngày kiểm thử: 09/12/2026 · Phiên bản: tách trang Admin chung / Quản lý dự án / Sale, thêm Nhân sự, Khiếu nại, Quản lý các trang.

## 1. Tóm tắt

| Bộ kiểm thử | Cách chạy | Kết quả |
|---|---|---|
| Kiểm thử API tự động | `npm test` | **31/31 nhóm đạt** |
| Thao tác thật trên trình duyệt, toàn bộ tính năng (khách · quản lý dự án · sale · admin) | Playwright, 57 bước | **57/57 đạt**, 0 lỗi JavaScript |
| Đăng nhập, tạo & quản lý tài khoản, tách phiên theo trang, khiếu nại, nhân sự, quản lý các trang | Playwright, 64 bước | **64/64 đạt**, 0 lỗi JavaScript |
| Giao diện điện thoại 360px (khách, quản lý dự án, admin, sale) | 48 màn hình | 0 trang tràn ngang, 0 ô nhập làm iPhone tự phóng to |
| Chịu tải 50 sale + 100 khách cùng lúc | `npm run loadtest` | **Đạt**: 0 lỗi, 95% yêu cầu < 30 ms |

Mỗi bước được kiểm cả **kết quả thật trong dữ liệu**, không chỉ thông báo trên màn hình. Ví dụ: khách tra cứu khiếu nại phải thấy đúng phản hồi admin vừa ghi; tài khoản sale bị khoá phải nhận lỗi 401 ngay.

## 2. Lỗi tài khoản bạn gặp: tạo tài khoản sale nhưng trang admin "nhận" và không cho đăng nhập

**Nguyên nhân:** trước đây mọi trang dùng chung một cookie đăng nhập. Đăng nhập sale ở cùng trình duyệt sẽ ghi đè phiên admin, rồi trang admin thấy người dùng là sale và đẩy ra ngoài.

**Đã sửa:**
- Mỗi trang có **phiên riêng**: Admin, Quản lý dự án và Sale dùng 3 cookie khác nhau. Mở cả 3 trang trên một máy không ảnh hưởng nhau.
- Máy chủ chỉ nhận vai trò được phép cho từng trang. Nhập tài khoản sale vào `/admin` sẽ hiện *"Tài khoản này là Sale – hãy đăng nhập ở trang Sale"* kèm nút chuyển trang. Không có phiên nào được tạo, nên không phá phiên đang có.
- Đổi vai trò, khoá tài khoản hoặc đặt lại mật khẩu thì người đó bị đăng xuất ngay trên mọi máy.

**Đã kiểm:**
1. Tạo sale → sale đăng nhập cùng trình duyệt → admin vẫn giữ phiên.
2. Sale nhập nhầm ở `/admin` → hiện thông báo đúng.
3. Tài khoản Quản lý dự án vào `/quan-ly` được, gọi API khách liên hệ bị chặn 403.
4. Bắt đổi mật khẩu ở lần đăng nhập đầu.
5. Khoá tài khoản → sale bị đăng xuất.

## 3. Kết quả chi tiết (57 bước thao tác thật)

### Web khách (13/13)
- Trang chủ hiển thị phòng; tìm không dấu ("binh thanh").
- Lọc danh mục + sắp xếp giá.
- Lưu yêu thích; so sánh 2 phòng; bản đồ.
- Chi tiết phòng có nút gọi/Zalo.
- Đặt lịch xem phòng; gửi đánh giá (chờ duyệt).
- **Liên hệ chung** (đã sửa lỗi, xem mục 4).
- Gửi khiếu nại nhận mã KN-XXXXXX + tra cứu.
- Trang hướng dẫn; trang 404.

### Quản lý dự án `/quan-ly` (17/17)
- Giỏ hàng phòng; tìm bằng câu tự nhiên ("binh thanh duoi 5tr").
- Đổi tình trạng ngay trên thẻ; chọn "Sắp trống" thì hỏi ngày trống.
- Chọn 2 phòng → tạo bài đăng nhóm.
- Thêm phòng mới → sửa giá → nhân bản → xoá bản sao.
- Tạo dự án/toà nhà + thêm nhanh 3 phòng theo dãy.
- Xếp hạng dự án Độc quyền (+30 ngày).
- Nhắc hỏi chủ nhà; nhập Excel bằng cách dán bảng (2 phòng).
- Trợ lý AI; tạo tip cho sale; thêm nhóm Facebook; lưu mẫu bài đăng.
- Tài khoản Quản lý dự án bị chặn xem khách liên hệ (403).

### Trang sale `/sale` (10/10)
- Đăng nhập; tìm phòng; chọn 2 phòng → soạn bài (khung thông số khoá, không sửa được).
- Chặn ghi giá vào mở bài.
- Lưu bài → đăng vào nhóm → ghi link bài.
- Bài của tôi; thấy tip mới ở mục Tips.
- **Thời gian dùng web được ghi nhận** (hiện ở Nhân sự).
- Đổi mật khẩu; mở `/admin` bị từ chối.

### Trang Admin `/admin` (17/17)
- Tổng quan; khách liên hệ (đổi trạng thái + ghi chú); xuất CSV.
- Duyệt đánh giá → hiện trên web khách.
- Xử lý khiếu nại + phản hồi → khách tra cứu thấy phản hồi.
- Danh mục: thêm/sửa/xoá. Tiện ích: thêm.
- Cài đặt website → web khách cập nhật.
- Tài khoản:
  - khoá sale → sale bị đăng xuất;
  - đặt lại mật khẩu → hiện thẻ thông tin đăng nhập;
  - xem lịch sử đăng nhập.
- Nhân sự: xem chi tiết + xuất bảng chấm công.
- Quản lý các trang: bật bảo trì → khách thấy trang bảo trì (503) → tắt.
- Bảo mật; sao lưu .json; chế độ tối; đăng xuất.

## 4. Lỗi phát hiện khi kiểm thử và đã sửa

| # | Lỗi | Ảnh hưởng | Cách sửa |
|---|---|---|---|
| 1 | **Form "Gửi lời nhắn" ở trang Liên hệ không gửi được.** Nút thiếu `type="submit"` nên mã JS báo lỗi. | Khách bấm gửi nhưng không có gì xảy ra, **mất khách liên hệ** | Thêm `type="submit"`; hàm gửi form tự tìm nút gửi nên không còn lỗi nếu thiếu |
| 2 | Lưu (hoặc chuyển trang) khi mạng chậm: trang cũ tải xong sau và **đè lên trang mới** (VD: menu chọn "Nhóm Facebook" nhưng màn hình vẫn là "Tips") | Người dùng tưởng bấm nhầm; có thể sửa nhầm dữ liệu trên trang cũ | Dữ liệu tải về cho trang cũ bị bỏ qua; một trang chỉ được vẽ lại khi người dùng còn ở trang đó |
| 3 | Hộp thoại (VD "Đã tạo 3 phòng") **vẫn mở khi chuyển trang** bằng nút Back của trình duyệt | Hộp thoại che trang mới, phải tải lại | Chuyển trang thì tự đóng mọi hộp thoại |
| 4 | Lỗi JS ở trang Khiếu nại khi rời trang lúc đang tải | Lỗi ngầm trong bảng điều khiển | Kiểm tra trang còn hiển thị trước khi vẽ |
| 5 | Lưu phòng chưa có ảnh dùng hộp `confirm()` của trình duyệt | Lạc giao diện, trên điện thoại dễ bấm nhầm | Đổi sang hộp xác nhận của web (*"Phòng chưa có hình ảnh – Vẫn lưu"*); nút "Chèn mẫu mô tả" cũng vậy |
| 6 | Trên điện thoại: link địa chỉ trang (Tài khoản, Quản lý các trang) cao 20px; nút bìa/xoá ảnh 28px | Khó bấm bằng ngón tay | Tăng vùng bấm lên ≥ 32–36px |

Sau khi sửa: 57/57, 64/64, 31/31, 0 lỗi JavaScript.

## 5. Điểm cần lưu ý & hướng giải quyết

| # | Vấn đề | Mức độ | Hướng giải quyết |
|---|---|---|---|
| 1 | **Facebook không cho phần mềm tự đăng vào hội nhóm.** Facebook đã khoá API này từ 2024. | Giới hạn bên ngoài | Giữ quy trình hiện tại: sao chép bài + tải ảnh + mở nhóm → sale dán & đăng → dán link bài để ghi nhận. Không nên dùng công cụ tự đăng lậu vì dễ bị khoá tài khoản. |
| 2 | Đổi thông tin công ty: khách **đang mở web** thấy thay đổi sau tối đa 1 phút. Khách mới vào thấy ngay. | Nhỏ, cố ý (giảm tải máy chủ) | Giữ nguyên. Nếu cần nhanh hơn, có thể giảm thời gian lưu tạm xuống 15 giây. |
| 3 | **Thời gian dùng web** chỉ tính khi tab đang mở và có thao tác trong 3 phút. Thời gian sale ở tab Facebook không được tính. | Thiết kế | Đánh giá sale bằng **số bài đăng + link bài** (đã có trong Nhân sự) cùng với số phút. Có thể đặt chỉ tiêu bài/ngày trong hồ sơ nhân sự. |
| 4 | Tính năng AI (soạn bài, trợ lý nhập phòng) mới được kiểm bằng máy chủ AI giả lập | Cần kiểm lại khi có khoá | Nhập khoá API ở *Admin → Cài đặt website*, thử 1–2 bài để xác nhận. |
| 5 | Mật khẩu mặc định `admin123` | **Cao nếu chưa đổi** | Đổi ngay sau khi cài; bật **xác thực 2 lớp** cho Admin và Quản lý dự án (trang Tài khoản đếm số người chưa bật). |
| 6 | Khi đưa web ra Internet | Cao | Chạy sau HTTPS (Cloudflare Tunnel / Nginx). Phần mềm đã hỗ trợ cookie Secure và IP thật sau proxy. Bật danh sách IP được vào Admin trong *Bảo mật & tường lửa*. |
| 7 | Sao lưu | Trung bình | Đã có sao lưu tự động. Nên chép thư mục `data/` ra ổ ngoài hoặc Google Drive mỗi tuần. |
| 8 | Bản đồ và ảnh bản đồ cần Internet | Nhỏ | Không có mạng thì danh sách phòng vẫn hoạt động, chỉ không hiện nền bản đồ. |
| 9 | Hộp hỏi "Bạn có thay đổi chưa lưu" khi đóng tab vẫn là hộp của trình duyệt | Nhỏ | Trình duyệt bắt buộc dùng hộp này khi đóng tab, không đổi được. |

## 6. Cách tự kiểm tra lại

```bash
npm test
```

```bash
npm run loadtest
```

Kiểm tra bằng tay sau khi cập nhật:
1. Đăng nhập `/admin` bằng admin.
2. Tạo 1 tài khoản Sale (giữ ô bắt đổi mật khẩu).
3. Mở `/sale` **cùng trình duyệt** → đăng nhập sale → đổi mật khẩu.
4. Quay lại tab `/admin`: vẫn đăng nhập bình thường. Mục Nhân sự hiện số phút của sale.
5. Nhập tài khoản sale vào `/admin` → thấy thông báo "đăng nhập ở trang Sale".
6. Vào `/khieu-nai` gửi thử → mục Khiếu nại ở Admin có số đếm mới → trả lời → tra cứu lại bằng mã + SĐT.

---

## Bổ sung (09/12/2026): thanh menu web khách · Web Quản lý dự án tách riêng

### Thay đổi
| Yêu cầu | Đã làm |
|---|---|
| Bỏ nút “Phòng trọ”, “Căn hộ mini” trên thanh menu | Thanh menu còn: **Trang chủ · Tìm phòng · Bản đồ · Liên hệ · Góp ý** (cả máy tính và điện thoại). |
| Bỏ các mục nhỏ ở chân trang (Góp ý & khiếu nại…) | Chân trang chỉ còn dòng ©; không còn link nội bộ. |
| Nút “Góp ý” lên thanh menu, không dùng chữ “khiếu nại” | Trang mới `/gop-y` (địa chỉ cũ `/khieu-nai` tự chuyển sang), mã tra cứu **GY-XXXXXX** (mã KN- cũ vẫn tra được). Phía Admin đổi tên mục thành **Góp ý khách hàng**. |
| Tách Quản lý dự án ra web riêng | Web Quản lý dự án chạy ở **cổng riêng 3001** (`http://localhost:3001`; trên VPS: `https://duan.<tên miền>`). Web này **không có** trang Admin / Sale / web khách và **không có API Admin** (trả 404 kể cả với tài khoản admin). Tài khoản Quản lý dự án nhập ở `/admin` bị từ chối kèm địa chỉ web riêng; web chính không nhận phiên quản lý dự án. |
| Admin không phải đăng nhập lại | Bấm **Dự án** → máy chủ cấp mã chuyển dùng 1 lần (60 giây, nằm sau dấu `#` nên không vào nhật ký) → vào thẳng web dự án, kể cả khi 2 web khác tên miền. |

### Kết quả kiểm thử
| Bộ kiểm thử | Kết quả |
|---|---|
| API (`npm test`) | **32/32 nhóm đạt**: thêm nhóm “Web Quản lý dự án chạy riêng” (404 trang/API admin trên web riêng, wrong_app, cookie không dùng chéo, mã chuyển dùng 1 lần, mã giả bị từ chối, quản lý dự án không xin được mã). |
| Trình duyệt – toàn bộ tính năng | **58/58 bước đạt**, 0 lỗi JS. |
| Trình duyệt – trang Admin mới, tài khoản, góp ý, nhân sự | **66/66 bước đạt**, 0 lỗi JS. |
| Chuyển Admin → Dự án qua 2 tên miền khác nhau (127.0.0.1 ↔ localhost) | Đạt: vào thẳng, giữ đúng trang con (`#/projects`); mã giả → hiện form đăng nhập. |
| Điện thoại (iPhone 13): 48 màn hình | Không tràn ngang, không lỗi JS. |

### Lưu ý khi đưa lên Internet
- Cần thêm **1 bản ghi A** `duan` (tên miền phụ, miễn phí) trỏ về VPS. Script `deploy/cai-dat-vps.sh` tự cấu hình HTTPS cho `duan.<tên miền>` (đổi tên bằng `PM_DOMAIN=...`).
- Dùng Cloudflare Tunnel / máy chủ khác: tạo thêm một địa chỉ trỏ vào cổng 3001 và đặt biến `PM_URL=https://...` (và `SITE_URL=https://...` cho web chính).
- Muốn quay về kiểu cũ (`/quan-ly` chung web chính): đặt `PM_PORT=0`.
- Trong mạng nội bộ: mở `http://<IP máy chạy>:3001`; Windows có thể hỏi cho phép mạng lần đầu – chọn **Allow**.

### Cập nhật: web Quản lý dự án dùng cookie riêng hoàn toàn
- Trước: web dự án đọc cookie trang Admin (`dacopo_sid`) để Admin vào thẳng. **Nay đã bỏ**: web dự án chỉ đọc cookie của chính nó (`dacopo_pm`).
- Đăng nhập web dự án: dùng tài khoản do Admin tạo ở mục **Tài khoản** (quyền *Quản lý dự án*; Admin cũng đăng nhập được bằng tài khoản của mình). Tài khoản Sale bị từ chối.
- Admin bấm nút **Dự án** trong trang Admin vẫn vào thẳng nhờ mã chuyển dùng 1 lần. Link cũ `/admin#/projects`… cũng dùng mã này.
- Đăng xuất web dự án không đăng xuất trang Admin và ngược lại.
- Kết quả: API **32/32**, trình duyệt **58/58** và **67/67** bước đạt, 0 lỗi JS. Chạy thử bằng giao diện: Admin tạo tài khoản → thẻ đăng nhập ghi địa chỉ web dự án → nhân viên nhập ở `/admin` bị từ chối kèm địa chỉ đúng → đăng nhập web dự án thành công, chỉ có cookie `dacopo_pm` (HttpOnly); `/admin`, `/sale`, API admin trên web dự án đều trả 404.

### Cập nhật: web Quản lý dự án tách hẳn (bỏ nút chuyển Admin | Dự án)
- Web Quản lý dự án **không còn nút chuyển "Admin | Dự án"**, không còn mục "Trang Admin" trong menu "Đi tới", và máy chủ **không gửi địa chỉ trang Admin** cho web này (kể cả khi đăng nhập bằng tài khoản Admin).
- Đã sửa thêm 1 lỗi phát hiện khi kiểm thử: giao diện tự điền sẵn địa chỉ `/admin` mặc định nên link "Trang Admin" vẫn hiện – nay web dự án không có địa chỉ này.
- Trang Admin vẫn giữ nút **Dự án** để Admin mở web dự án (chiều một chiều, không có đường quay ngược).
- Kết quả: API **32/32**, trình duyệt **58/58** và **67/67** bước đạt, 0 lỗi JS.

### Cập nhật: bộ lọc tô đậm khi chọn · bảng tin ảnh trang chủ
- **Bộ lọc**: khu vực (Bình Thạnh, Gò Vấp…), cấp dự án, loại hình, tiện ích, mức giá đã chọn được tô nền đậm + viền + dấu ✓; tên nhóm lọc có chấm cam. Ô chọn (select) đã có giá trị có viền đậm. Áp dụng: giỏ hàng Quản lý dự án, trang Sale, Tìm phòng, Bản đồ. Đã sửa lỗi chế độ tối làm ô đã chọn trông như chưa chọn.
- **Bảng tin ảnh trang chủ** (Admin → *Bảng tin trang chủ*): tối đa 10 ảnh, tiêu đề/mô tả/nhãn/link/chữ nút, đổi thứ tự, đổi ảnh, thời gian chuyển, bật/tắt. Tắt hoặc trống → trang chủ hiện ảnh phòng nổi bật như trước.
- Kiểm thử API mới (nhóm 33): link `javascript:`, `//evil.com`, `data:` bị từ chối; tên tệp `../dacopo.db`, `.svg`, ảnh chưa tải lên bị từ chối; quá 10 ảnh → 400; thời gian 99 giây tự về 20; bỏ ảnh thì tệp bị xoá; tài khoản Quản lý dự án không dùng được (404), chưa đăng nhập → 401; khoá cài đặt `hero_board` không lộ ra web khách.
- Kiểm thử trình duyệt bảng tin: tải 3 ảnh, nhập nội dung, đổi thứ tự, lưu → trang chủ hiện bảng tin, mũi tên/chấm/tự chuyển hoạt động, bấm ảnh mở đúng `/tim-phong?district=Bình+Thạnh`, link số điện thoại thành `tel:`; iPhone không tràn ngang (ẩn mũi tên, dùng vuốt).
- Kết quả: API **33/33 nhóm**, trình duyệt **58/58** và **67/67** bước đạt, 0 lỗi JS.

### Cập nhật: bộ màu Mận chín · Bạc hà
- Màu chính mận chín `#5C1D35`: tiêu đề lớn, thanh điều hướng (thanh bên Admin / Quản lý dự án, thanh trên trang Sale), nút chính, giá phòng.
- Màu nhấn xanh bạc hà `#4A8B7A`: nút đặt lịch xem phòng, nút Gọi, nhãn "Còn trống", bộ lọc đang chọn (khu vực, tiện ích…).
- Nền trắng ngà `#FAF8F6`, xanh xám nhạt; chữ than đậm `#241B20`, xám đá `#5E5A5C`. Ảnh minh hoạ của phòng chưa có ảnh cũng theo bộ màu mới. Chế độ tối đổi sang tông mận.
- **Logo giữ nguyên màu cũ** (DACO xanh đậm, PO cam, favicon, ảnh logo).
- Kết quả: API **33/33 nhóm**, trình duyệt **58/58** và **67/67** bước đạt, 0 lỗi JS; điện thoại không tràn ngang.

### Cập nhật: đổi sang bộ màu Xanh rêu · Be cát (thay bộ Mận chín · Bạc hà)
- Màu chính xanh rêu ô liu `#4E5B31`: tiêu đề, thanh điều hướng, nút chính, bộ lọc đang chọn, giá phòng. Màu nhấn nâu đất `#9C6B3C`: nút đặt lịch xem phòng, nút Gọi. Điểm sáng be cát `#E6D3B3`, nền kem `#FAF6EE`. Chế độ tối tông rêu.
- Logo giữ nguyên màu.
- Kết quả: API **33/33 nhóm**, trình duyệt **58/58** và **67/67** bước đạt, 0 lỗi JS; điện thoại không tràn ngang.

### Cập nhật: đổi sang bộ màu Xanh navy · Cam san hô (thay bộ Xanh rêu · Be cát)
- Màu chính navy `#1F2F4D`: tiêu đề, thanh điều hướng, nút chính, bộ lọc đang chọn, giá phòng. Màu nhấn cam san hô `#E8705A`: nút đặt lịch xem phòng, nút Gọi, nhãn nổi bật. Điểm sáng xanh trời nhạt, nền trắng ấm. Chế độ tối tông navy. Logo giữ nguyên màu.
- Kết quả: API **33/33 nhóm**, trình duyệt **58/58** và **67/67** bước đạt, 0 lỗi JS; điện thoại không tràn ngang.

## Tinh gọn mã nguồn & rà soát hiệu quả (12/2026)

**Đã làm**
- Gỡ toàn bộ comment trong JS, CSS, HTML, shell (606 dòng). Mỗi tệp JS được so cây cú pháp trước/sau — giống hệt, nên logic không đổi. Giữ lại chú thích trong `.env` / `.env.example` (đó là tài liệu cấu hình) và thư viện Leaflet (giấy phép).
- Bỏ mã chết: biến `tones` (site.js); 12 quy tắc CSS không phần tử nào dùng (`.serif`, `.logo-mark`, `.btn-mint`, `.rule`, `.tnum`, `.thumbs`, `.tbox`, `.s-filter`).
- Gộp 33 cặp selector CSS bị khai báo hai lần (chỉ gộp khi chứng minh được thứ tự ưu tiên không đổi).
- Hàm `stat` (lặp ở 4 tệp admin) và `F` (lặp 2 lần) gom về một chỗ.
- Thêm 9 chỉ mục cơ sở dữ liệu, tự tạo khi khởi động (cả dữ liệu cũ).

**Đo trên dữ liệu lớn giả lập** (200.000 lượt chia sẻ, 20.000 bài sale, 300.000 dòng nhật ký bảo mật)

| Truy vấn | Trước | Sau |
|---|---|---|
| Sale mở trang (thống kê hội nhóm) | 278 ms | 6 ms |
| Kiểm tra IP quen khi đăng nhập | 19,6 ms | ~0 ms |
| Lịch sử chia sẻ của 1 bài | 6,8 ms | 0,03 ms |
| Bài của tôi (sale) | 0,9 ms | 0,2 ms |
| Nhật ký 1 tài khoản | 0,3 ms | 0,15 ms |

**Kiểm chứng**
- So kiểu hiển thị (computed style) của 16.720 phần tử trên 70 màn hình (máy tính + điện thoại, sáng + tối): không khác ngoài chữ "x phút trước".
- So ảnh từng điểm ảnh 44 màn hình: 39 giống hệt, 5 chỉ khác chữ thời gian (y như giữa hai lần chụp mốc).
- `npm test` 33/33 · kiểm thử trình duyệt 58/58 và 67/67 · không lỗi JS.
- Thử tải 50 sale + 100 khách: 132 yêu cầu/giây, p95 5 ms, 0 lỗi (như trước); CSS/JS tải về nhẹ hơn 6%.

**Còn để nguyên (có chủ đích)**
- 81 cặp selector CSS trùng thuộc lớp "tinh chỉnh giao diện" đè lên lớp gốc; gộp tự động có thể đổi giao diện, lợi ích hiệu năng không đáng kể.
- Hàm mở hộp thoại, sao chép, nạp bản đồ lặp giữa trang Admin và trang Sale: hai trang tải riêng, không dùng chung tệp JS.

## Tái cấu trúc thư mục theo kiến trúc phân lớp (12/2026)

**Thay đổi**
- `server.js` (≈3.000 dòng) tách thành 74 module trong `server/`: `config`, `middlewares`, `models`, `controllers`, `routes`, `services`, `utils`, `app.js`, `server.js` (điểm khởi động). 109 API được chuyển thành hàm controller có tên (`getListings`, `createLead`, `sharePost`…), khai báo đường dẫn ở `routes/`.
- Giao diện chia theo ứng dụng: `web/` (khách), `admin/` (Admin + Quản lý dự án), `sale/`, `shared/` (CSS, JS, phông, ảnh, Leaflet dùng chung). Đường dẫn trình duyệt khớp thư mục.
- Việc tách được làm bằng công cụ phân tích phạm vi biến: mỗi module chỉ `require` đúng những gì nó dùng, không có vòng phụ thuộc, không có biến bị gán lại từ module khác (hai chỗ đã sửa: nạp dữ liệu mẫu chuyển sang `seedService`; xoá cache cài đặt bảo mật qua `resetSecSettings()`).

**Kiểm chứng**
- Thứ tự khớp route: 113 route (kể cả route danh mục/tiện ích sinh trong vòng lặp) khớp y như trước.
- `npm test` 33/33 · kiểm thử trình duyệt 58/58 và 67/67 · không lỗi JS.
- So kiểu hiển thị 16.720 phần tử trên 70 màn hình giữa bản cũ và bản mới: chỉ khác do chữ thời gian; không tài nguyên nào lỗi 404.
- Tệp `.env` ở thư mục gốc được đọc; truy cập vượt thư mục (`/shared/..%2f..%2fserver/server.js`) bị chặn 403; `.html` không tải trực tiếp được.
- Thử tải 50 sale + 100 khách: 129 yêu cầu/giây, p95 4 ms, 0 lỗi.
