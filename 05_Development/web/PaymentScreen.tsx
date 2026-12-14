import { useState } from "react";

const qrSize = 29;

function isFinderCell(x: number, y: number, left: number, top: number) {
  const localX = x - left;
  const localY = y - top;

  if (localX < 0 || localX > 6 || localY < 0 || localY > 6) {
    return false;
  }

  return (
    localX === 0 ||
    localX === 6 ||
    localY === 0 ||
    localY === 6 ||
    (localX >= 2 && localX <= 4 && localY >= 2 && localY <= 4)
  );
}

function isInFinderArea(x: number, y: number, left: number, top: number) {
  return x >= left - 1 && x <= left + 7 && y >= top - 1 && y <= top + 7;
}

const qrCells = Array.from({ length: qrSize * qrSize }, (_, index) => {
  const x = index % qrSize;
  const y = Math.floor(index / qrSize);
  const finderPositions = [
    [0, 0],
    [qrSize - 7, 0],
    [0, qrSize - 7],
  ];

  for (const [left, top] of finderPositions) {
    if (isFinderCell(x, y, left, top)) {
      return { x, y };
    }

    if (isInFinderArea(x, y, left, top)) {
      return null;
    }
  }

  const seed = (x * 17 + y * 31 + x * y * 7) % 13;
  return seed < 6 ? { x, y } : null;
}).filter((cell): cell is { x: number; y: number } => cell !== null);

const styles = `
  * { box-sizing: border-box; }
  .payment-page {
    min-height: 100vh;
    padding: 28px 20px 56px;
    background: #f4f7f5;
    color: #18332c;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }
  .payment-shell { width: min(100%, 1040px); margin: 0 auto; }
  .payment-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 36px;
  }
  .brand { display: flex; align-items: center; gap: 11px; font-size: 19px; font-weight: 750; letter-spacing: -0.4px; }
  .brand-mark {
    display: grid;
    width: 38px;
    height: 38px;
    place-items: center;
    border-radius: 12px;
    background: #dff3e9;
    color: #18845d;
    font-size: 21px;
  }
  .secure-label { color: #71817b; font-size: 13px; }
  .payment-heading { margin: 0 0 8px; font-size: clamp(26px, 4vw, 34px); letter-spacing: -1px; }
  .payment-subtitle { margin: 0 0 26px; color: #71817b; font-size: 15px; }
  .payment-grid { display: grid; grid-template-columns: minmax(0, 1fr) 370px; gap: 22px; align-items: start; }
  .payment-card {
    border: 1px solid #e6ece8;
    border-radius: 20px;
    background: #fff;
    box-shadow: 0 10px 30px rgb(21 54 42 / 5%);
  }
  .summary-card { padding: 26px; }
  .card-title { margin: 0; font-size: 17px; font-weight: 700; }
  .appointment { display: flex; gap: 15px; padding: 23px 0; border-bottom: 1px solid #edf1ee; }
  .appointment-icon {
    display: grid;
    flex: 0 0 48px;
    height: 48px;
    place-items: center;
    border-radius: 14px;
    background: #edf8f2;
    font-size: 22px;
  }
  .appointment-name { margin: 1px 0 6px; font-weight: 700; }
  .appointment-meta { margin: 0; color: #71817b; font-size: 13px; line-height: 1.7; }
  .detail-row { display: flex; justify-content: space-between; gap: 16px; padding: 15px 0 0; color: #71817b; font-size: 14px; }
  .detail-value { color: #294239; font-weight: 600; text-align: right; }
  .total-row { display: flex; justify-content: space-between; align-items: center; margin-top: 21px; padding-top: 18px; border-top: 1px solid #edf1ee; }
  .total-label { font-weight: 700; }
  .total-amount { color: #16835c; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
  .qr-card { padding: 25px 24px 23px; text-align: center; }
  .qr-instruction { margin: 10px 0 17px; color: #71817b; font-size: 13px; line-height: 1.6; }
  .qr-frame {
    display: inline-flex;
    padding: 14px;
    border: 1px solid #e8eeea;
    border-radius: 16px;
    background: #fff;
  }
  .qr-image { display: block; width: 208px; height: 208px; shape-rendering: crispEdges; }
  .demo-note { margin: 17px 0 0; padding: 10px 12px; border-radius: 10px; background: #fff8e9; color: #8a641c; font-size: 12px; line-height: 1.5; }
  .payment-status { margin: 14px 0 0; color: #18845d; font-size: 13px; font-weight: 700; }
  .confirm-button {
    width: 100%;
    margin-top: 18px;
    padding: 13px 16px;
    border: 0;
    border-radius: 12px;
    background: #18845d;
    color: #fff;
    cursor: pointer;
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    transition: background 150ms ease, transform 150ms ease;
  }
  .confirm-button:hover { background: #126d4c; }
  .confirm-button:active { transform: translateY(1px); }
  .confirm-button:focus-visible { outline: 3px solid #9ed9bd; outline-offset: 3px; }
  @media (max-width: 760px) {
    .payment-page { padding: 20px 15px 36px; }
    .payment-header { margin-bottom: 28px; }
    .payment-grid { grid-template-columns: 1fr; }
    .qr-card { grid-row: 1; }
    .qr-image { width: 190px; height: 190px; }
  }
  @media (max-width: 420px) {
    .summary-card, .qr-card { padding: 21px 18px; }
    .secure-label { font-size: 11px; }
  }
`;

export default function PaymentScreen() {
  const [isConfirmed, setIsConfirmed] = useState(false);

  return (
    <main className="payment-page">
      <style>{styles}</style>
      <div className="payment-shell">
        <header className="payment-header">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">+</span>
            <span>E-Care</span>
          </div>
          <span className="secure-label">Thanh toán an toàn · Bản demo</span>
        </header>

        <h1 className="payment-heading">Thanh toán lịch hẹn</h1>
        <p className="payment-subtitle">Quét mã QR bên dưới để hoàn tất thanh toán dịch vụ.</p>

        <div className="payment-grid">
          <section className="payment-card summary-card" aria-labelledby="appointment-title">
            <h2 className="card-title" id="appointment-title">Thông tin lịch hẹn</h2>
            <div className="appointment">
              <span className="appointment-icon" aria-hidden="true">🩺</span>
              <div>
                <p className="appointment-name">Khám sức khỏe định kỳ</p>
                <p className="appointment-meta">Bác sĩ Nguyễn Minh An</p>
                <p className="appointment-meta">09:00, Thứ Hai · 15/12/2026</p>
              </div>
            </div>
            <div className="detail-row">
              <span>Mã lịch hẹn</span>
              <span className="detail-value">EC-2026-00128</span>
            </div>
            <div className="detail-row">
              <span>Người bệnh</span>
              <span className="detail-value">Nguyễn Văn Bình</span>
            </div>
            <div className="total-row">
              <span className="total-label">Tổng thanh toán</span>
              <span className="total-amount">250.000đ</span>
            </div>
          </section>

          <section className="payment-card qr-card" aria-labelledby="qr-title">
            <h2 className="card-title" id="qr-title">Quét mã QR để thanh toán</h2>
            <p className="qr-instruction">Mở ứng dụng ngân hàng hoặc ví điện tử<br />và quét mã để tiếp tục.</p>
            <div className="qr-frame">
              <svg
                className="qr-image"
                viewBox={`0 0 ${qrSize} ${qrSize}`}
                role="img"
                aria-label="Mã QR minh họa cho giao diện thanh toán demo"
              >
                <rect width={qrSize} height={qrSize} fill="#fff" />
                {qrCells.map(({ x, y }) => (
                  <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#18332c" />
                ))}
              </svg>
            </div>
            <p className="demo-note">Mã QR minh họa — không dùng để chuyển tiền thật.</p>
            {isConfirmed && <p className="payment-status" role="status">Đã ghi nhận thanh toán demo.</p>}
            <button
              className="confirm-button"
              type="button"
              onClick={() => setIsConfirmed(true)}
            >
              {isConfirmed ? "Đã xác nhận demo" : "Tôi đã thanh toán"}
            </button>
          </section>
        </div>
      </div>
    </main>
  );
}
