import { Link } from "react-router-dom";
import { ADDRESS, HOURS_LABEL, PHONE, PHONE_TEL } from "../data/cafe.js";
import { CallScene, JourneyScene, OrderScene, PickupScene, PrivacyScene } from "../components/common/PolicyScenes.jsx";
import Icon from "../components/common/Icon.jsx";
import SectionIndex from "../components/layout/SectionIndex.jsx";
import { creditOf, STOCK_PHOTOS } from "../data/stockPhotos.js";

const STOCK_SOURCES = [...new Set(Object.values(STOCK_PHOTOS).map(({ source }) => source))].join(", ");

// Giữ "07:00 – 22:00" trên cùng một dòng khi đứng trong tiêu đề.
const HOURS_TOGETHER = HOURS_LABEL.replace(" – ", "\u00a0–\u2060\u00a0");

const policies = [
  {
    id: "dat-mon",
    label: "Đặt món",
    Scene: OrderScene,
    title: `Web nhận đơn ${HOURS_TOGETHER} mỗi ngày.`,
    paragraphs: [
      "Chọn món, chọn mang đi hoặc dùng tại quán, để lại tên và số điện thoại rồi gửi đơn. Bạn không cần tạo tài khoản.",
      "Nếu cần hỏi lại, quán gọi theo số bạn để lại.",
    ],
    note: "Chiếc điện thoại này đặt được thật: gửi đơn là quán nhận được ngay.",
  },
  {
    id: "nhan-mon",
    label: "Nhận món và trả tiền",
    Scene: PickupScene,
    title: "Nhận và trả tiền tại quán.",
    paragraphs: [
      `Bạn ghé ${ADDRESS}, đọc mã đơn ở quầy, trả tiền và nhận món. Web chưa có giao tận nơi và chưa thanh toán trực tuyến.`,
      `Có món chưa đúng đơn, bạn báo ngay tại quầy. Cần đổi hay huỷ đơn trước khi tới, bạn gọi ${PHONE}.`,
    ],
  },
  {
    id: "thong-tin-cua-ban",
    label: "Thông tin của bạn",
    Scene: PrivacyScene,
    title: "Tên và số điện thoại chỉ dùng cho đơn của bạn.",
    paragraphs: [
      "Quán dùng tên và số điện thoại để chuẩn bị đơn và liên hệ khi cần. Chỉ người của quán xem được trong trang quản trị.",
      "Web đếm khách mới và khách quay lại bằng một mã ngẫu nhiên lưu trong trình duyệt của bạn, giữ 180 ngày. Nếu bạn đăng nhập, quán biết tài khoản của bạn đã ghé mấy ngày và xem bao nhiêu trang, nhưng không biết là trang nào. Web không lưu địa chỉ IP. Bật “Không theo dõi” trong trình duyệt thì web không gắn mã này.",
    ],
  },
];

export default function ShopPoliciesPage() {
  return (
    <>
      <section className="policy-hero" id="chinh-sach" data-section-label="Đặt và nhận món" aria-labelledby="policy-heading">
        <div className="container policy-row">
          <div>
            <h1 id="policy-heading">Cách đặt món và nhận tại quán</h1>
            <p>Đặt trên web, ghé quán nhận, trả tiền tại quầy.</p>
</div>
          <JourneyScene />
        </div>
      </section>
      <SectionIndex isBar label="Các mục trong trang" groups={[...policies.map(({ id, label }) => ({ id, name: label })), { id: "ho-tro-dat-hang", name: "Cần hỏi quán" }, { id: "nguon-anh", name: "Nguồn ảnh" }]} />
      {policies.map(({ id, label, title, paragraphs, note, Scene }, index) => (
        <section className={`policy-section${index % 2 ? " is-tinted" : ""}`} id={id} data-section-label={label} key={id} aria-labelledby={`${id}-heading`}>
          <div className={`container policy-row${index % 2 ? " is-flipped" : ""}`}>
            <div>
              <h2 id={`${id}-heading`}>{title}</h2>
              {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              {note && <p className="policy-note"><Icon name="check" />{note}</p>}
            </div>
            <Scene />
          </div>
        </section>
      ))}
      <section className="policy-section is-tinted" id="ho-tro-dat-hang" data-section-label="Cần hỏi quán" aria-labelledby="policy-contact-heading">
        <div className="container policy-row is-flipped">
          <div>
            <h2 id="policy-contact-heading">Cần hỏi thêm, gọi cho quán.</h2>
            <p>{`Quán nghe máy trong giờ mở cửa, ${HOURS_TOGETHER}.`}</p>
            <div className="hero-448-actions">
              <a className="button" href={`tel:${PHONE_TEL}`}><Icon name="phone" />Gọi {PHONE}</a>
              <Link className="button button-outline" to="/visit"><Icon name="pin" />Xem đường đến quán</Link>
            </div>
          </div>
          <CallScene />
        </div>
      </section>
      <section className="photo-credits" id="nguon-anh" aria-labelledby="nguon-anh-heading">
        <div className="container">
          <h2 id="nguon-anh-heading">Nguồn ảnh minh hoạ</h2>
          <p>
            Ảnh trong quán chụp tại Cafe 448. Ảnh đồ uống và ảnh bìa bài viết dưới đây lấy từ {STOCK_SOURCES}, cảm ơn các tác giả.
            Ly thật ở quán có thể khác ảnh đôi chút.
          </p>
          <ul>
            {Object.values(STOCK_PHOTOS).map((photo) => (
              <li key={photo.key}>{photo.alt.replace("Ảnh minh hoạ ", "")}: <a href={photo.link} target="_blank" rel="noopener noreferrer">{creditOf(photo)}</a></li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
