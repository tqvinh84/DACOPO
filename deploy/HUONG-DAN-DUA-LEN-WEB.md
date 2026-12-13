# Đưa DACOPO lên web cho nhân viên cùng dùng

## Hiểu đúng về "đồng bộ"
Khi DACOPO chạy trên **một máy chủ trên Internet**, toàn bộ dữ liệu (phòng, ảnh, khách liên hệ, đánh giá, bài đăng sale) nằm ở **một nơi duy nhất**.
Mọi người, dù ở văn phòng, ở nhà hay ngoài đường, đều mở cùng một địa chỉ, ví dụ `https://tencongty.vn/admin`, nên **luôn thấy cùng một dữ liệu**. Không cần đồng bộ gì thêm.

- Một người sửa giá hoặc đổi trạng thái phòng: người khác bấm tải lại trang là thấy ngay.
- Nếu hai người cùng sửa **một phòng** cùng lúc, bản lưu sau cùng sẽ được giữ. Nên phân công mỗi người phụ trách một khu vực.
- **Quan trọng:** sau khi đưa lên web, **không nhập liệu trên bản chạy ở máy tính nữa**. Nếu vẫn nhập ở đó, bạn sẽ có hai kho dữ liệu riêng rẽ.

## Cần chuẩn bị
| Thứ cần có | Gợi ý |
|---|---|
| **Máy chủ VPS** | Ubuntu 24.04, 1 CPU, 1–2 GB RAM, ổ cứng từ 20 GB (ảnh phòng chiếm nhiều chỗ nhất). Chọn máy đặt ở Việt Nam hoặc Singapore để mở nhanh. Nên chọn nhà cung cấp có **sao lưu / snapshot tự động**. |
| **Tên miền** | **Chỉ cần mua 1 tên miền**, ví dụ `tencongty.vn`. Web khách, Admin và Sale nằm dưới tên miền đó; web **Quản lý dự án** dùng tên miền phụ miễn phí `duan.tencongty.vn` (xem bảng bên dưới). |
| **Máy tính Windows/Mac** | Để tải gói DACOPO lên máy chủ. |

### Các trang sau khi đưa lên web
| Trang | Địa chỉ |
|---|---|
| Trang chủ cho khách | `https://tencongty.vn` |
| Tìm phòng, chi tiết phòng, bản đồ, so sánh, yêu thích, liên hệ | `https://tencongty.vn/tim-phong`, `/phong/...`, `/ban-do`, `/so-sanh`, `/yeu-thich`, `/lien-he` |
| Admin (quản lý chung) | `https://tencongty.vn/admin` |
| **Quản lý dự án (web riêng)** | `https://duan.tencongty.vn` |
| Nhân viên sale | `https://tencongty.vn/sale` |
| Hướng dẫn sử dụng | `https://tencongty.vn/huong-dan` |

Web Quản lý dự án **tách riêng** để nhân viên dự án không bao giờ vào được trang Admin: web này không có trang Admin, không có dữ liệu khách liên hệ / góp ý / tài khoản / nhân sự / bảo mật. Admin bấm nút **Dự án** trong trang Admin là sang thẳng, không phải đăng nhập lại.

Nên thêm bản có **www** (`www.tencongty.vn`), vì nhiều khách gõ kèm www. Đây không phải mua thêm tên miền, chỉ là thêm một bản ghi. Script sẽ tự chuyển người vào `www.` về địa chỉ chính.

Nhà cung cấp VPS sẽ gửi cho bạn **địa chỉ IP** (ví dụ `103.12.34.56`) và **mật khẩu root**.

## Các bước (khoảng 20–30 phút)

### Bước 1. Trỏ tên miền về máy chủ
Vào trang quản lý tên miền và tạo **3 bản ghi A**, cùng trỏ về IP của VPS:
- Tên `@` (chính là `tencongty.vn`)
- Tên `www` (chính là `www.tencongty.vn`)
- Tên `duan` (chính là `duan.tencongty.vn` – web Quản lý dự án)

Muốn đặt tên khác cho web dự án (ví dụ `quanly.tencongty.vn`), khi chạy script ở Bước 4 hãy thêm `PM_DOMAIN=quanly.tencongty.vn` vào trước lệnh: `PM_DOMAIN=quanly.tencongty.vn bash dacopo/deploy/cai-dat-vps.sh tencongty.vn www.tencongty.vn`.

Nếu tên miền chính đang dùng cho website khác của công ty, hãy dùng một tên miền phụ, ví dụ tên `phong`, tức là `phong.tencongty.vn`.

Thường mất 5–30 phút để có hiệu lực.

### Bước 2. Đóng gói dữ liệu trên máy tính hiện tại
1. **Tắt DACOPO** (đóng cửa sổ đang chạy) để dữ liệu được ghi trọn vẹn.
2. Nhấp chuột phải vào **chính thư mục `dacopo`** (thư mục có cả `data` bên trong), chọn *Nén (Send to → Compressed folder)*. Bạn sẽ được tệp `dacopo.zip`.

### Bước 3. Tải lên máy chủ
Mở **PowerShell** (Windows) hoặc **Terminal** (Mac) tại thư mục chứa `dacopo.zip` rồi gõ:
```bash
scp dacopo.zip root@103.12.34.56:/root/
```
Nhập mật khẩu root khi được hỏi. Nếu thích dùng chuột, bạn có thể dùng phần mềm WinSCP.

### Bước 4. Chạy script cài đặt
Đăng nhập vào máy chủ:
```bash
ssh root@103.12.34.56
```
Rồi chạy lần lượt:
```bash
apt-get install -y unzip
```
```bash
unzip -q dacopo.zip
```
```bash
bash dacopo/deploy/cai-dat-vps.sh tencongty.vn www.tencongty.vn
```
Script tự làm các việc sau:
- cài Node.js và Caddy;
- chuyển dữ liệu sang `/var/lib/dacopo`;
- tạo dịch vụ tự khởi động lại khi máy chủ khởi động lại;
- lấy chứng chỉ **HTTPS miễn phí**.

Khi thấy dòng **"XONG! DACOPO đang chạy."** là hoàn tất. Script in ra cả địa chỉ web Quản lý dự án (`https://duan.tencongty.vn`); nếu bản ghi A `duan` chưa có hiệu lực, chờ 5–30 phút là HTTPS tự được cấp, không cần chạy lại.

### Bước 5. Kiểm tra và tạo tài khoản nhân viên
1. Mở `https://tencongty.vn/admin` và đăng nhập bằng tài khoản cũ.
2. Vào **Cài đặt**, đổi mật khẩu nếu vẫn đang dùng mật khẩu mặc định.
3. Vào **Tài khoản**, tạo **mỗi nhân viên một tài khoản riêng**:
   - **Admin**: vào `https://tencongty.vn/admin` – quản lý chung (khách liên hệ, góp ý, đánh giá, tài khoản, nhân sự, bảo mật), bấm **Dự án** để sang web Quản lý dự án.
   - **Quản lý dự án**: chỉ vào `https://duan.tencongty.vn` – giỏ hàng phòng, dự án, thêm/sửa phòng, Trợ lý AI, nhóm Facebook. Nhập tài khoản này ở trang Admin sẽ bị từ chối.
   - **Sale**: vào `https://tencongty.vn/sale` để xem các phòng đang trống/sắp trống, lấy ảnh, soạn và đăng bài. **Không sửa được thông số phòng.**
4. Nhân viên nghỉ việc: **khoá tài khoản** ngay. Người đó sẽ bị đăng xuất trên mọi thiết bị.

## Cập nhật phiên bản mới
Khi có bản DACOPO mới, tải tệp `dacopo.zip` mới lên máy chủ như Bước 3. Sau đó đăng nhập vào máy chủ:
```bash
ssh root@103.12.34.56
```
Rồi chạy lần lượt:
```bash
rm -rf /root/dacopo
```
```bash
unzip -q dacopo.zip
```
```bash
bash dacopo/deploy/cai-dat-vps.sh tencongty.vn www.tencongty.vn
```
Dữ liệu trên máy chủ **được giữ nguyên**. Script chỉ thay phần mã.

**Cập nhật bằng git (không cần tải zip):** lần đầu, trên máy chủ:
```bash
git clone https://github.com/tqvinh84/DACOPO.git /root/dacopo
```
Các lần sau, mỗi khi có bản mới trên GitHub:
```bash
git -C /root/dacopo pull
```
```bash
bash /root/dacopo/deploy/cai-dat-vps.sh tencongty.vn www.tencongty.vn
```
Nếu repo để chế độ riêng tư, máy chủ cần quyền đọc repo (deploy key hoặc token GitHub).

## Sửa cấu hình (.env) trên máy chủ
Tệp cấu hình nằm ở `/opt/dacopo/.env`. Ví dụ để thêm khoá Claude API hoặc đổi số bản sao lưu giữ lại:
```bash
nano /opt/dacopo/.env
```
Bỏ dấu `#` ở đầu dòng cần bật, sửa giá trị, nhấn `Ctrl+O` → `Enter` để lưu, `Ctrl+X` để thoát. Sau đó khởi động lại:
```bash
systemctl restart dacopo
```
- Khi cập nhật phiên bản mới, tệp `.env` trên máy chủ **được giữ nguyên** (không bị gói mới chép đè).
- Các biến `PORT`, `PM_PORT`, `HOST`, `SITE_URL`, `PM_URL`, `DACOPO_DATA`, `TRUST_PROXY` do script cài đặt quản lý; sửa trong `.env` sẽ không có tác dụng. Muốn đổi tên miền, chạy lại script với tên miền mới.

## Sao lưu
- **Tự động:** mỗi ngày DACOPO chụp lại toàn bộ cơ sở dữ liệu vào `/var/lib/dacopo/backups` và giữ 14 ngày gần nhất. Bản sao này giúp khôi phục khi lỡ xoá hoặc sửa sai. Nó nằm trên **cùng máy chủ**, vì vậy:
- **Nên bật thêm sao lưu/snapshot của nhà cung cấp VPS** (hằng ngày hoặc hằng tuần).
- **Thỉnh thoảng tải toàn bộ dữ liệu (cả ảnh) về máy tính** bằng lệnh sau, chạy trên máy tính của bạn:
  ```bash
  scp -r root@103.12.34.56:/var/lib/dacopo ./dacopo-saoluu
  ```

**Khôi phục từ bản sao lưu tự động**, ví dụ bản ngày 2026-12-07. Chạy trên máy chủ:
```bash
systemctl stop dacopo
```
```bash
cp /var/lib/dacopo/dacopo.db /var/lib/dacopo/dacopo-truoc-khoi-phuc.db
```
```bash
cp /var/lib/dacopo/backups/dacopo-2026-12-07.db /var/lib/dacopo/dacopo.db
```
```bash
rm -f /var/lib/dacopo/dacopo.db-wal /var/lib/dacopo/dacopo.db-shm
```
```bash
chown dacopo:dacopo /var/lib/dacopo/dacopo.db
```
```bash
systemctl start dacopo
```

## Bảo mật
- Mỗi người **một tài khoản**, mật khẩu mạnh. Không dùng chung tài khoản admin.
- Website luôn chạy **HTTPS**; Caddy tự gia hạn chứng chỉ.
- Mỗi IP gõ sai mật khẩu quá 10 lần trong 15 phút sẽ bị chặn tạm thời. Chỉ người gõ sai bị chặn, người khác vẫn đăng nhập bình thường.
- Không chia sẻ mật khẩu root của VPS. Nên đổi mật khẩu root sau khi cài xong.
- Khoá Claude của Trợ lý AI nằm trong dữ liệu trên máy chủ, không bao giờ hiện ra trang web.

## Khi gặp sự cố
| Hiện tượng | Cách xử lý |
|---|---|
| Không mở được trang | Kiểm tra bản ghi A đã trỏ đúng IP chưa. Kiểm tra tường lửa của nhà cung cấp VPS đã mở cổng **80** và **443** chưa. |
| Trang báo lỗi / không chạy | Trên máy chủ, gõ `systemctl status dacopo` và `journalctl -u dacopo -n 50` để xem lỗi. |
| Khởi động lại DACOPO | `systemctl restart dacopo` |
| Quên mật khẩu admin | `cd /opt/dacopo && sudo -u dacopo DACOPO_DATA=/var/lib/dacopo node --no-warnings server/reset-password.js` |

## Bảo mật sau khi lên web (làm ngay)
1. Đăng nhập `/admin`, vào **Bảo mật & tường lửa** và bật **xác thực 2 lớp**. Nhớ lưu 8 mã dự phòng.
2. Nếu văn phòng có IP tĩnh, điền IP đó vào **Chỉ cho vào trang quản trị từ các IP sau**. Tài khoản sale vẫn đăng nhập được ở mọi nơi.
3. Script cài đặt đã tự bật tường lửa máy chủ:
   - **ufw**: chỉ mở SSH, 80 và 443;
   - **fail2ban**: chặn dò mật khẩu SSH, và chặn ở tầng mạng các IP mà DACOPO phát hiện tấn công.

   Không muốn script đụng tới tường lửa: chạy `NO_FIREWALL=1 sudo -E bash dacopo/deploy/cai-dat-vps.sh …`.
4. Lỡ tự khoá mình (đổi IP, mất điện thoại): chạy lệnh dưới đây. Lệnh đặt lại mật khẩu `admin`, tắt xác thực 2 lớp của `admin`, bỏ giới hạn IP và bỏ chặn mọi IP.
   ```bash
   cd /opt/dacopo && sudo -u dacopo DACOPO_DATA=/var/lib/dacopo node --no-warnings server/reset-password.js
   ```
   Nếu fail2ban đã chặn IP của bạn, gỡ bằng lệnh sau (thay IP của bạn vào):
   ```bash
   sudo fail2ban-client unban 1.2.3.4
   ```

## Phương án khác: chạy ngay trên máy tính ở văn phòng
Nếu chưa muốn thuê VPS, bạn có thể để DACOPO chạy trên một máy ở văn phòng và dùng **Cloudflare Tunnel** (miễn phí) để mở ra Internet có HTTPS.
- Nhược điểm: máy đó phải **bật 24/7**. Khi mất điện hoặc mất mạng, nhân viên ở ngoài không làm việc được.
- Khi chạy theo cách này, đặt biến môi trường `TRUST_PROXY=cloudflare` trước khi khởi động DACOPO (để tường lửa thấy đúng IP thật của khách qua Cloudflare).

Phương án VPS ở trên ổn định hơn và nên dùng khi có nhiều nhân viên.
