import { Link } from "react-router-dom";
import { ADDRESS, CAFE, FACEBOOK_URL, HOURS_LABEL, MAPS_URL, PHONE, PHONE_TEL, STREET } from "../data/cafe.js";
import Faq from "../components/common/Faq.jsx";
import Icon from "../components/common/Icon.jsx";
import { Photo } from "../components/common/Photo.jsx";
import { useSite } from "../context/SiteContext.jsx";
import { PHOTOS } from "../photos.js";
import { useTimeOfDay } from "../hooks/useTimeOfDay.js";
import HoursDial from "./house/HoursDial.jsx";
import StringLights from "./house/StringLights.jsx";

const MAP = "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3724.7302975413368!2d105.81749967408538!3d21.003445580639546!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3135ad6bac255e3b%3A0xe3d95a386e62264d!2sCafe%20448!5e0!3m2!1svi!2s!4v1795255518413!5m2!1svi!2s";

const WAY_IN = [
  { photo: PHOTOS.sign, title: "Tìm biển gỗ Café 448", text: "Cạnh biển là biển số nhà xanh, 448 Tây Sơn." },
  { photo: PHOTOS.floorOne, title: "Vào cửa là tầng 1", text: "Quầy bar ở phía trong. Gọi món hoặc nhận đơn đặt trước ở đây." },
  { photo: PHOTOS.floorTwo, title: "Lên tầng 2 để ngồi lại", text: "Có sofa, bàn dài và cửa kính lùa ra ban công." },
];

const TICKETS = [
  { title: "Chọn món", text: "Thêm món vào giỏ, chọn mang đi hoặc dùng tại quán." },
  { title: "Gửi thông tin", text: "Để lại tên và số điện thoại. Quán thấy đơn ngay khi bạn gửi." },
  { title: "Ghé nhận", text: "Đọc mã đơn ở quầy, trả tiền và nhận món." },
];

const FAQ = [
  { question: "Quán mở cửa lúc mấy giờ?", answer: `Cafe 448 mở cửa ${HOURS_LABEL} mỗi ngày tại ${ADDRESS}.` },
  { question: "Đặt món trên web thì nhận ở đâu?", answer: "Bạn nhận và trả tiền tại quán. Hiện web chưa có giao tận nơi và chưa thanh toán trực tuyến." },
  { question: "Tầng nào có chỗ cho nhóm?", answer: "Tầng 2 có sofa và bàn dài cho nhóm. Tầng 1 là quầy bar và bàn cao." },
  { question: "Cần hỏi nhanh thì liên hệ thế nào?", answer: `Gọi ${PHONE} hoặc nhắn quán qua Facebook.` },
];

/** Ghé quán: đứng trước cửa kính. Cánh trái ghi địa chỉ và giờ mở cửa, cánh phải là bản đồ. */
export default function VisitPage() {
  const time = useTimeOfDay();
  const { isKnown, isOpenNow } = useSite();
  return (
    <div className="house" data-time={time} suppressHydrationWarning>
      <section className="doorfront" id="ghe-choi" data-section-label="Ghé chơi" aria-labelledby="visit-heading">
        <div className="container">
          <div className="doorfront-sign">
            <h1 id="visit-heading">{`Cafe 448 ở số ${STREET}`}</h1>
          </div>
          <StringLights />
          <div className="doorfront-door">
            <div className="pane-info">
              <p className="pane-status">{isKnown && <span className={`open-now${isOpenNow ? " is-open" : ""}`}>{isOpenNow ? "Đang mở cửa" : "Đang nghỉ"}</span>}<strong>{HOURS_LABEL}</strong> mỗi ngày</p>
              <HoursDial />
              <dl>
                <div><dt>Địa chỉ</dt><dd>{ADDRESS}</dd></div>
                <div><dt>Gọi cho quán</dt><dd><a href={`tel:${PHONE_TEL}`}>{PHONE}</a></dd></div>
                <div><dt>Nhắn cho quán</dt><dd><a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">Facebook Cafe 448</a> hoặc <Link to="/gop-y">gửi góp ý</Link></dd></div>
              </dl>
              <a className="button" href={MAPS_URL} target="_blank" rel="noreferrer"><Icon name="pin" /> Xem đường đến quán</a>
            </div>
            <div className="pane-map">
              <iframe src={MAP} title="Bản đồ Cafe 448 trên Google Maps" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
            </div>
          </div>
        </div>
      </section>
      <section className="way-in" aria-labelledby="way-in-heading">
        <div className="container">
          <h2 id="way-in-heading">Từ ngoài phố lên tới tầng 2</h2>
          <p>{`Quán ở phố Tây Sơn, quận ${CAFE.address.district}, ${CAFE.address.city}. Buổi tối bạn sẽ thấy biển gỗ sáng đèn và dây đèn vàng trước cửa.`}</p>
          <ol>
            {WAY_IN.map(({ photo, title, text }) => (
              <li key={title}>
                <Photo photo={photo} sizes="(max-width: 760px) 100vw, 380px" width={800} />
                <strong>{title}</strong>
                <span>{text}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="ticket-rail" id="nhan-don-tai-quan" data-section-label="Đặt trước, ghé nhận" aria-labelledby="visit-pickup-heading">
        <div className="container">
          <h2 id="visit-pickup-heading">Đặt trên web, ghé là lấy</h2>
          <p>{`Web nhận đơn trong giờ mở cửa, ${HOURS_LABEL} mỗi ngày.`}</p>
          <ol>
            {TICKETS.map(({ title, text }, index) => (
              <li key={title}><div><b aria-hidden="true">{index + 1}</b><strong>{title}</strong><span>{text}</span></div></li>
            ))}
          </ol>
          <div className="hero-448-actions">
            <Link className="button" to="/menu"><Icon name="cup" /> Xem menu, đặt món</Link>
            <Link className="text-link" to="/chinh-sach">Đọc thêm về đặt và nhận món</Link>
          </div>
        </div>
      </section>
      <section className="ask-counter" id="cau-hoi-ghe-quan" data-section-label="Câu hỏi thường gặp" aria-labelledby="visit-faq-heading">
        <div className="container">
          <h2 id="visit-faq-heading">Hỏi ở quầy trước khi ghé</h2>
          <div className="counter-top"><Faq name="hoi-ghe-quan" items={FAQ.map(({ question, answer }) => [question, answer])} /></div>
        </div>
      </section>
    </div>
  );
}
