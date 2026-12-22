import { Link } from "react-router-dom";
import { ADDRESS, HOURS_LABEL, PHONE, PHONE_TEL } from "../cafe.js";
import { STOCK_PHOTOS } from "../stockPhotos.js";

const policies = [
  {
    id: "dat-mon",
    label: "Đặt món",
    title: `Web nhận đơn ${HOURS_LABEL} mỗi ngày.`,
    paragraphs: [
      "Chọn món, chọn mang đi hoặc dùng tại quán, để lại tên và số điện thoại rồi gửi đơn. Bạn không cần tạo tài khoản.",
      "Quán thấy đơn ngay khi bạn gửi. Nếu cần hỏi lại, quán gọi theo số bạn để lại.",
    ],
  },
  {
    id: "nhan-mon",
    label: "Nhận món và trả tiền",
    title: "Nhận và trả tiền tại quán.",
    paragraphs: [
      `Bạn ghé ${ADDRESS}, đọc mã đơn ở quầy, trả tiền và nhận món. Web chưa có giao tận nơi và chưa thanh toán trực tuyến.`,
      `Có món chưa đúng đơn, bạn báo ngay tại quầy. Cần đổi hay huỷ đơn trước khi tới, bạn gọi ${PHONE}.`,
    ],
  },
  {
    id: "thong-tin-cua-ban",
    label: "Thông tin của bạn",
    title: "Tên và số điện thoại chỉ dùng cho đơn của bạn.",
    paragraphs: [
      "Quán dùng tên và số điện thoại để chuẩn bị đơn và liên hệ khi cần. Chỉ người của quán xem được trong trang quản trị.",
    ],
  },
];

export default function ShopPoliciesPage() {
  return (
    <>
      <section className="policy-hero" id="chinh-sach" data-section-label="Đặt và nhận món" aria-labelledby="policy-heading">
        <div className="container">
          <span className="eyebrow">Cafe 448</span>
          <h1 id="policy-heading">Cách đặt món và nhận tại quán</h1>
          <p>Đặt trên web, ghé quán nhận, trả tiền tại quầy.</p>
        </div>
      </section>
      {policies.map((policy, index) => (
        <section
          className={`policy-section${index % 2 ? " is-tinted" : ""}`}
          id={policy.id}
          data-section-label={policy.label}
          key={policy.id}
          aria-labelledby={`${policy.id}-heading`}
        >
          <div className="policy-section-inner container">
            <div>
              <span className="eyebrow">{policy.label}</span>
              <h2 id={`${policy.id}-heading`}>{policy.title}</h2>
              {policy.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </div>
        </section>
      ))}
      <section className="policy-contact-section" id="ho-tro-dat-hang" data-section-label="Cần hỏi quán" aria-labelledby="policy-contact-heading">
        <div className="container">
          <span className="eyebrow">Cần hỏi thêm</span>
          <h2 id="policy-contact-heading">Gọi cho quán.</h2>
          <p>{`Quán nghe máy trong giờ mở cửa, ${HOURS_LABEL}.`}</p>
          <div className="policy-contact-actions">
            <a className="button" href={`tel:${PHONE_TEL}`}>Gọi {PHONE}</a>
            <Link className="text-link" to="/visit">Xem đường đến quán</Link>
          </div>
        </div>
      </section>
      <section className="photo-credits" id="nguon-anh" aria-labelledby="nguon-anh-heading">
        <div className="container">
          <h2 id="nguon-anh-heading">Nguồn ảnh minh hoạ</h2>
          <p>
            Ảnh trong quán chụp tại Cafe 448. Ảnh đồ uống và ảnh bìa bài viết dưới đây lấy từ Unsplash, cảm ơn các tác giả.
            Ly thật ở quán có thể khác ảnh đôi chút.
          </p>
          <ul>
            {Object.values(STOCK_PHOTOS).map(({ key, alt, by, link }) => (
              <li key={key}>{alt.replace("Ảnh minh hoạ ", "")}: <a href={link} target="_blank" rel="noopener noreferrer">{by}</a></li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
