import { formatPrice } from "../format.js";
import { PHONE } from "../cafe.js";
import Icon from "./Icon.jsx";
import { StockPhoto } from "./StockPhoto.jsx";

// Hình minh hoạ của trang Cách đặt món. Đơn, tên và số điện thoại trong hình là ví dụ.
const SAMPLE = [["ca-phe-sua-da", "Cà phê nâu", 25000], ["nuoc-cam-tren-tay", "Nước ép cam", 35000]];
const TOTAL = SAMPLE.reduce((sum, [, , price]) => sum + price, 0);

/** Đặt trên web, ghé quán, nhận món: cả hành trình trong một hình. */
export function JourneyScene() {
  return (
    <figure className="scene scene-journey" role="img" aria-label="Ba chặng: đặt trên web, ghé quầy trả tiền, nhận món">
      <div><span><Icon name="bag" /></span><b>Đặt trên web</b></div>
      <i aria-hidden="true" />
      <div className="is-shop"><span className="plate">448</span><b>Ghé quầy, trả tiền</b></div>
      <i aria-hidden="true" />
      <div className="is-cup"><span><Icon name="cup" /></span><b>Nhận món</b></div>
    </figure>
  );
}

/** Màn hình điện thoại lúc gửi đơn. */
export function OrderScene() {
  return (
    <figure className="scene scene-order" role="img" aria-label="Minh hoạ điện thoại đang gửi đơn hai món cho quán">
      <div className="phone">
        <header><span className="plate">448</span><b>Đơn của bạn</b></header>
        {SAMPLE.map(([photo, name, price]) => (
          <p key={photo}><StockPhoto name={photo} sizes="60px" alt="" /><span>{name}<small>{formatPrice(price)}</small></span><b>1</b></p>
        ))}
        <p className="phone-choice"><span>Mang đi</span><span>Dùng tại quán</span></p>
        <p className="phone-total"><span>Tạm tính</span><strong>{formatPrice(TOTAL)}</strong></p>
        <span className="phone-send">Gửi đơn cho quán</span>
      </div>
      <figcaption className="scene-tag"><Icon name="check" />Quán thấy đơn ngay</figcaption>
    </figure>
  );
}

/** Nhận món ở quầy và ba việc cần làm khi tới. */
export function PickupScene() {
  return (
    <figure className="scene scene-photo" role="img" aria-label="Nhận ly ở quầy và ba việc khi tới: đọc mã đơn, trả tiền, nhận món">
      <StockPhoto name="trao-ly-ca-phe" sizes="(max-width: 900px) 100vw, 560px" alt="" />
      <div className="scene-slip">
        <small>Mã đơn của bạn</small>
        <strong>#128</strong>
        <ol><li>Đọc mã đơn ở quầy</li><li>Trả {formatPrice(TOTAL)}</li><li>Nhận món</li></ol>
      </div>
    </figure>
  );
}

/** Ai xem được tên và số điện thoại. */
export function PrivacyScene() {
  return (
    <figure className="scene scene-privacy" role="img" aria-label="Tên và số điện thoại của bạn được khoá, chỉ người của quán mở được">
      <div className="id-card">
        <span className="id-lock"><Icon name="lock" /></span>
        <p><small>Tên</small>Chị Hoa</p>
        <p><small>Số điện thoại</small>09•• ••• 678</p>
      </div>
      <ul>
        <li className="is-yes"><Icon name="check" /><span><b>Người của quán</b>Chuẩn bị đơn, gọi lại khi cần</span></li>
        <li><Icon name="close" /><span><b>Người khác</b>Không xem được</span></li>
      </ul>
    </figure>
  );
}

/** Số gọi quán, viết như biển số nhà. */
export function CallScene() {
  return (
    <figure className="scene scene-photo is-call" role="img" aria-label={`Gọi quán theo số ${PHONE}`}>
      <StockPhoto name="ca-phe-va-dien-thoai" sizes="(max-width: 900px) 100vw, 560px" alt="" />
      <span className="plate">{PHONE}</span>
    </figure>
  );
}
