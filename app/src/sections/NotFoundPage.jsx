import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <section className="not-found container" id="trang-khong-ton-tai" data-section-label="Trang không tồn tại">
      <span className="eyebrow">Không tìm thấy trang</span>
      <h1>Trang này không có ở quán.</h1>
      <Link className="button" to="/">
        Về trang chủ
      </Link>
    </section>
  );
}
