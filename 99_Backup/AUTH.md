# E-Care – đăng nhập và phân quyền

Giải thích cách đăng nhập (UC-01), đăng xuất (UC-02) và phân quyền theo vai trò hoạt động ở back end và web. Hãy đọc trước khi thêm API hoặc màn hình phụ thuộc vào vai trò.

## 1. Các file

Back end, trong `backend/src/main/java/com/ecare/backend/`:

| File | Làm gì |
|---|---|
| `controller/AuthController.java` | Nhận các yêu cầu: `login`, `me`, `logout`, `forgot-password`, `reset-password` (đường dẫn `/api/v1/auth/...`) |
| `service/AuthService.java` | Logic đăng nhập: tìm tài khoản, kiểm tra mật khẩu, trạng thái, nền tảng |
| `security/JwtService.java` | Tạo và kiểm tra token đăng nhập (JWT, HS256) |
| `security/JwtAuthenticationFilter.java` | Chạy ở **mọi** yêu cầu, đọc token và xác định ai đang gọi |
| `security/AuthenticatedUser.java` | Người dùng đang đăng nhập của yêu cầu hiện tại (`userId`, `fullName`, `role`) |
| `security/ClientIp.java` | Lấy địa chỉ IP người gọi, để ghi nhật ký |
| `config/SecurityConfig.java` | Quy định URL nào vai trò nào được vào; CORS; bộ mã hóa mật khẩu (BCrypt) |
| `entity/UserRole.java` | 7 vai trò; mỗi vai trò thuộc web hoặc mobile |
| `entity/User.java`, `entity/AuditLog.java` | Ánh xạ bảng `User` và `AuditLog` |
| `repository/UserRepository.java` | Tìm tài khoản theo số điện thoại hoặc email |
| `service/PasswordResetService.java` | Quên mật khẩu (UC-03): tạo mã OTP, kiểm tra mã, đổi mật khẩu |
| `service/OtpSender.java` | Gửi mã OTP: email cho nhân viên và người nhà; người cao tuổi dùng SMS (chưa nối, hiện chỉ ghi vào log) |
| `entity/PasswordResetToken.java`, `repository/PasswordResetTokenRepository.java` | Bảng `PasswordResetToken`: mã (dạng băm), hạn dùng, đã dùng chưa, số lần nhập sai |
| `service/AuditLogService.java` | Ghi nhật ký `LOGIN`, `LOGIN_FAILED`, `LOGOUT`, `PASSWORD_RESET_REQUEST`, `PASSWORD_RESET`, `PASSWORD_RESET_FAILED` |
| `exception/ErrorCode.java`, `GlobalExceptionHandler.java` | Trả lỗi dạng `{"code": "...", "message": "..."}` |

Web, trong `web/src/`:

| File | Làm gì |
|---|---|
| `guest/LoginPage.tsx` | Màn đăng nhập (mock-up `Web_DangNhap`) |
| `guest/ForgotPasswordPage.tsx` | Màn quên mật khẩu 2 bước: xin mã, rồi nhập mã và mật khẩu mới |
| `api/client.ts`, `api/auth.ts` | Gọi back end, tự gắn token, lưu token trong trình duyệt |
| `app/AuthProvider.tsx`, `app/auth-context.ts` | Giữ thông tin "ai đang đăng nhập"; kiểm tra token đã lưu lúc mở trang |
| `app/RequireRole.tsx` | Chặn vào trang sai vai trò |
| `app/menus.ts` | Menu và trang chủ của từng vai trò web |
| `app/router.tsx`, `app/layouts/WebLayout.tsx` | Các đường dẫn và khung sidebar |
| `i18n/` | Chữ tiếng Việt và tiếng Anh, gồm cả thông báo lỗi |

## 2. Vai trò và nền tảng

| Vai trò | Nền tảng |
|---|---|
| Administrator, Staff, Doctor | Web |
| Elderly, Family Member, Nurse, Caregiver | Mobile |

Yêu cầu đăng nhập có kèm `platform` (`WEB` hoặc `MOBILE`). Tài khoản chỉ đăng nhập được trên nền tảng của vai trò mình. Vai trò được đặt khi tạo tài khoản và không bao giờ đổi (BR-03).

## 3. Đăng nhập (UC-01)

1. Người dùng nhập số điện thoại hoặc email và mật khẩu. Web gọi `POST /api/auth/login` với `{identifier, password, platform}`.
2. `SecurityConfig` cho phép URL này đi qua mà không cần token.
3. `AuthService` kiểm tra **theo thứ tự**:
   1. **Tài khoản.** Có chữ `@` thì là email (không phân biệt hoa thường), ngược lại là số điện thoại (bỏ khoảng trắng, dấu chấm, gạch ngang, ngoặc). Email là duy nhất (có thể để trống), nên một email chỉ thuộc một tài khoản.
   2. **Mật khẩu.** So với mã băm BCrypt trong `User.password_hash`. Khi tài khoản không tồn tại, hệ thống vẫn so với một mã băm giả, để thời gian phản hồi bằng nhau.
   3. **Trạng thái.** Phải là `Active`; `Locked` trả `ACCOUNT_LOCKED`.
   4. **Nền tảng.** Phải khớp vai trò, nếu không trả `WRONG_PLATFORM`.
4. Qua hết thì `JwtService` tạo token và `AuditLogService` ghi `LOGIN`.
5. Kết quả trả về `{token, expiresAt, user}`. Web lưu token và mở trang chủ của vai trò.

Trạng thái khóa và nền tảng chỉ được báo cho người **đã đúng mật khẩu**, nên không ai dò được tài khoản nào đang bị khóa bằng cách đoán.

| Kết quả | HTTP | `code` |
|---|---|---|
| Sai tài khoản hoặc mật khẩu | 401 | `INVALID_CREDENTIALS` |
| Tài khoản bị khóa | 403 | `ACCOUNT_LOCKED` |
| Vai trò không được dùng nền tảng này | 403 | `WRONG_PLATFORM` |
| Bỏ trống ô hoặc JSON sai | 400 | `VALIDATION_ERROR` |

## 4. Phân quyền ở các yêu cầu sau đó

Web gắn dòng `Authorization: Bearer <token>` vào mọi lời gọi. `JwtAuthenticationFilter` sẽ:

1. Kiểm tra chữ ký và hạn của token, lấy ra id người dùng.
2. **Đọc lại tài khoản từ database** và kiểm tra còn `Active`. Vì vậy tài khoản bị khóa mất quyền ngay, không phải chờ token hết hạn.
3. Gắn quyền `ROLE_<VAI_TRÒ>` cho yêu cầu (ví dụ `ROLE_DOCTOR`). Vai trò lấy **từ database**, không lấy từ nội dung token.

Sau đó `SecurityConfig` áp quy tắc theo đầu URL:

| URL | Ai được vào |
|---|---|
| `POST /api/auth/login`, `/actuator/health`, `/error`, `OPTIONS` | Mọi người |
| `/api/admin/**` | Chỉ Administrator |
| `/api/staff/**` | Chỉ Staff |
| `/api/doctor/**` | Chỉ Doctor |
| Mọi URL khác | Bất kỳ ai đã đăng nhập |

Không có token, hoặc token hết hạn hay sai: `401 UNAUTHENTICATED`. Đã đăng nhập nhưng sai vai trò: `403 FORBIDDEN`.

Trong controller, lấy người dùng hiện tại bằng:

```java
@GetMapping("/something")
public Foo something(@AuthenticationPrincipal AuthenticatedUser user) {
    // user.userId(), user.role()
}
```

Khi thêm API dành cho một vai trò, hãy đặt dưới đầu URL của vai trò đó (ví dụ `/api/doctor/patients`) là được bảo vệ tự động. Với quy tắc chi tiết hơn vai trò (ví dụ "chỉ bác sĩ phụ trách bệnh nhân này"), hãy kiểm tra trong service rồi ném `ApiException(ErrorCode.FORBIDDEN)`.

## 5. Phía web

Web kiểm tra vai trò chỉ để thuận tiện cho người dùng; back end mới là nơi bảo vệ dữ liệu thật.

- `AuthProvider` kiểm tra token đã lưu bằng `GET /api/auth/me` khi mở trang. Chỉ tài khoản vai trò web; vai trò mobile bị đăng xuất.
- `RequireRole` đưa khách về `/login`, và đưa người dùng sai vai trò về trang chủ của vai trò mình.
- `menus.ts` giữ menu sidebar và trang chủ của từng vai trò web: Doctor `/doctor/patients`, Staff `/staff/check-in`, Administrator `/admin/accounts`.
- Khi bất kỳ lời gọi nào sau đó nhận `401` (token hết hạn, tài khoản bị khóa), web xóa phiên đăng nhập và quay về trang đăng nhập.
- Nội dung thông báo lỗi nằm trong `i18n/vi.ts` và `i18n/en.ts`, dưới khóa `error.<code>`.

## 6. Đăng xuất (UC-02)

`POST /api/auth/logout` chỉ ghi `LOGOUT` vào nhật ký. Web xóa token. Token **không** bị hủy ở máy chủ: vẫn dùng được tới khi hết hạn, trừ việc tài khoản bị khóa thì bị từ chối ngay (mục 4).

## 7. Cấu hình (biến môi trường)

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `ECARE_JWT_SECRET` | Khóa ký token, ít nhất 32 ký tự, bí mật | để trống: mỗi lần khởi động tạo khóa ngẫu nhiên, nên khởi động lại là mọi người phải đăng nhập lại |
| `ECARE_JWT_EXPIRATION_MINUTES` | Thời gian đăng nhập có hiệu lực | `480` (8 giờ) |
| `ECARE_CORS_ORIGINS` | Địa chỉ web được phép gọi API (ngăn cách bằng dấu phẩy) | `http://localhost:5173` |
| `ECARE_MAIL_HOST` | Máy chủ gửi email (Gmail: `smtp.gmail.com`) | để trống: không gửi email, mã OTP chỉ được ghi vào log của back end (dùng khi phát triển) |
| `ECARE_MAIL_PORT` | Cổng SMTP | `587` |
| `ECARE_MAIL_USERNAME`, `ECARE_MAIL_PASSWORD` | Tài khoản gửi và mật khẩu (Gmail: dùng "mật khẩu ứng dụng", bí mật) | để trống |
| `ECARE_MAIL_FROM` | Địa chỉ người gửi hiện trong email (Gmail: trùng tài khoản gửi) | để trống |

## 8. Nhật ký hệ thống (AuditLog)

| `action_type` | Khi nào |
|---|---|
| `LOGIN` | Đăng nhập thành công |
| `LOGIN_FAILED` | Sai mật khẩu, tài khoản bị khóa hoặc sai nền tảng, **chỉ với tài khoản có thật** (cột `AuditLog.actor_user_id` bắt buộc là một người dùng đang tồn tại, nên lần đăng nhập với tài khoản không tồn tại không được ghi) |
| `LOGOUT` | Đăng xuất |

## 9. Tài khoản mẫu

Migration `V4` thêm mỗi vai trò một tài khoản để phát triển, danh sách nằm trong [SETUP.md](SETUP.md). Repository là public, nên phải đổi hoặc khóa các tài khoản này trước khi dùng thật.

## 10. Quên mật khẩu bằng mã OTP (UC-03)

Hai bước, đều **không cần đăng nhập**:

1. **Xin mã:** `POST /api/v1/auth/forgot-password` với `{identifier}` (số điện thoại hoặc email).
   - Lúc nào cũng trả cùng một câu "nếu tài khoản tồn tại, mã đã được gửi", để không ai dò được tài khoản nào có thật.
   - Tài khoản có thật và đang `Active`: tạo mã 6 chữ số ngẫu nhiên, lưu **bản băm BCrypt** vào `PasswordResetToken.token_code` (không lưu mã gốc), hạn 10 phút, rồi gửi.
   - Kênh gửi theo vai trò: **nhân viên và người nhà gửi qua email**; **người cao tuổi gửi SMS** (SMS thật chưa nối, hiện mã chỉ được ghi vào log back end).
   - Muốn gửi lại phải chờ 60 giây. Mã mới thay mã cũ.
2. **Đổi mật khẩu:** `POST /api/v1/auth/reset-password` với `{identifier, otp, newPassword}`.
   - Mật khẩu mới phải đúng BR-22 (ít nhất 8 ký tự, có chữ hoa, số, ký tự đặc biệt).
   - Mã sai, hết hạn, đã dùng hay tài khoản không có đều trả cùng một lỗi `INVALID_OTP` (400).
   - Mỗi mã chỉ được nhập sai tối đa 5 lần (cột `failed_attempts`, migration V6), sau đó mã bị vô hiệu dù nhập đúng.
   - Đúng thì lưu mật khẩu mới, đánh dấu mã đã dùng.

Thông số (mã 6 số, 10 phút, 5 lần sai, 60 giây) là hằng số trong `PasswordResetService.java`.

**Chạy thử khi chưa có email:** để trống `ECARE_MAIL_HOST`, bấm "Quên mật khẩu" rồi tìm trong log của back end dòng `Reset code for user ... DEV ONLY, code: 123456`. Đây chỉ dùng khi phát triển: ở bản chạy thật, mã không được hiện trong log.

**Lưu ý:** token đăng nhập đã cấp trước khi đổi mật khẩu vẫn dùng được đến khi hết hạn (hệ thống chưa có cách thu hồi token). Tài khoản nhân viên và người nhà cần có email thì mới nhận được mã.

## 11. Chưa làm

- Gửi SMS thật cho người cao tuổi (UC-03) và đổi mật khẩu khi đã đăng nhập (UC-04).
- Màn tạo tài khoản (UC-06, UC-64) và đăng ký (UC-08) phải bắt buộc nhập email với nhân viên và người nhà, vì mã OTP gửi qua email.
- Làm mới token (refresh) và hủy token ở máy chủ.
- Các màn hình quản lý tài khoản (UC-06, UC-64) và màn nhật ký hệ thống (UC-51).
- Đăng nhập trên mobile (API đã nhận `platform: MOBILE`).
