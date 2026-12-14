# Luồng Quên mật khẩu trên mobile (UC-03 Reset Password)

Áp dụng cho các vai trò dùng mobile: Elderly, Family Member, Nurse, Caregiver. Web dùng chung cùng hai API ở backend (`ForgotPasswordPage.tsx`).

Kênh gửi mã (OTP 6 số) theo vai trò:
- **Family Member, Nurse, Caregiver**: gửi **email** (qua SMTP, hiện dùng Brevo).
- **Elderly**: gửi SMS tới số điện thoại. SMS chưa nối, mã chỉ ghi vào log backend.

## 1. Sơ đồ tổng quát

```
Điện thoại (Expo)                                   Backend (Spring Boot)                      DB / Mail
─────────────────                                   ─────────────────────                      ─────────
LoginScreen
  bấm "Quên mật khẩu?"
  └─► ForgotPasswordScreen
        Bước 1: nhập email/SĐT, bấm "Gửi mã"
        └─ requestPasswordReset() ──POST /api/v1/auth/forgot-password──► AuthController.forgotPassword
                                                      └─► PasswordResetService.requestReset
                                                            ├─ AuthService.findAccount ───────► User
                                                            ├─ tạo OTP, lưu BẢN BĂM ──────────► PasswordResetToken
                                                            ├─ AuditLogService (RESET_REQUEST) ► AuditLog
                                                            └─ OtpSender.send ───────────────► Email (Brevo) / log
        ◄────────── 200 OK (luôn như nhau, kể cả khi tài khoản không tồn tại) ───────────────
        Bước 2: nhập mã + mật khẩu mới, bấm "Đổi mật khẩu"
        └─ resetPassword() ─────POST /api/v1/auth/reset-password─────► AuthController.resetPassword
                                                      └─► PasswordResetService.resetPassword
                                                            ├─ kiểm tra mã, hạn, số lần sai ──► PasswordResetToken
                                                            ├─ băm mật khẩu mới, lưu ─────────► User.password_hash
                                                            └─ AuditLogService (PASSWORD_RESET)► AuditLog
        ◄────────── 200 OK / 400 INVALID_OTP ──────────────────────────────────────────────
        Bước 3: thông báo thành công, quay về LoginScreen
```

## 2. Phía mobile (`05_Development/mobile/src`)

| File | Vai trò |
|---|---|
| `auth/LoginScreen.tsx` | Chữ "Quên mật khẩu?" là nút bấm, gọi `navigation.navigate('ForgotPassword')`. |
| `navigation/RootNavigator.tsx` | Khai báo màn `ForgotPassword` trong `GuestStack` (chỉ hiện khi chưa đăng nhập). |
| `auth/ForgotPasswordScreen.tsx` | Màn chính, 3 bước `request` → `reset` → `done`. Giữ state nhập liệu, đếm ngược 60 giây cho nút gửi lại, kiểm tra mật khẩu mới theo BR-22 và hai ô khớp nhau trước khi gọi API. |
| `api/common/auth.ts` | `requestPasswordReset(identifier)` và `resetPassword(identifier, otp, newPassword)`, đều `auth: false` (chưa có token). |
| `api/client.ts` | `apiRequest` gọi `fetch` tới `EXPO_PUBLIC_API_URL`, đọc `ApiResponse`, ném `ApiError(code)` khi lỗi. |
| `components/ErrorBox.tsx`, `components/PrimaryButton.tsx` | Hiển thị lỗi theo mã, nút xanh. |
| `i18n/vi.ts`, `i18n/en.ts` | Chuỗi `forgot.*` và `error.INVALID_OTP`. `errorKey(code)` đổi mã lỗi thành câu tiếng Việt/Anh. |
| `.env` | `EXPO_PUBLIC_API_URL` là địa chỉ backend. Trên điện thoại thật phải là IP LAN của máy tính, không dùng `localhost`. |

Luồng trong `ForgotPasswordScreen`:
1. `sendCode()`: nếu ô trống thì báo `forgot.emptyRequest`. Ngược lại gọi `requestPasswordReset`, thành công thì chuyển sang bước `reset` và đặt `secondsLeft = 60`.
2. `submitReset()`: kiểm tra mã và mật khẩu không trống, mật khẩu đạt `PASSWORD_RULE`, hai ô khớp. Đạt thì gọi `resetPassword`, thành công thì sang bước `done`.
3. Lỗi từ backend (`ApiError.code`) được hiển thị bằng `ErrorBox`. Lỗi kiểm tra tại máy hiển thị bằng chữ đỏ.

## 3. Phía backend (`05_Development/backend/src/main/java/com/ecare/backend`)

| File | Vai trò |
|---|---|
| `config/SecurityConfig.java` | Cho phép không cần token: `POST /api/v1/auth/forgot-password` và `/reset-password`. |
| `controller/AuthController.java` | Hai endpoint, nhận DTO, gọi `PasswordResetService`, lấy IP bằng `ClientIp.of`. Luôn trả thông báo trung tính ở bước 1. |
| `dto/auth/ForgotPasswordRequest.java` | `identifier` (không trống). |
| `dto/auth/ResetPasswordRequest.java` | `identifier`, `otp`, `newPassword` (tối đa 72 ký tự, đúng BR-22, kiểm tra bằng `@Pattern`). |
| `service/PasswordResetService.java` | Logic chính (xem mục 4). |
| `service/AuthService.java` | `findAccount(identifier)`: có `@` thì tìm theo email (không phân biệt hoa thường), ngược lại tìm theo SĐT đã chuẩn hóa. |
| `service/OtpSender.java` | Elderly: ghi log. Vai trò khác: gửi email qua `JavaMailSender`; nếu chưa đặt `ECARE_MAIL_HOST` hoặc tài khoản không có email thì ghi mã vào log (chỉ để phát triển). |
| `entity/PasswordResetToken.java`, `repository/PasswordResetTokenRepository.java` | Bảng `PasswordResetToken`: `token_code` (bản băm của OTP), `expires_at`, `used_at`, `failed_attempts` (migration V6). |
| `repository/UserRepository.java`, `entity/User.java` | Đọc tài khoản, cập nhật `password_hash`. |
| `service/AuditLogService.java` | Ghi `PASSWORD_RESET_REQUEST`, `PASSWORD_RESET`, `PASSWORD_RESET_FAILED`. |
| `exception/ErrorCode.java` | `INVALID_OTP` (HTTP 400). |
| `application.yml` | Cấu hình `spring.mail.*` đọc từ biến môi trường `ECARE_MAIL_*`. |

## 4. Quy tắc xử lý ở `PasswordResetService`

Bước 1 `requestReset`:
- Tài khoản không tồn tại, bị khóa, hoặc vừa xin mã chưa tới 60 giây: **không làm gì** và vẫn trả 200, để người ngoài không biết tài khoản có tồn tại hay không.
- Còn lại: sinh OTP 6 số bằng `SecureRandom`, hết hạn sau 10 phút, **chỉ lưu bản băm BCrypt**. Mã cũ chưa dùng bị vô hiệu. Gửi mã bằng `OtpSender`. Lỗi gửi thư chỉ ghi log, không đổi câu trả lời.

Bước 2 `resetPassword`:
- Mọi lỗi (tài khoản không có, không có mã, mã hết hạn, sai quá 5 lần, mã sai) đều trả cùng một lỗi `INVALID_OTP`.
- Mã sai: tăng `failed_attempts` và ghi audit `PASSWORD_RESET_FAILED` (giữ lại dù có ném lỗi nhờ `noRollbackFor`).
- Mã đúng: lưu mật khẩu mới đã băm, đánh dấu mã đã dùng, ghi audit `PASSWORD_RESET`.

Các giá trị mặc định nằm trong code: hiệu lực 10 phút, tối đa 5 lần sai, gửi lại sau 60 giây.

## 5. Cấu hình để gửi email thật

Backend đọc các biến môi trường (đặt trên máy chạy backend, không ghi vào file):
`ECARE_MAIL_HOST`, `ECARE_MAIL_PORT` (587), `ECARE_MAIL_USERNAME`, `ECARE_MAIL_PASSWORD`, `ECARE_MAIL_FROM`.

Nếu chưa đặt `ECARE_MAIL_HOST`, mã chỉ hiện trong log backend, dòng có chữ `DEV ONLY, code:`. Tài khoản nhận mã phải có email thật.

## 6. Cách thử trên điện thoại

1. Chạy backend (kiểm tra `http://localhost:8080/actuator/health` báo `UP`).
2. Trong `05_Development/mobile/.env` đặt `EXPO_PUBLIC_API_URL=http://<IP LAN máy tính>:8080`.
3. Chạy `npx expo start -c`, quét QR bằng Expo Go. Điện thoại và máy tính cùng Wi-Fi.
4. Đăng nhập màn đầu, bấm "Quên mật khẩu?", nhập email hoặc SĐT của Family Member, nhận mã qua email, đặt mật khẩu mới, đăng nhập lại.
