import { Link } from "react-router-dom";
import { ADDRESS, FACEBOOK_URL, HOURS_LABEL, MAPS_URL, PHONE, PHONE_TEL } from "../cafe.js";
import { useSite } from "../context/SiteContext.jsx";

export default function SiteFooter() {
  const { hasShop } = useSite();

  return (
    <footer className="site-footer">
      <div className="footer-inner container">
        <div className="footer-top">
          <div className="footer-brand-block">
            <Link className="footer-brand" to="/">
              Cafe <span className="brand-mark">448</span>
            </Link>
            <p className="footer-note">Cà phê, nước ép, sinh tố và trà.</p>
            <a className="footer-address" href={MAPS_URL} target="_blank" rel="noopener noreferrer">{ADDRESS}</a>
          </div>
          <nav className="footer-link-group" aria-label="Khám phá">
            <h2>Khám phá</h2>
            <Link to="/menu">Menu và giá</Link>
            {hasShop && <Link to="/shop">Cửa hàng</Link>}
            <Link to="/space">Không gian</Link>
            <Link to="/blog">Bài viết</Link>
          </nav>
          <nav className="footer-link-group" aria-label="Về quán">
            <h2>Về quán</h2>
            <Link to="/story">Về Cafe 448</Link>
            <Link to="/visit">Đường đến quán</Link>
            <Link to="/chinh-sach">Cách đặt và nhận món</Link>
            <Link to="/gop-y">Gửi góp ý</Link>
          </nav>
          <nav className="footer-link-group" aria-label="Liên hệ">
            <h2>Liên hệ</h2>
            <a href={`tel:${PHONE_TEL}`}>{PHONE}</a>
            <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">Facebook</a>
            <span>{`Mỗi ngày · ${HOURS_LABEL}`}</span>
          </nav>
        </div>
        <div className="footer-bottom">
          <span>© Cafe 448 · {ADDRESS}</span>
          <span>Ảnh chụp tại quán. Hình vẽ món là hình minh hoạ.</span>
        </div>
      </div>
    </footer>
  );
}
