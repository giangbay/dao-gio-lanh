import { Link, useLocation } from "react-router-dom";
import SeoMetadata from "../components/SeoMetadata.jsx";
import { notFoundMeta } from "../seo.js";

export default function NotFoundPage() {
  const { pathname } = useLocation();
  return (
    <section className="not-found container" id="trang-khong-ton-tai" data-section-label="Trang không tồn tại">
      <SeoMetadata meta={notFoundMeta(pathname)} />
      <span className="eyebrow">Không tìm thấy trang</span>
      <h1>Trang này không có ở quán.</h1>
      <Link className="button" to="/">
        Về trang chủ
      </Link>
    </section>
  );
}
