import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { StockPhoto } from "../common/StockPhoto.jsx";

/** Thanh nhóm món dính ở đầu trang menu và trang của từng nhóm. Mỗi nhóm có địa chỉ riêng. */
export default function MenuBar({ groups, current, isPage = false, onPick, children }) {
  const navRef = useRef(null);
  // Màn hẹp không đủ chỗ cho mọi nhóm: kéo thanh để nhóm đang xem luôn nằm giữa.
  useEffect(() => {
    const nav = navRef.current;
    const link = nav?.querySelector("[aria-current]");
    if (link) nav.scrollTo({ left: link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2, behavior: isPage ? "instant" : "smooth" });
  }, [current, isPage, groups.length]);

  return (
    <div className="menu-bar">
      <div className="container">
        <nav aria-label="Nhóm món" ref={navRef}>
          {isPage && <Link className="menu-bar-all" to="/menu">Tất cả món</Link>}
          {groups.map((group) => (
            <Link key={group.value} to={group.path} aria-current={current === group.value ? (isPage ? "page" : "true") : undefined} onClick={onPick}>
              <StockPhoto name={group.photo} sizes="64px" alt="" loading="eager" />
              {group.label}
              <small>{group.items.length}</small>
            </Link>
          ))}
        </nav>
        {children}
      </div>
    </div>
  );
}
