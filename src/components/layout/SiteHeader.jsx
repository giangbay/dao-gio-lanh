import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { HOURS_LABEL, PHONE, PHONE_TEL } from "../../data/cafe.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useOrder } from "../../context/OrderContext.jsx";
import { useSite } from "../../context/SiteContext.jsx";
import { loadStationPopup, useOpenStation } from "../../hooks/stationPopup.js";
import { SITE_PAGES } from "../../data/sitePages.js";
import Icon from "../common/Icon.jsx";

const LINKS = SITE_PAGES.slice(1).map(({ path, label }) => ({ to: path, label }));
const ROLES = { admin: "Quản trị viên", staff: "Nhân viên", customer: "Khách hàng" };
const WORK_HOME = { admin: { to: "/admin", label: "Trang quản trị" }, staff: { to: "/orders", label: "Khu nhân viên" } };

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Cafe 448 - Trang chủ">
      <span>Cafe</span>{" "}
      <span className="plate">448</span>
    </Link>
  );
}

export function AccountMenu({ user }) {
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState("");
  const ref = useRef(null);
  const { pathname } = useLocation();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const workHome = WORK_HOME[user.role];

  useEffect(() => setIsOpen(false), [pathname]);
  useEffect(() => {
    if (!isOpen) return undefined;
    const close = (event) => {
      if (event.type === "keydown" ? event.key === "Escape" : !ref.current?.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, [isOpen]);

  async function leave() {
    try {
      await signOut();
      navigate("/");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <div className="account" ref={ref}>
      <button
        className="account-toggle"
        type="button"
        aria-label={`Menu tài khoản của ${user.name}`}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        {user.name.trim().slice(0, 1).toUpperCase()}
      </button>
      {isOpen && (
        <div className="account-panel">
          <p>
            <strong>{user.name}</strong>
            <span>{ROLES[user.role]}</span>
          </p>
          <Link to="/ho-so"><Icon name="user" /> Hồ sơ của bạn</Link>
          {workHome && !pathname.startsWith(workHome.to) && (
            <Link to={workHome.to}><Icon name="home" /> {workHome.label}</Link>
          )}
          <Link to="/chat"><Icon name="chat" /> Cộng đồng</Link>
          <button type="button" onClick={leave}><Icon name="logout" /> Đăng xuất</button>
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
        </div>
      )}
    </div>
  );
}

export default function SiteHeader() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();
  const { pathname } = location;
  const { user } = useAuth();
  const { hasShop, isKnown, isOpenNow } = useSite();
  const { cartCount, activeOrder, setIsOrderPanelOpen } = useOrder();
  const links = hasShop ? [LINKS[0], { to: "/shop", label: "Cửa hàng" }, ...LINKS.slice(1)] : LINKS;
  const hasCart = cartCount > 0 || Boolean(activeOrder);
  const openStation = useOpenStation(location);

  useEffect(() => setIsMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!isMenuOpen) return undefined;
    const close = (event) => event.key === "Escape" && setIsMenuOpen(false);
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [isMenuOpen]);

  return (
    <header className="site-head">
      <div className="site-head-row container">
        <Brand />
        <nav className="site-links" aria-label="Các trang">
          {links.map(({ to, label }) => <NavLink key={to} to={to}>{label}</NavLink>)}
        </nav>
        <div className="site-head-actions">
          {isKnown && (
            <span className={`open-now${isOpenNow ? " is-open" : ""}`}>
              {isOpenNow ? "Đang mở cửa" : "Đang nghỉ"}
            </span>
          )}
          <Link
            className={`button button-small site-order${hasCart ? " has-cart" : ""}`}
            to="/menu"
            data-plain=""
            onPointerEnter={loadStationPopup}
            onClick={openStation}
          >
            Đặt món
          </Link>
          {hasCart && (
            <button className="cart-button" type="button" key={cartCount} onClick={() => setIsOrderPanelOpen(true)}>
              <Icon name="bag" />
              <span className="cart-button-text">{activeOrder && (cartCount === 0 || activeOrder.status === "ready") ? `Đơn #${activeOrder.id}` : "Giỏ hàng"}</span>
              {cartCount > 0 && <b aria-label={`${cartCount} món`}>{cartCount}</b>}
            </button>
          )}
          {user ? <AccountMenu user={user} /> : (
            <Link className="icon-button site-login" to="/login" aria-label="Đăng nhập"><Icon name="user" /></Link>
          )}
          <button
            className="icon-button site-burger"
            type="button"
            aria-label={isMenuOpen ? "Đóng menu điều hướng" : "Mở menu điều hướng"}
            aria-expanded={isMenuOpen}
            aria-controls="site-sheet"
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            <Icon name={isMenuOpen ? "close" : "more"} />
          </button>
        </div>
      </div>
      <div className="site-sheet" id="site-sheet" hidden={!isMenuOpen}>
        <nav aria-label="Menu điều hướng">
          <NavLink to="/" end>Trang chủ</NavLink>
          {links.map(({ to, label }) => <NavLink key={to} to={to}>{label}</NavLink>)}
          <NavLink to="/gop-y">Góp ý</NavLink>
          {!user && <NavLink to="/login">Đăng nhập</NavLink>}
        </nav>
        <p>Mỗi ngày {HOURS_LABEL}<br /><a href={`tel:${PHONE_TEL}`}>{PHONE}</a></p>
      </div>
    </header>
  );
}
