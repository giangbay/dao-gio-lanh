import { useState } from "react";
import { Link } from "react-router-dom";
import CommentsSection from "./CommentsSection.jsx";
import Cutaway, { ZONES } from "./house/Cutaway.jsx";
import Icon from "../components/common/Icon.jsx";
import { Photo } from "../components/common/Photo.jsx";
import ShopTour from "../components/tour/ShopTour.jsx";
import { PHOTOS } from "../photos.js";
import { useTimeOfDay } from "../hooks/useTimeOfDay.js";

const SEATS = [
  { zone: "bar", title: "Quầy bar chữ U, tầng 1", text: "Có ghế ngồi quầy. Hợp khi bạn đi một mình, ghé nhanh hoặc thích xem pha chế.", photo: PHOTOS.barCorner },
  { zone: "high", title: "Bàn cao, tầng 1", text: "Bàn ghế cao, tường gỗ tối và sàn gỗ sáng, ngay sau cửa kính.", photo: PHOTOS.floorOne },
  { zone: "sofa", title: "Sofa và bàn dài, tầng 2", text: "Đi nhóm bạn, họp nhóm hay muốn ngồi lâu thì lên tầng 2 sẽ thoải mái hơn.", photo: PHOTOS.sofa },
  { zone: "blossom", title: "Cây hoa đào và ban công", text: "Cửa kính lùa mở ra ban công có quầy tựa, nhìn thẳng xuống phố Tây Sơn.", photo: PHOTOS.blossom },
];

/** Không gian: căn nhà cắt dọc, bấm chỗ ngồi nào thì chỗ đó lên đèn và hiện ảnh thật. Bên dưới là mô hình 3D. */
export default function SpacePage() {
  const time = useTimeOfDay();
  const [at, setAt] = useState(0);
  const seat = SEATS[at];
  const [left, top, width, height] = ZONES[seat.zone].box;
  return (
    <div className="house" data-time={time} suppressHydrationWarning>
      <section className="cut-section" id="khong-gian" data-section-label="Không gian" aria-labelledby="space-heading">
        <div className="container">
          <header>
            <h1 id="space-heading">Hai tầng, mỗi tầng một kiểu ngồi</h1>
            <p>Tầng 1 là quầy bar chữ U và bàn cao, ghé nhanh cũng tiện. Tầng 2 có tường gạch, sofa xanh, bàn gỗ và một cây hoa đào trang trí giữa phòng. Đi hết tầng 2 là cửa kính lùa ra ban công.</p>
          </header>
          <div className="cutaway">
            <div className="cutaway-scene" style={{ "--cx": (left + width / 2) / 1200, "--cy": (top + height / 2) / 660 }}>
              <Cutaway chosen={seat.zone} />
              {SEATS.map(({ zone, title }, index) => (
                <button key={zone} type="button" className="seat-dot" style={{ left: `${ZONES[zone].dot[0] / 12}%`, top: `${ZONES[zone].dot[1] / 6.6}%` }} aria-pressed={index === at} aria-label={title} onClick={() => setAt(index)} />
              ))}
            </div>
          </div>
          <div className="seat-panel" id="chon-cho-ngoi">
            <Photo key={seat.zone} photo={seat.photo} sizes="(max-width: 960px) 100vw, 380px" width={800} />
            <h2>Bạn hợp với góc nào?</h2>
            <ul>
              {SEATS.map(({ zone, title, text }, index) => (
                <li key={zone} data-open={index === at || undefined}>
                  <button type="button" aria-expanded={index === at} onClick={() => setAt(index)}>{title}</button>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <ShopTour />
      <section className="hatch" aria-labelledby="space-order-heading">
        <div className="container">
          <div className="hatch-board">
            <h2 id="space-order-heading">Chọn được chỗ rồi, gọi món trước</h2>
            <p>Đặt trên web, chọn dùng tại quán và ghi số bàn. Bạn chưa có bàn thì gọi ở quầy tầng 1 rồi mang lên tầng 2.</p>
            <div className="hero-448-actions">
              <Link className="button" to="/menu"><Icon name="cup" /> Xem menu, đặt món</Link>
              <Link className="button button-outline" to="/visit"><Icon name="pin" /> Tìm đường đến quán</Link>
            </div>
          </div>
        </div>
      </section>
      <CommentsSection />
    </div>
  );
}
