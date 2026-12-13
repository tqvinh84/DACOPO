# DACOPO – Phần mềm quản lý & đăng tin phòng trọ, căn hộ cho thuê

Chạy trực tiếp trên máy tính, có trang web cho **khách thuê** và trang **quản trị (Admin)**.
Không cần cài thư viện, không cần cơ sở dữ liệu riêng – chỉ cần **Node.js 22 trở lên** (tải tại https://nodejs.org, chọn bản LTS).

## Bắt đầu nhanh
1. Cài Node.js (bản LTS).
2. Windows: nhấp đúp `start-windows.bat` · macOS: nhấp đúp `start-mac.command`.
3. Trình duyệt tự mở trang quản trị. Đăng nhập: `admin` / `admin123` → **đổi mật khẩu ngay** trong *Cài đặt*.

| Trang | Địa chỉ |
|---|---|
| Trang khách hàng | http://localhost:3000 |
| Trang Admin (quản lý chung) | http://localhost:3000/admin |
| **Web Quản lý dự án (riêng)** | http://localhost:3001 |
| Góp ý của khách | http://localhost:3000/gop-y |
| Trang nhân viên sale | http://localhost:3000/sale |
| **Hướng dẫn sử dụng chi tiết** | http://localhost:3000/huong-dan |

## Cấu trúc thư mục
Dự án chia theo từng ứng dụng (máy chủ, trang khách, Admin, Sale), máy chủ chia theo lớp: cấu hình → model → controller → route.
```
DACOPO/
├─ server/                         ← máy chủ Node.js (API, bảo mật, SQLite)
│  ├─ server.js                    ← điểm khởi động: mở cổng web chính + web Quản lý dự án
│  ├─ reset-password.js            ← đặt lại mật khẩu admin
│  ├─ src/
│  │  ├─ app.js                    ← xử lý yêu cầu: tường lửa → API → trang & tệp tĩnh
│  │  ├─ config/                   ← index.js (biến môi trường, đường dẫn), database.js (kết nối, bảng, nâng cấp)
│  │  ├─ middlewares/              ← auth.js (phiên, quyền), firewall.js (WAF, chặn IP), rateLimit.js
│  │  ├─ models/                   ← listing, project, sale, settings, user, review, tip, hr, complaint, group, board
│  │  ├─ controllers/              ← xử lý từng nhóm API (siteController, listingController, saleController…)
│  │  ├─ routes/                   ← khai báo đường dẫn API, mỗi tệp một nhóm; index.js nạp tất cả
│  │  ├─ services/                 ← ai, compose (soạn bài), geo (bản đồ), backup, reminder, storage, seed, twoFactor, cache
│  │  └─ utils/                    ← http (gửi phản hồi, đọc dữ liệu, tệp tĩnh), router, text, password
│  └─ tests/                       ← api.test.js (npm test), load.js (npm run loadtest)
├─ web/                            ← trang khách: pages/*.html, src/app.js
├─ admin/                          ← trang Admin (index.html) + web Quản lý dự án (pm.html)
│  └─ src/                         ← app.js (khung, điều hướng), pages/*.js (từng màn hình), styles/admin.css
├─ sale/                           ← trang nhân viên sale: index.html, src/app.js, src/styles/sale.css
├─ shared/                         ← dùng chung: css/style.css, js/core.js · finder.js · qr.js, fonts, img, vendor/leaflet
├─ deploy/                         ← đưa lên VPS: cai-dat-vps.sh + HUONG-DAN-DUA-LEN-WEB.md
├─ docs/                           ← báo cáo kiểm thử, ảnh minh hoạ
├─ start-windows.bat / start-mac.command   ← nhấp đúp để chạy
├─ reset-password.bat              ← quên mật khẩu → về admin123
├─ .env.example                    ← mẫu cấu hình (chép thành .env)
└─ data/                           ← TẠO TỰ ĐỘNG: cơ sở dữ liệu + hình ảnh (HÃY SAO LƯU THƯ MỤC NÀY, không đưa lên git)
```

Đường dẫn trên trình duyệt khớp với thư mục: `/shared/js/core.js` → `shared/js/core.js`, `/admin/src/pages/cart.js` → `admin/src/pages/cart.js`. Máy chủ chỉ phục vụ tệp tĩnh trong `web/`, `admin/`, `sale/`, `shared/` (không bao giờ trả mã máy chủ hay tệp `.html` trực tiếp).

Lệnh thường dùng (chạy ở thư mục gốc):

| Lệnh | Việc làm |
|---|---|
| `npm start` | chạy DACOPO |
| `npm test` | kiểm thử tự động toàn bộ API |
| `npm run loadtest` | thử tải 50 sale + 100 khách |
| `npm run reset-password` | đặt lại mật khẩu admin |

## Tính năng chính
- **Khách thuê:** trang chủ, tìm kiếm có dấu/không dấu/theo mã phòng, lọc theo loại hình – khu vực – giá – diện tích – tiện ích, sắp xếp, phân trang; trang chi tiết với thư viện ảnh phóng to, bảng chi phí, tiện ích, bản đồ, nút Gọi/Zalo, đặt lịch xem phòng; lưu phòng yêu thích; trang liên hệ; tối ưu điện thoại (ô nhập 16px chống tự phóng to trên iPhone, vùng bấm ≥ 40px); mô tả hiển thị không có gạch đầu dòng.
- **Quản trị – không gian quản lý dự án:**
  - **Giỏ hàng phòng:** ô “Khách cần gì?” hiểu câu tự nhiên (khu vực, giá, số người, m², loại, tiện ích, dự án, mã phòng) → lọc tức thì, thẻ điều kiện bỏ được, bộ lọc chip có đếm số, gợi ý “gần khớp”; dạng thẻ/bảng; đổi tình trạng ngay tại chỗ (Còn trống / Sắp trống / Đã thuê / Đang ẩn); nút “Vẫn còn” + cảnh báo phòng quá 14 ngày chưa gọi chủ kiểm tra.
  - **Tạo bài đăng:** chọn nhiều phòng → bài đăng hội nhóm hoặc tin gửi khách, 3 cách viết, tuỳ chọn ẩn số nhà/giá/hashtag, “Mẫu của tôi” với chỗ trống `{ma}`, `{gia}`, `{quan}`…
  - **Dự án / toà nhà:** tạo dự án trước khi có phòng, lưu **thông tin chung** (địa chỉ, toạ độ, chủ nhà, hoa hồng, chi phí, giá/diện tích mặc định, tiện ích, ảnh chung, mô tả, video, ghi chú – cột `projects.info`). Nút **Thêm phòng** mở bảng nhập nhiều phòng: tạo dãy theo tầng (`SVL-101…`), gõ tắt giá (`3tr5`), Enter thêm dòng, dán từ Excel, báo mã trùng; máy chủ kiểm tra hết rồi mới tạo (`POST /api/admin/projects/rooms`), mỗi phòng kế thừa thông tin chung và bản sao ảnh chung. Sửa dự án có tuỳ chọn áp thông tin chung xuống phòng hiện có; xoá dự án giữ lại phòng. Kèm tỉ lệ lấp đầy, doanh thu, đổi tên/gộp dự án.
  - **Tiêu đề phòng ở sale & admin** = mã phòng + địa chỉ; tiêu đề cũ thành dòng đặc điểm (trang khách giữ nguyên).
  - **Nhập/xuất:** dán bảng Excel, tệp .xlsx/.csv, dán tin Zalo (tự nhận giá, diện tích, địa chỉ, quận, tiện ích, SĐT) – trùng mã thì cập nhật; xuất CSV/sao chép bảng. Form thêm phòng có “Tự điền” từ tin Zalo.
  - Thông tin nội bộ (chủ nhà, SĐT chủ, hoa hồng, link album, ghi chú), mã phòng tự tạo theo quận (BT-001, Q7-001), chế độ tối.
  - Bảng thống kê (lấp đầy, doanh thu, sắp trống, cần kiểm tra, khách mới 14 ngày); tải nhiều ảnh cùng lúc (tự nén, kéo thả sắp xếp, chọn ảnh bìa); quản lý khách liên hệ (trạng thái, ghi chú, xuất Excel); danh mục & tiện ích; cài đặt thông tin công ty; đổi mật khẩu; sao lưu; xoá tin mẫu.
- **Web Quản lý dự án chạy riêng (cổng `PM_PORT`, mặc định 3001; trên VPS là tên miền `duan.<tên miền>`):** web này chỉ có giao diện quản lý dự án, **không có trang Admin, Sale, web khách** và **không có API của Admin** (trả 404 kể cả khi đăng nhập bằng tài khoản admin). Tài khoản Quản lý dự án đăng nhập ở `/admin` bị từ chối kèm địa chỉ web riêng; web chính không nhận phiên quản lý dự án (`403 pm_moved`), `/quan-ly` cũ chuyển hướng sang web riêng. Web này có **cookie riêng** (`dacopo_pm`) và **không đọc cookie trang Admin/Sale**; tài khoản Quản lý dự án do Admin tạo ở *Tài khoản* đăng nhập trực tiếp tại đây. Admin bấm **Dự án** → máy chủ cấp mã chuyển dùng 1 lần (60 giây, nằm sau dấu `#` nên không vào nhật ký) → sang web riêng không phải đăng nhập lại, kể cả khi hai web khác tên miền. Đặt `PM_PORT=0` để tắt tách web (quay về `/quan-ly`).
- **Trang Admin chung (`/admin`) tách khỏi Quản lý dự án:** mỗi trang (admin · quản lý dự án · sale) có cookie phiên riêng (`dacopo_sid`, `dacopo_pm`, `dacopo_sale`) và chỉ nhận vai trò được phép. Đăng nhập sai trang thì máy chủ trả `403 wrong_app`, không tạo phiên, và giao diện chỉ sang đúng trang. Admin: tổng quan, khách liên hệ, góp ý khách hàng, đánh giá, tài khoản, nhân sự, quản lý các trang, danh mục, tiện ích, cài đặt website, bảo mật. Quản lý dự án: giỏ hàng, dự án, nhắc chủ nhà, thêm phòng, trợ lý AI, nhóm Facebook, nội dung, mẫu bài đăng.
- **Vai trò:** Admin · Quản lý dự án (`manager`, bị chặn 403 các API chỉ dành cho admin) · Sale.
- **Tài khoản chi tiết:** tạo theo thẻ vai trò, gợi ý tên đăng nhập, tạo mật khẩu ngẫu nhiên + đo độ mạnh, bắt đổi mật khẩu lần đầu, thẻ thông tin đăng nhập để sao chép, online/lần cuối/số lần sai/số phút dùng, lịch sử phiên & nhật ký, đăng xuất mọi thiết bị. Đổi quyền/khoá/đặt lại mật khẩu sẽ thu hồi phiên ngay.
- **Nhân sự:** hồ sơ nhân viên (vị trí, bộ phận, chỉ tiêu bài/ngày, CCCD, tài khoản nhận lương, liên hệ khẩn cấp, trạng thái), thời gian dùng web tự ghi theo phút (chỉ khi có thao tác), biểu đồ 30 ngày, bài đăng, xuất bảng chấm công CSV theo tháng; nghỉ việc thì tự khoá tài khoản.
- **Góp ý của khách (`/gop-y`, nút “Góp ý” trên thanh menu web khách):** mã GY-XXXXXX (mã KN- cũ vẫn tra được, `/khieu-nai` cũ chuyển về `/gop-y`), tra cứu bằng mã + SĐT, admin xử lý (trạng thái, ưu tiên, phụ trách, ghi chú nội bộ, phản hồi cho khách), chống spam 5 lần/giờ.
- **Quản lý các trang:** bảo trì web khách (admin vẫn xem được), tạm khoá trang sale/quản lý dự án, bật/tắt form góp ý.
- **Bảng tin ảnh trang chủ (`/admin#/board`, chỉ Admin):** thay ảnh lớn đầu trang chủ bằng bảng tin tự chuyển, tối đa 10 ảnh (khổ 4:5), mỗi ảnh có tiêu đề, mô tả, nhãn, link (đường dẫn trong web, `https://`, hoặc số điện thoại → `tel:`) và chữ trên nút; đổi thứ tự, đổi ảnh, chọn thời gian chuyển 3–15 giây, bật/tắt. Khách: mũi tên, chấm, vuốt, phím ← →, tạm dừng khi rê chuột, tôn trọng *giảm chuyển động*. Tắt hoặc chưa có ảnh → hiện ảnh phòng nổi bật như cũ. Máy chủ kiểm tra tên tệp ảnh và chặn link `javascript:`, `data:`, `//…`.
- **Bộ lọc dễ nhận biết:** khu vực/giá/tiện ích… đã chọn được tô đậm, có viền và dấu ✓, tên nhóm lọc có chấm cam – trên Tìm phòng, Bản đồ, giỏ hàng Quản lý dự án và trang Sale (cả chế độ tối).
- **Nhiều tài khoản:** tạo thêm tài khoản **Admin** (toàn quyền) hoặc **Sale**, đổi quyền, khoá/mở, đặt lại mật khẩu; chặn tự khoá/tự xoá/tự hạ quyền và luôn giữ ít nhất 1 admin hoạt động. `reset-password` khôi phục (hoặc tạo lại) tài khoản `admin`.
- **Nhân viên sale (`/sale`):** Admin tạo tài khoản sale và danh sách hội nhóm Facebook (menu *Tài khoản & nhóm FB*). Sale xem kho phòng còn/sắp trống (không thấy chủ nhà, ghi chú nội bộ), chọn phòng + ảnh có sẵn, viết **mở bài / kết bài**; **khung thông số phòng do máy chủ sinh từ dữ liệu Admin và bị khoá** – máy chủ từ chối mở/kết bài có chứa giá, m², số người…, chỉ nhận ảnh thuộc phòng đã chọn, và tài khoản sale bị chặn (403) mọi API quản trị. Đăng hội nhóm: sao chép nội dung + tải ảnh + mở nhóm ở tab mới → dán & đăng → ghi nhận kèm link bài (Facebook đã ngừng API đăng vào nhóm từ 2024 nên không tự đăng được). Admin xem nhật ký đăng bài, số bài từng nhân viên, khoá/mở tài khoản.
- **Uy tín (tín hiệu tin cậy):** khách gửi đánh giá kèm SĐT (không công khai) → admin duyệt ở menu *Đánh giá*, tự gắn “Đã xác minh” nếu SĐT trùng khách đã liên hệ, có phản hồi; số **phòng đã cho thuê** tự đếm mỗi lần chuyển phòng sang *Đã thuê* (+ số nền nhập tay); thông tin pháp lý (công ty, MST, GPKD, người đại diện) ở chân trang & trang Liên hệ.
- **Bản đồ & so sánh:** trang `/ban-do` (Leaflet + OpenStreetMap, ghim giá, lọc, danh sách theo vùng xem, vị trí gần đúng theo quận khi chưa có toạ độ); trang `/so-sanh` so 3 phòng cạnh nhau. Form phòng có ô toạ độ: dán link Google Maps, tìm theo địa chỉ (Nominatim) hoặc chọn trên bản đồ.
- **Trợ lý AI nhập phòng (`#/assistant`):** chọn/kéo thả thư mục → đọc .xlsx/.docx/.csv/.txt/.pdf ngay trên trình duyệt → lập danh sách phòng, ghép ảnh theo mã phòng/thư mục con → sửa trong bảng hoặc nhắn yêu cầu → nén & tải ảnh → lưu vào kho (chọn trạng thái, xử lý trùng mã). Chế độ **AI** gọi Claude API (`claude-opus-5-5`, structured outputs) từ máy chủ; chế độ **Đọc nhanh** không cần AI.
- **AI soạn bài cho sale:** trang sale soạn bài gồm mở bài · thân bài (mô tả + khung thông số khoá) · kết bài. Có hai cách: **Viết bằng AI** (Claude, học giọng văn từ *thư viện bài mẫu* admin dán từ hội nhóm) hoặc **Soạn nhanh theo mẫu** (không cần AI). Mỗi lần ra một phiên bản khác để tránh bị coi là spam; câu có thông số tự bị bỏ.
- **Tips đăng bài (`#/content`):** admin viết mẹo theo nền tảng (Facebook, Zalo, TikTok, Chợ Tốt…), kèm ảnh thực hiện mẫu có chú thích, đánh dấu 📌 quan trọng, chia sẻ cho sale ở mục *Tips đăng bài* (có nhãn Mới). Có sẵn 7 tips né spam Facebook.
- **Phân cấp dự án (`#/projects`):** 👑 Độc quyền (có ngày hết hạn, đếm ngược, nhắc trước 7 ngày, quá hạn tự về “Duy trì”) › Hoa hồng cao › Nổi bật › Duy trì. Admin xếp và đổi cấp bất cứ lúc nào, kèm ghi chú cho sale. Sale thấy dải *Dự án ưu tiên*; phòng xếp và làm nổi bật theo cấp.
- **Kho phòng sale:** “Khách cần gì?” và bộ lọc chi tiết dùng chung với admin (`shared/js/finder.js`). Có thêm lọc theo cấp dự án, chế độ bản đồ (vị trí chính xác) và cửa sổ *Chi tiết* chỉ xem (chủ nhà + Gọi/Zalo, hoa hồng, ghi chú, bản đồ, chỉ đường, chép thông số).
- **Vị trí tương đối cho khách:** `/api/map` và `/api/listings` chỉ trả điểm lệch 50–100m, bám đường qua OSRM `nearest` (hồ sơ đi bộ, mặc định `routing.openstreetmap.de`, đặt `OSRM_URL` để đổi, `off` để tắt). Điểm được lưu cố định theo toạ độ thật, có hàng đợi nền và tự thử lại. Địa chỉ công khai ẩn số nhà.
- **Nhắc hỏi chủ nhà (`#/reminders`):** mỗi giờ quét phòng Còn/Sắp trống, gom theo dự án (phòng lẻ theo SĐT chủ nhà). Nhóm im lặng quá `remind_days` ngày (mặc định 7) được nhắc **1 lần**. Thẻ nhắc có nút Gọi/Zalo, tin nhắn mẫu và xác nhận từng phòng hoặc cả nhóm, hẹn nhắc lại, bỏ qua. Thẻ tự đóng khi mọi phòng đã được xác nhận. Badge trên menu và dải nhắc ở Giỏ hàng / Tổng quan.
- **Video phòng:** cột `video_url` chứa tối đa 5 link (mỗi dòng 1 link): TikTok, YouTube/Shorts, Facebook video/Reels, Google Drive, .mp4. Máy chủ nhận dạng và trả `videos[]` (link nhúng, dọc/ngang). Trang khách phát khi bấm (không tải trước). Sale có nút chép link. Thông số và bài đăng kèm dòng “🎬 Video”.
- **Bảo mật & tường lửa (`#/security`):**
  - WAF chặn dò quét/SQLi/XSS/công cụ tấn công; điểm vi phạm → tự chặn IP 1 giờ, tái phạm 24 giờ (bảng `ip_bans`).
  - Khoá đăng nhập theo tài khoản+IP (5 lần/15 phút), theo IP (20 lần), theo tài khoản (30 lần/giờ → chỉ IP quen được vào).
  - Xác thực 2 lớp TOTP (RFC 6238) kèm mã QR tạo trên trình duyệt (`shared/js/qr.js`) và 8 mã dự phòng; tuỳ chọn bắt buộc 2 lớp cho quản trị.
  - Giới hạn IP/CIDR (IPv4 + IPv6) cho trang quản trị.
  - Phiên lưu dạng băm SHA-256, kèm IP/thiết bị, tự hết hạn khi không dùng, xem và thu hồi từ xa.
  - Nhật ký bảo mật `security_log` (giữ 90 ngày).
  - Tiêu đề CSP (mã nội tuyến dùng hash), HSTS, Permissions-Policy, `X-Robots-Tag: noindex` cho /admin, /sale.
  - Nền tảng sẵn có: mật khẩu scrypt, cookie HttpOnly/SameSite, chống CSRF, kiểm tra chữ ký tệp ảnh, chặn truy cập tệp ngoài thư mục.
- **Chịu tải:**
  - SQLite chạy WAL, có bộ đệm câu lệnh.
  - Bộ đệm phản hồi theo “thế hệ dữ liệu”: nén sẵn, ETag/304, cho `/api/site`, `/api/listings`, `/api/map`, `/api/reviews` và phần dùng chung của kho phòng sale.
  - `npm run loadtest` giả lập 50 sale + 100 khách. Kết quả trên máy thử (800 phòng): 0 lỗi, p95 4ms, kho phòng sale ~8–17ms. Ở chế độ `STRESS=1` (không nghỉ): ~2.600 yêu cầu/giây, p95 172ms.

## Giao diện & nhận diện
- Bộ màu **Xanh navy · Cam san hô**: màu chính navy `#1F2F4D` (tiêu đề, thanh điều hướng, nút chính, bộ lọc đang chọn, giá phòng), màu nhấn cam san hô `#E8705A` (nút đặt lịch xem phòng, nút Gọi, nhãn nổi bật), điểm sáng xanh trời nhạt `#DCE8F5`, nền trắng ấm `#F8F7F4`, chữ xanh than `#1A2236` và xám `#5B6478`, nhãn còn trống xanh lá `#2F7A5F`. Biến màu nằm ở đầu `public/css/style.css` (chế độ tối trong `public/admin/admin.css`). Bo góc mềm, nút dạng viên thuốc; trang quản trị có chế độ tối tông navy.
- **Logo giữ màu riêng** (DACO xanh đậm, PO cam), không đổi theo bộ màu.
- Phông chữ: **Plus Jakarta Sans** (400–800) cho toàn bộ giao diện – tiêu đề đậm 800, khoảng chữ khít; hỗ trợ đầy đủ dấu tiếng Việt.
- Logo chữ: **DACOPO** đậm kèm chấm cam + dòng phụ *KHÔNG GIAN SỐNG* viết hoa giãn chữ. Tệp: `shared/img/logo.svg` (nền sáng), `shared/img/logo-light.svg` (nền tối), `public/img/favicon.svg`.
- Khối **Cam kết** ở trang chủ (tiêu đề, lời mời, danh sách cam kết) sửa được trong **Cài đặt & mẫu bài**, có xem trước; để trống để ẩn.
- Mỗi thẻ phòng luôn có nhãn trạng thái: **Còn trống** / **Sắp trống dd/mm** / **Đã cho thuê**. Trên điện thoại, ô tìm kiếm nằm ngay dưới lời giới thiệu.
- Phông chữ được đóng gói sẵn trong `shared/fonts` (giấy phép SIL OFL) nên hiển thị đúng cả khi không có Internet.

## Đưa lên web cho nhân viên cùng dùng
Thuê một VPS Ubuntu và trỏ tên miền về nó. Tải gói lên, rồi chạy `bash dacopo/deploy/cai-dat-vps.sh tencongty.vn www.tencongty.vn` (một tên miền cho mọi trang; bản www tự chuyển về tên miền chính). Xem hướng dẫn từng bước trong **`deploy/HUONG-DAN-DUA-LEN-WEB.md`**.

## Dành cho kỹ thuật viên
- `npm start` – chạy máy chủ · `npm test` – chạy 33 nhóm kiểm thử API trên dữ liệu tạm (kể cả máy chủ Claude giả lập).
- Trợ lý AI: khoá Claude lưu trong bảng `settings` (`ai_api_key`, không bao giờ trả ra `/api/site`, bị che trong API cài đặt) hoặc biến môi trường `ANTHROPIC_API_KEY`. Gọi Messages API bằng `fetch` thuần (dự án cố ý không có thư viện ngoài), có streaming, `output_config.format` JSON schema, `fallbacks` (tự gửi lại không kèm nếu tài khoản chưa hỗ trợ), xử lý `stop_reason` refusal / max_tokens. `ANTHROPIC_BASE_URL` để đổi địa chỉ API (dùng trong kiểm thử).
- Thư viện bản đồ Leaflet 1.9.4 (BSD-2) đóng gói sẵn trong `shared/vendor/leaflet`.
- **Tệp `.env`** (ở thư mục gốc, cạnh `package.json`, không bắt buộc): khai báo các biến dưới đây theo dạng `TEN=giatri`, bỏ dấu `#` để bật, rồi khởi động lại. Biến đặt sẵn ngoài tệp (dịch vụ systemd trên VPS, dòng lệnh) được ưu tiên hơn. `.env.example` là bản mẫu; `.env` nằm trong `.gitignore`, và script cài VPS giữ nguyên `.env` trên máy chủ khi cập nhật (quyền 640, chỉ dịch vụ `dacopo` đọc được).
- Biến môi trường: `PORT` (mặc định 3000), `PM_PORT` (cổng web Quản lý dự án, mặc định PORT+1; `0` = không tách), `SITE_URL` / `PM_URL` (địa chỉ công khai của web chính / web dự án khi chạy sau tên miền, ví dụ `https://tencongty.vn` và `https://duan.tencongty.vn`), `HOST` (mặc định 0.0.0.0), `DACOPO_DATA` (thư mục dữ liệu), `TRUST_PROXY=1` (khi chạy sau Caddy/Nginx: lấy IP thật của khách từ `X-Forwarded-For`; sau Cloudflare/Cloudflare Tunnel dùng `TRUST_PROXY=cloudflare` để đọc `CF-Connecting-IP` và bật cookie `Secure` khi truy cập HTTPS; chỉ bật khi cổng Node không mở trực tiếp ra Internet), `BACKUP_KEEP` (số bản sao lưu tự động hằng ngày giữ lại trong `data/backups`, mặc định 14, đặt 0 để tắt), `DACOPO_FIREWALL_OFF=1` (lối thoát khẩn cấp: tắt chặn IP và giới hạn IP quản trị).
- Lưu trữ: SQLite tích hợp sẵn của Node.js (`node:sqlite`), ảnh lưu tại `data/uploads`.
