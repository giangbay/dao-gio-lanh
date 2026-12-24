import { Link } from "react-router-dom";
import { ADDRESS, FACEBOOK_URL, HOURS_LABEL, MAPS_URL, PHONE, PHONE_TEL } from "../../data/cafe.js";
import Icon from "../../components/common/Icon.jsx";
import { Photo } from "../../components/common/Photo.jsx";
import { PHOTOS } from "../../photos.js";

// Mái nhà phía bên kia phố: [x, bề rộng, chiều cao]. Cửa sổ sáng đèn khi trời tối.
const ROOFS = [[0, 90, 150], [90, 70, 210], [160, 110, 170], [270, 60, 250], [330, 100, 190], [430, 80, 230], [510, 120, 160], [630, 70, 270], [700, 90, 200], [790, 110, 180], [900, 70, 240], [970, 100, 170], [1070, 80, 220], [1150, 50, 150]];

function Rooftops() {
  return (
    <svg className="rooftops" viewBox="0 0 1200 280" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      {ROOFS.map(([x, width, height], index) => (
        <g key={x}>
          <rect className={index % 2 ? "roof is-far" : "roof"} x={x} y={280 - height} width={width + 1} height={height} />
          {Array.from({ length: Math.floor((height - 40) / 34) }, (_, row) => [0.26, 0.64].map((place, side) => (
            <rect key={`${row}${side}`} className={(index * 3 + row * 2 + side) % 3 ? "pane" : "pane is-lit"} x={x + width * place - 7} y={304 - height + row * 34} width="14" height="17" />
          )))}
        </g>
      ))}
    </svg>
  );
}

/** Ban công nhìn xuống phố: địa chỉ, giờ mở cửa và đường tới quán. */
export default function Balcony() {
  return (
    <section className="balcony" id="ghe-quan" aria-labelledby="home-visit" data-floor="Ban công">
      <Rooftops />
      <div className="container">
        <div className="balcony-copy">
          <h2 id="home-visit">Tìm biển gỗ sáng đèn ở số 448 Tây Sơn</h2>
          <dl>
            <div><dt>Địa chỉ</dt><dd>{ADDRESS}</dd></div>
            <div><dt>Mở cửa</dt><dd>{HOURS_LABEL} mỗi ngày</dd></div>
            <div><dt>Cần hỏi</dt><dd><a href={`tel:${PHONE_TEL}`}>{PHONE}</a> hoặc <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">Facebook</a></dd></div>
          </dl>
          <div className="hero-448-actions">
            <a className="button" href={MAPS_URL} target="_blank" rel="noopener noreferrer"><Icon name="pin" /> Mở Google Maps</a>
            <Link className="button button-outline" to="/gop-y">Gửi góp ý</Link>
          </div>
        </div>
        <figure><Photo photo={PHOTOS.sign} sizes="(max-width: 960px) 100vw, 480px" width={800} /></figure>
      </div>
      <div className="balcony-rail" aria-hidden="true" />
    </section>
  );
}
