// Vietnamese texts (default language). Every key must also exist in en.ts.
export const vi = {
  'app.name': 'E-Care',

  'login.heroTitle': 'Quản lý chăm sóc người cao tuổi trên một nền tảng',
  'login.feature.vitals': 'Theo dõi chỉ số sinh tồn và cảnh báo theo ngưỡng',
  'login.feature.orders': 'Y lệnh, đơn thuốc và kế hoạch chăm sóc tập trung',
  'login.feature.roles': 'Phân quyền theo vai trò, có nhật ký hệ thống',
  'login.title': 'Đăng nhập',
  'login.subtitle': 'Dành cho bác sĩ, nhân viên trung tâm và quản trị viên.',
  'login.identifier': 'Email hoặc số điện thoại',
  'login.identifierPlaceholder': 'Nhập email hoặc số điện thoại',
  'login.password': 'Mật khẩu',
  'login.passwordPlaceholder': 'Nhập mật khẩu',
  'login.forgot': 'Quên mật khẩu?',
  'login.submit': 'Đăng nhập',
  'login.submitting': 'Đang đăng nhập…',
  'login.empty': 'Vui lòng nhập email hoặc số điện thoại và mật khẩu.',

  'error.INVALID_CREDENTIALS': 'Email, số điện thoại hoặc mật khẩu không đúng.',
  'error.EMAIL_NOT_UNIQUE': 'Email này dùng cho nhiều tài khoản. Vui lòng đăng nhập bằng số điện thoại.',
  'error.ACCOUNT_LOCKED': 'Tài khoản đã bị khóa. Vui lòng liên hệ trung tâm.',
  'error.WRONG_PLATFORM': 'Tài khoản này dùng trên ứng dụng di động E-Care, không đăng nhập trên web.',
  'error.VALIDATION_ERROR': 'Thông tin chưa hợp lệ, vui lòng kiểm tra lại.',
  'error.NETWORK_ERROR': 'Không kết nối được máy chủ. Vui lòng thử lại sau.',
  'error.UNKNOWN': 'Đã có lỗi xảy ra. Vui lòng thử lại.',

  'common.loading': 'Đang tải…',
  'common.logout': 'Đăng xuất',
  'common.comingSoon': 'Chức năng này đang được phát triển.',
  'common.backToLogin': 'Quay lại đăng nhập',
  'common.profile': 'Hồ sơ cá nhân',

  'role.DOCTOR': 'Bác sĩ',
  'role.STAFF': 'Nhân viên trung tâm',
  'role.ADMINISTRATOR': 'Quản trị hệ thống',
  'role.doctorPrefix': 'BS.',

  'menu.doctor.patients': 'Bệnh nhân',
  'menu.doctor.appointments': 'Lịch khám',
  'menu.doctor.alerts': 'Cảnh báo',
  'menu.doctor.symptomReports': 'Báo cáo triệu chứng',
  'menu.doctor.careOrders': 'Y lệnh chăm sóc',
  'menu.doctor.workSchedule': 'Lịch làm việc',

  'menu.staff.checkIn': 'Check-in bệnh nhân',
  'menu.staff.patients': 'Bệnh nhân',
  'menu.staff.alerts': 'Cảnh báo',
  'menu.staff.caregiverTasks': 'Công việc chăm sóc',
  'menu.staff.devices': 'Thiết bị',
  'menu.staff.doctorSchedules': 'Lịch bác sĩ',
  'menu.staff.reports': 'Báo cáo vận hành',
  'menu.staff.accounts': 'Tài khoản',
  'menu.staff.thresholds': 'Ngưỡng cảnh báo',
  'menu.staff.symptomCatalog': 'Danh mục triệu chứng',
  'menu.staff.taskCatalog': 'Danh mục dịch vụ',

  'menu.admin.accounts': 'Tài khoản',
  'menu.admin.auditLog': 'Nhật ký hệ thống',
  'menu.admin.statistics': 'Thống kê hệ thống',

  'page.doctor.patients.title': 'Danh sách bệnh nhân',
  'page.doctor.patients.subtitle': 'Bệnh nhân bạn phụ trách',
  'page.staff.checkIn.subtitle': 'Xác nhận bệnh nhân đã đến trung tâm',
  'page.admin.accounts.subtitle': 'Quản lý toàn bộ tài khoản hệ thống',
  'page.forgot.title': 'Quên mật khẩu',
} as const

export type MessageKey = keyof typeof vi
