import { Link } from 'react-router-dom'
import { Icon, type IconName } from '../components/Icon'
import '../css/GuestHomePage.css'

interface Service {
  icon: IconName
  tone: string
  title: string
  text: string
}

const SERVICES: Service[] = [
  { icon: 'activity', tone: 'gh-tone-red', title: 'Theo dõi sức khỏe', text: 'Đồng hồ thông minh gửi nhịp tim, SpO₂, huyết áp và nhiệt độ. Hệ thống cảnh báo khi có chỉ số bất thường.' },
  { icon: 'pill', tone: 'gh-tone-amber', title: 'Nhắc uống thuốc', text: 'Lịch uống thuốc theo đơn của bác sĩ, có xác nhận đã uống và theo dõi tuân thủ.' },
  { icon: 'calendar', tone: 'gh-tone-purple', title: 'Đặt lịch khám', text: 'Chọn bác sĩ và khung giờ còn trống. Nhận kết quả khám và ghi chú của bác sĩ trên ứng dụng.' },
  { icon: 'heart', tone: 'gh-tone-teal', title: 'Chăm sóc tại nhà', text: 'Yêu cầu tắm rửa, hỗ trợ ăn uống, đưa đi khám.' },
]

const STEPS: { title: string; text: string }[] = [
  { title: 'Đăng ký tài khoản', text: 'Người cao tuổi hoặc người nhà đăng ký bằng số điện thoại.' },
  { title: 'Liên kết người thân', text: 'Hai bên liên kết bằng số điện thoại và xác nhận với nhau.' },
  { title: 'Sử dụng dịch vụ', text: 'Đặt lịch khám, theo dõi sức khỏe và yêu cầu chăm sóc tại nhà.' },
]

/**
 * Home page of a visitor who is not logged in (mock-up Guest_TrangChu).
 * There is no register button: accounts are created in the mobile app (see CLAUDE.md).
 */
export function GuestHomePage() {

  return (
    <div className="gh">
      <header className="gh-header">
        <div className="gh-brand">
          <span className="gh-brand-icon">
            <Icon name="heart" />
          </span>
          E-Care
        </div>
        <nav className="gh-nav">
          <a href="#dichvu">Dịch vụ</a>
          <a href="#hoatdong">Cách hoạt động</a>
          <a href="#doingu">Đội ngũ</a>
        </nav>
        <Link to="/login" className="gh-btn">
          Đăng nhập
        </Link>
      </header>

      <section className="gh-hero">
        <div className="gh-hero-text">
          <span className="gh-badge">Trung tâm y tế chăm sóc người cao tuổi</span>
          <h1>Chăm sóc người cao tuổi tại nhà, an tâm từ xa</h1>
          <p>E-Care kết nối người cao tuổi, người nhà, bác sĩ và người chăm sóc trên một nền tảng. Theo dõi sức khỏe qua đồng hồ thông minh, nhắc uống thuốc và đặt dịch vụ chăm sóc tại nhà.</p>
          <Link to="/login" className="gh-btn gh-btn--big">
            Đăng nhập
          </Link>
        </div>

        <div className="gh-demo-wrap" aria-hidden="true">
          <div className="gh-card gh-demo">
            <div className="gh-row">
              <div className="gh-person">
                <span className="gh-avatar">NL</span>
                <div>
                  <strong>Bà Nguyễn Thị Lan</strong>
                  <div className="gh-small">Đo lúc 09:12 · đồng hồ</div>
                </div>
              </div>
              <span className="gh-pill gh-pill--green">Bình thường</span>
            </div>
            <div className="gh-metrics">
              <div className="gh-metric gh-metric--red">
                <div className="gh-metric-label">Nhịp tim</div>
                <div className="gh-metric-value">
                  78 <small>bpm</small>
                </div>
              </div>
              <div className="gh-metric gh-metric--teal">
                <div className="gh-metric-label">SpO₂</div>
                <div className="gh-metric-value">
                  97 <small>%</small>
                </div>
              </div>
            </div>
            <div className="gh-divider" />
            <div className="gh-row">
              <div className="gh-person">
                <span className="gh-med-icon">
                  <Icon name="pill" size={19} />
                </span>
                <div>
                  <strong>Amlodipine 5 mg</strong>
                  <div className="gh-small">12:00 · sau ăn trưa</div>
                </div>
              </div>
              <span className="gh-pill gh-pill--amber">Chờ uống</span>
            </div>
          </div>
        </div>
      </section>

      <section id="dichvu" className="gh-section gh-section--soft">
        <h2>Dịch vụ của trung tâm</h2>
        <div className="gh-section-sub">Bốn nhóm chức năng chính, dùng được trên ứng dụng di động.</div>
        <div className="gh-grid4">
          {SERVICES.map((service) => (
            <div key={service.title} className="gh-card gh-service">
              <span className={`gh-service-icon ${service.tone}`}>
                <Icon name={service.icon} size={28} />
              </span>
              <h3>{service.title}</h3>
              <div className="gh-service-text">{service.text}</div>
            </div>
          ))}
        </div>
      </section>

      <section id="hoatdong" className="gh-section">
        <h2>Cách hoạt động</h2>
        <div className="gh-steps">
          {STEPS.map((step, index) => (
            <div key={step.title} className="gh-step">
              <span className="gh-step-no">{index + 1}</span>
              <div>
                <h3>{step.title}</h3>
                <div className="gh-service-text">{step.text}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="doingu" className="gh-section gh-section--soft">
        <h2>Đội ngũ bác sĩ</h2>
        <div className="gh-team">
          <div className="gh-card gh-doctor">
            <span className="gh-avatar gh-avatar--big">BS</span>
            <div>
              <div className="gh-doctor-name">BS. Trần Minh Quân</div>
              <div className="gh-doctor-specialty">Nội tổng quát</div>
            </div>
          </div>
        </div>
      </section>

      <footer className="gh-footer">
        <div className="gh-footer-name">E-Care</div>
        Trung tâm y tế chăm sóc người cao tuổi
      </footer>
    </div>
  )
}
