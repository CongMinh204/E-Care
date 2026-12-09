# E-Care – hướng dẫn cài đặt và chạy (Windows)

Cả nhóm dùng **chung một database trên cloud** (SQL Server trên Azure) với **một tài khoản DB dùng chung**. Mỗi người chỉ cần cài công cụ, đặt biến môi trường trên máy mình rồi chạy back end và web.

**Không bao giờ ghi mật khẩu database vào file của dự án, commit, pull request hay ảnh chụp màn hình.** Mật khẩu chỉ nằm trong biến môi trường trên máy của bạn.

## 1. Cài công cụ

| Công cụ | Phiên bản | Ghi chú |
|---|---|---|
| JDK | **21** | Oracle JDK 21 (MSI) hoặc Eclipse Temurin 21. Đặt biến `JAVA_HOME` trỏ tới thư mục JDK, ví dụ `C:\Program Files\Java\jdk-21.0.13.1` (ghi đúng tên thư mục thật). |
| Node.js | bản LTS hiện tại | Để chạy web (`npm`). |
| SSMS | bản hiện tại | Tùy chọn, để xem bảng dữ liệu. Chỉ cần cài thành phần cơ bản. |
| Git | bất kỳ | Để tải mã nguồn. |

Kiểm tra trong terminal mới: `java -version` phải ra 21.

Bạn **không cần** cài SQL Server trên máy (chỉ cần nếu muốn có database riêng, xem mục 6).

## 2. Lấy thông tin kết nối

Hỏi người quản lý database cloud:
- tên server (dạng `<tên>.database.windows.net`)
- mật khẩu của tài khoản dùng chung `ecare_app`

Mật khẩu phải được gửi **riêng** (tin nhắn trực tiếp), không gửi vào nhóm chat mà người khác đọc lại được, và không gửi qua Git.

Người đó cũng phải thêm **địa chỉ IP công cộng** của bạn vào firewall của Azure SQL. Nếu back end không kết nối được, hãy kiểm tra firewall đầu tiên (IP đổi khi bạn đổi mạng).

## 3. Đặt biến môi trường (một lần cho mỗi máy)

Mở PowerShell (không cần quyền quản trị), chạy với giá trị thật:

```
[Environment]::SetEnvironmentVariable('ECARE_DB_HOST', '<tên-server>.database.windows.net', 'User')
[Environment]::SetEnvironmentVariable('ECARE_DB_USER', 'ecare_app', 'User')
[Environment]::SetEnvironmentVariable('ECARE_DB_PASSWORD', '<mật khẩu>', 'User')
[Environment]::SetEnvironmentVariable('ECARE_DB_TRUST_CERT', 'false', 'User')
```

Sau đó đóng terminal và mở terminal **mới** (và khởi động lại VS Code nếu bạn dùng). Biến môi trường chỉ được nạp ở terminal mới.

| Biến | Ý nghĩa | Giá trị cho DB cloud dùng chung |
|---|---|---|
| `ECARE_DB_HOST` | Địa chỉ server database | tên server do người quản lý cung cấp |
| `ECARE_DB_USER` | Tài khoản database | `ecare_app` |
| `ECARE_DB_PASSWORD` | Mật khẩu (bí mật) | do người quản lý cung cấp |
| `ECARE_DB_TRUST_CERT` | Tin mọi chứng chỉ của server | `false` cho cloud |
| `ECARE_DB_NAME` | Tên database (tùy chọn) | mặc định `ecare` |
| `ECARE_DB_PORT` | Cổng (tùy chọn) | mặc định `1433` |
| `ECARE_DB_URL` | Toàn bộ chuỗi kết nối (tùy chọn) | chỉ dùng khi chuỗi mặc định không chạy được |
| `ECARE_JWT_SECRET` | Khóa ký token đăng nhập (tùy chọn, bí mật, ít nhất 32 ký tự) | để trống: mỗi lần khởi động tạo khóa ngẫu nhiên, nên khởi động lại là mọi người phải đăng nhập lại |
| `ECARE_JWT_EXPIRATION_MINUTES` | Thời gian đăng nhập có hiệu lực (tùy chọn) | mặc định `480` (8 giờ) |
| `ECARE_CORS_ORIGINS` | Địa chỉ web được phép gọi API (tùy chọn, ngăn cách bằng dấu phẩy) | mặc định `http://localhost:5173` |
| `ECARE_MAIL_HOST`, `ECARE_MAIL_PORT`, `ECARE_MAIL_USERNAME`, `ECARE_MAIL_PASSWORD`, `ECARE_MAIL_FROM` | Gửi email mã OTP quên mật khẩu (tùy chọn; mật khẩu là bí mật). Gmail: `smtp.gmail.com`, cổng `587`, dùng "mật khẩu ứng dụng" | để trống: không gửi email, mã OTP chỉ hiện trong log của back end (xem `AUTH.md` mục 10) |

## 4. Chạy back end

Back end chỉ là máy chủ API, **không có giao diện**. Muốn thấy giao diện, chạy thêm web (mục 5).

Mở terminal, **vào thư mục `05_Development\backend`** (lệnh `mvnw.cmd` chỉ có trong thư mục này):

```
cd D:\SelfTaught\Code\SWP391\05_Development\backend
.\mvnw.cmd clean package -DskipTests
java -jar target\backend-0.0.1-SNAPSHOT.jar
```

Hai dòng trên là hai bước: đóng gói thành file `.jar`, rồi chạy file đó. Cách gọn hơn (một lệnh, tự biên dịch rồi chạy) dùng plugin Spring Boot có sẵn trong `pom.xml`:

```
.\mvnw.cmd spring-boot:run
```

Chờ tới dòng `Started EcareBackendApplication`. Kiểm tra: mở `http://localhost:8080/actuator/health`, phải thấy `"status":"UP"`. Tắt bằng `Ctrl + C`.

### Bảng dữ liệu và dữ liệu dùng chung
- Các bảng được tạo bởi Flyway từ các file trong `src\main\resources\db\migration`. Lần chạy đầu trên database trống sẽ tạo tất cả.
- **Không tạo hay sửa bảng bằng tay.**
- Vì cả nhóm dùng chung một database, thay đổi cấu trúc ảnh hưởng tới mọi người. Quy tắc:
  1. Không bao giờ sửa file migration đã merge (`V1`, `V2`, `V3`, `V4`, ...). Mọi thay đổi là một file **mới** với số thứ tự kế tiếp.
  2. Trước khi thêm migration, báo cho nhóm biết bạn lấy số nào để hai người không trùng số.
  3. Chỉ chạy bản back end mới trên DB dùng chung **sau khi migration đã merge vào `main`**. Nếu cần thử trước, dùng DB local (mục 6).
- Dữ liệu cũng dùng chung: không xóa hay ghi đè dữ liệu test của người khác. Chỉ dùng dữ liệu giả, không dùng dữ liệu bệnh nhân thật.

### Tài khoản mẫu (migration V4)
Mỗi vai trò một tài khoản, dữ liệu giả. Tất cả dùng mật khẩu `Ecare@2026`. Đăng nhập bằng số điện thoại hoặc email.

| Vai trò | Số điện thoại | Email | Ứng dụng |
|---|---|---|---|
| Quản trị viên (Administrator) | 0900000001 | admin@ecare.test | web |
| Nhân viên (Staff) | 0900000002 | staff@ecare.test | web |
| Bác sĩ (Doctor) | 0900000003 | doctor@ecare.test | web |
| Điều dưỡng (Nurse) | 0900000004 | nurse@ecare.test | mobile |
| Người chăm sóc (Caregiver) | 0900000005 | caregiver@ecare.test | mobile |
| Người cao tuổi (Elderly) | 0900000006 | elderly@ecare.test | mobile |
| Người nhà (Family Member) | 0900000007 | family@ecare.test | mobile |

Mật khẩu này chỉ dùng để đăng nhập E-Care, **không liên quan** tới mật khẩu database. Repository là public nên phải đổi hoặc khóa các tài khoản này trước khi dùng thật.

### Test
`.\mvnw.cmd test` chạy các unit test, không cần database. Test khởi động toàn bộ ứng dụng (và chạy Flyway trên database trong biến môi trường của bạn) chỉ chạy khi `ECARE_DB_TESTS` bằng `true`.

### Xem database bằng SSMS (tùy chọn)
Kết nối với:
- Server name: tên server do người quản lý cung cấp
- Authentication: SQL Server Authentication
- Login: `ecare_app`, Password: mật khẩu dùng chung
- **Database Name: `ecare`** (đừng để `<default>`, nếu không có thể báo `Login failed`)

Sẽ thấy 31 bảng và `flyway_schema_history`. Trong câu lệnh SQL, tên bảng `User` phải đặt trong ngoặc vuông: `SELECT * FROM [User];`.

## 5. Chạy web

Web chạy **cùng lúc** với back end, mỗi cái một terminal (trong VS Code có thể tách đôi terminal). Web gọi sang back end để đăng nhập, nên back end phải đang chạy.

Terminal thứ hai, **vào thư mục `05_Development\web`** (lệnh `npm` chỉ chạy được ở nơi có `package.json`):

```
cd D:\SelfTaught\Code\SWP391\05_Development\web
npm install
npm run dev
```

`npm install` chỉ cần chạy lần đầu, và khi `package.json` đổi. Chờ tới dòng `Local: http://localhost:5173/`, rồi mở địa chỉ đó trên trình duyệt. Chỉ tài khoản Bác sĩ, Nhân viên và Quản trị đăng nhập được trên web.

**File `.env` (tùy chọn):** web mặc định gọi back end tại `http://localhost:8080`. Chỉ khi back end chạy ở địa chỉ hoặc cổng khác bạn mới cần chép `.env.example` thành `.env` rồi sửa `VITE_API_URL`. Sửa `.env` xong phải tắt và chạy lại `npm run dev`. Không đặt bí mật vào file này.

Trình duyệt có thể tự điền tài khoản bạn đã lưu cho `localhost`. Hãy xóa đi và nhập tài khoản mẫu.

## 6. Tùy chọn: database local riêng

Nếu muốn một database riêng trên máy (cho thử nghiệm không được chạm vào DB dùng chung):

1. Cài SQL Server 2022 hoặc 2025, bản **Express hoặc Developer** (Express cài thành instance `SQLEXPRESS`, Developer là instance mặc định `MSSQLSERVER`).
2. Mở PowerShell bằng **Run as administrator**, vào `05_Development\scripts` và chạy:

   ```
   powershell -ExecutionPolicy Bypass -File .\setup-sqlserver.ps1
   ```

   (Bản Developer: thêm `-Instance MSSQLSERVER`.) Nhập mật khẩu cho `ecare_app` local khi được hỏi. Script bật đăng nhập SQL và cổng TCP/IP 1433, tạo database `ecare` và user `ecare_app`, rồi lưu mật khẩu vào `ECARE_DB_PASSWORD`.
3. Đặt `ECARE_DB_HOST` thành `localhost` và `ECARE_DB_TRUST_CERT` thành `true` (hoặc xóa hai biến đó, vì `localhost` và `true` là mặc định), mở terminal mới và chạy back end như mục 4.

Muốn quay lại DB dùng chung, đặt lại 4 biến ở mục 3.

**Thử migration mới chỉ trên DB local (trước khi merge).** Giữ cấu hình DB dùng chung trong các biến đã lưu, lưu mật khẩu local một lần vào biến riêng `ECARE_LOCAL_DB_PASSWORD`, và chỉ ghi đè kết nối trong terminal chạy back end:

```
$env:ECARE_DB_HOST = 'localhost'
$env:ECARE_DB_TRUST_CERT = 'true'
$env:ECARE_DB_PASSWORD = $env:ECARE_LOCAL_DB_PASSWORD
java -jar target\backend-0.0.1-SNAPSHOT.jar
```

Các ghi đè này mất khi đóng terminal đó. Cẩn thận: **nếu quên 3 dòng này, migration mới sẽ chạy lên DB dùng chung.**

## Xử lý sự cố

| Sự cố | Cách xử lý |
|---|---|
| Không mở được server / hết thời gian chờ (SSMS lỗi 258, back end `Connect timed out`) | Thường là IP của bạn chưa có trong firewall Azure (IP đổi khi đổi mạng), hoặc mạng đang dùng chặn cổng 1433. Thử mạng khác (ví dụ phát wifi từ điện thoại); nếu vẫn lỗi, gửi IP công cộng của bạn **riêng** cho người quản lý database để họ thêm vào firewall. Kiểm tra: `Test-NetConnection $env:ECARE_DB_HOST -Port 1433` phải ra `TcpTestSucceeded : True`. |
| `Login failed for user 'ecare_app'` (lỗi 18456) | Mật khẩu hoặc user sai. Kiểm tra biến trong terminal **mới**: `$env:ECARE_DB_USER`. Với SSMS, kiểm tra ô **Database Name** đã đặt `ecare`. Hỏi người quản lý mật khẩu hiện tại. |
| Back end báo thiếu mật khẩu | Biến chỉ được nạp ở terminal mới. Mở terminal mới (hoặc khởi động lại VS Code). |
| Lỗi SSL / chứng chỉ | Đảm bảo `ECARE_DB_TRUST_CERT` là `false` cho cloud và `true` cho database local. Nếu vẫn lỗi, xin nhóm chuỗi kết nối đầy đủ và đặt vào `ECARE_DB_URL`. |
| Flyway báo migration lỗi hoặc sai checksum | Không sửa database bằng tay. Báo nhóm: có người sửa migration cũ hoặc chạy bản khác. |
| `Detected applied migration not resolved locally` | Code của bạn cũ hơn database (database đã có migration mới). Chạy `git pull` rồi build lại. |
| `Port 8080 was already in use` | Đang có một back end khác chạy. Tắt nó (`Ctrl + C` ở cửa sổ đang chạy) rồi chạy lại. |
| Web báo "Không kết nối được máy chủ" | Back end chưa chạy hoặc chạy ở cổng khác. Chạy back end (mục 4); nếu khác cổng, đặt `VITE_API_URL` trong `.env`. |
| `npm error ... package.json` (ENOENT) | Bạn đang đứng sai thư mục. Vào `05_Development\web` rồi chạy lại. |
| `java -version` không phải 21 | Đảm bảo thư mục `bin` của JDK 21 đứng đầu trong `Path`, và `JAVA_HOME` trỏ tới JDK 21. |
| Database local: `SQL Server instance '...' not found` | Chạy lại script với `-Instance <tên>`. Thông báo lỗi liệt kê các instance có trên máy. |
