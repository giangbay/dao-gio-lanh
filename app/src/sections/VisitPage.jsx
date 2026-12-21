import { Link } from "react-router-dom";
import { ADDRESS, CAFE, FACEBOOK_URL, HOURS_LABEL, MAPS_URL, PHONE, PHONE_TEL, STREET } from "../cafe.js";
import { Photo } from "../components/Photo.jsx";
import { PHOTOS } from "../photos.js";

const VISIT_PHOTOS = [
  { photo: PHOTOS.sign, caption: "Tìm biển gỗ Café 448, cạnh biển số nhà 448 Tây Sơn" },
  { photo: PHOTOS.floorOne, caption: "Vào cửa là tầng 1, quầy bar ở phía trong" },
  { photo: PHOTOS.floorTwo, caption: "Lên tầng 2 để ngồi sofa, bàn dài hoặc ra ban công" },
];

const FAQ = [
  { question: "Quán mở cửa lúc mấy giờ?", answer: `Cafe 448 mở cửa ${HOURS_LABEL} mỗi ngày tại ${ADDRESS}.` },
  { question: "Đặt món trên web thì nhận ở đâu?", answer: "Bạn nhận và trả tiền tại quán. Hiện web chưa có giao tận nơi và chưa thanh toán trực tuyến." },
  { question: "Tầng nào có chỗ cho nhóm?", answer: "Tầng 2 có sofa và bàn dài cho nhóm. Tầng 1 là quầy bar và bàn cao." },
  { question: "Cần hỏi nhanh thì liên hệ thế nào?", answer: `Gọi ${PHONE} hoặc nhắn quán qua Facebook.` },
];

export default function VisitPage() {
  return (
    <>
      <section className="visit" id="ghe-choi" data-section-label="Ghé chơi">
        <div className="visit-grid container">
          <div className="visit-copy">
            <span className="eyebrow">Ghé quán</span>
            <h1>{`Cafe 448 ở số ${STREET}.`}</h1>
            <p>
              {`Quán ở phố Tây Sơn, quận ${CAFE.address.district}, ${CAFE.address.city}. Buổi tối bạn sẽ thấy biển gỗ sáng đèn và dây đèn vàng trước cửa.`}
            </p>
            <a
              className="button"
              href={MAPS_URL}
              target="_blank"
              rel="noreferrer"
            >
              Xem đường đến quán <span aria-hidden="true">↗</span>
            </a>
          </div>
          <div className="visit-info">
            <div className="visit-details">
              <div className="detail">
                <span className="detail-icon" aria-hidden="true">⌖</span>
                <div><strong>Địa chỉ</strong><span>{STREET}</span><span>{`${CAFE.address.district}, ${CAFE.address.city}`}</span></div>
              </div>
              <div className="detail">
                <span className="detail-icon" aria-hidden="true">◷</span>
                <div><strong>Giờ mở cửa</strong><span>{`Mỗi ngày · ${HOURS_LABEL}`}</span></div>
              </div>
              <div className="detail">
                <span className="detail-icon" aria-hidden="true">✆</span>
                <div><strong>Gọi cho quán</strong><a href={`tel:${PHONE_TEL}`}>{PHONE}</a></div>
              </div>
              <div className="detail">
                <span className="detail-icon" aria-hidden="true">♡</span>
                <div><strong>Nhắn cho quán</strong><a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">Facebook Cafe 448</a><Link to="/gop-y">Gửi góp ý</Link></div>
              </div>
            </div>
            <iframe
              className="visit-map"
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3724.7302975413368!2d105.81749967408538!3d21.003445580639546!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3135ad6bac255e3b%3A0xe3d95a386e62264d!2sCafe%20448!5e0!3m2!1svi!2s!4v1795255518413!5m2!1svi!2s"
              title="Bản đồ Cafe 448 trên Google Maps"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        </div>
      </section>
      <section className="visit-photos-section" aria-label="Hình ảnh quanh quán">
        <div className="container">
          <div className="visit-photos">
            {VISIT_PHOTOS.map((item) => (
              <figure key={item.photo.key}>
                <Photo photo={item.photo} sizes="(max-width: 760px) 100vw, 33vw" width={800} />
                <figcaption>{item.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
      <section
        className="visit-pickup-section"
        id="nhan-don-tai-quan"
        data-section-label="Đặt trước, ghé nhận"
        aria-labelledby="visit-pickup-heading"
      >
        <div className="container">
          <header className="visit-secondary-heading">
            <span className="eyebrow">Đặt trước · Ghé nhận</span>
            <h2 id="visit-pickup-heading">Đặt trên web, ghé là lấy.</h2>
            <p>{`Web nhận đơn trong giờ mở cửa, ${HOURS_LABEL} mỗi ngày.`}</p>
          </header>
          <div className="visit-pickup-steps">
            <article><span>01</span><h3>Chọn món</h3><p>Thêm món vào giỏ, chọn mang đi hoặc dùng tại quán.</p></article>
            <article><span>02</span><h3>Gửi thông tin</h3><p>Để lại tên và số điện thoại. Quán thấy đơn ngay khi bạn gửi.</p></article>
            <article><span>03</span><h3>Ghé nhận</h3><p>Đọc mã đơn ở quầy, trả tiền và nhận món.</p></article>
          </div>
          <Link className="text-link" to="/chinh-sach">Đọc thêm về đặt và nhận món →</Link>
        </div>
      </section>
      <section
        className="visit-faq-section"
        id="cau-hoi-ghe-quan"
        data-section-label="Câu hỏi thường gặp"
        aria-labelledby="visit-faq-heading"
      >
        <div className="visit-faq-layout container">
          <div>
            <span className="eyebrow">Trước khi ghé</span>
            <h2 id="visit-faq-heading">Câu hỏi thường gặp.</h2>
          </div>
          <div className="visit-faq-list">
            {FAQ.map((item) => (
              <details key={item.question}>
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
