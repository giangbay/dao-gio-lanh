import { Link, useLocation } from "react-router-dom";
import Icon from "../components/Icon.jsx";
import SeoMetadata from "../components/SeoMetadata.jsx";
import { StockPhoto } from "../components/StockPhoto.jsx";
import { notFoundMeta } from "../seo.js";

export default function NotFoundPage() {
  const { pathname } = useLocation();
  return (
    <section className="lost">
      <SeoMetadata meta={notFoundMeta(pathname)} />
      <div className="container">
        <div>
          <h1>Trang này không có ở quán</h1>
          <p>Địa chỉ có thể đã đổi hoặc gõ nhầm. Menu và các bài viết vẫn ở chỗ cũ.</p>
          <div className="hero-448-actions">
            <Link className="button" to="/menu"><Icon name="cup" /> Xem menu</Link>
            <Link className="button button-outline" to="/">Về trang chủ</Link>
          </div>
        </div>
        <StockPhoto name="latte-xanh" sizes="(max-width: 900px) 100vw, 420px" loading="eager" />
      </div>
    </section>
  );
}
