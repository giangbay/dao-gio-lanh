import { Link } from "react-router-dom";
import { ADDRESS, FACEBOOK_URL, HOURS_LABEL, MAPS_URL, PHONE, PHONE_TEL } from "../../data/cafe.js";
import { useSite } from "../../context/SiteContext.jsx";
import { BEVERAGE_CATEGORIES } from "../../menuCategories.js";

export default function SiteFooter() {
  const { hasShop } = useSite();

  return (
    <footer className="site-foot">
      <div className="container">
        <div className="site-foot-top">
          <div className="site-foot-brand">
            <Link className="brand" to="/" aria-label="Cafe 448 - Trang chủ"><span>Cafe</span>{" "}<span className="plate">448</span></Link>
            <p>Đồ uống pha tại quầy, ở số 448 phố Tây Sơn.</p>
            <nav className="site-foot-groups" aria-label="Các nhóm món">
              {BEVERAGE_CATEGORIES.map(({ value, label, path }) => <Link key={value} to={path}>{label}</Link>)}
            </nav>
          </div>
          <nav aria-label="Các trang của website">
            <Link to="/menu">Menu và giá</Link>
            {hasShop && <Link to="/shop">Cửa hàng</Link>}
            <Link to="/space">Không gian</Link>
            <Link to="/blog">Bài viết</Link>
            <Link to="/story">Về Cafe 448</Link>
          </nav>
          <nav aria-label="Giúp bạn">
            <Link to="/chinh-sach">Cách đặt và nhận món</Link>
            <Link to="/visit">Đường đến quán</Link>
            <Link to="/gop-y">Gửi góp ý</Link>
            <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">Facebook</a>
          </nav>
          <address>
            <a href={MAPS_URL} target="_blank" rel="noopener noreferrer">{ADDRESS}</a>
            <a className="site-foot-phone" href={`tel:${PHONE_TEL}`}>{PHONE}</a>
            <span>Mỗi ngày {HOURS_LABEL}</span>
          </address>
        </div>
        <p className="site-foot-note">
          Ảnh trong quán chụp tại Cafe 448. Ảnh đồ uống là ảnh minh hoạ từ các kho ảnh miễn phí,{" "}
          <Link to="/chinh-sach#nguon-anh">xem nguồn ảnh</Link>.
        </p>
      </div>
    </footer>
  );
}
