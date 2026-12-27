import "../../styles/work.css";
import "../../styles/work-skin.css";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { fetchApi } from "../../api.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useStaffOrders } from "../../context/StaffOrdersContext.jsx";
import AppRoutes from "../../routes/AppRoutes.jsx";
import { ADMIN_NAV, ADMIN_TABS, isCurrent, MAIN_TAB, STAFF_NAV, STAFF_TABS } from "../../data/workNav.js";
import AlertsMenu from "./AlertsMenu.jsx";
import CommandPalette from "./CommandPalette.jsx";
import Icon from "../common/Icon.jsx";
import ScrollToLocation from "./ScrollToLocation.jsx";
import { AccountMenu } from "./SiteHeader.jsx";

/** Số việc đang chờ, hiện cạnh tên trang. */
function useWorkBadges(isAdmin, pathname) {
  const { waitingCount } = useStaffOrders();
  const [content, setContent] = useState({});
  useEffect(() => {
    if (!isAdmin) return undefined;
    const load = () =>
      fetchApi("/admin/cms/overview")
        .then(({ pending, unreadFeedback }) => setContent({ reviews: pending.length, feedback: unreadFeedback }))
        .catch(() => {});
    load();
    window.addEventListener("focus", load);
    window.addEventListener("work-changed", load); // vừa duyệt bài xong thì con số giảm ngay
    return () => {
      window.removeEventListener("focus", load);
      window.removeEventListener("work-changed", load);
    };
  }, [isAdmin, pathname]);
  return { orders: waitingCount, ...content };
}

function NavLinkRow({ link, badges, pathname, hash }) {
  const current = isCurrent(link, pathname, hash);
  const count = badges[link.badge];
  return (
    <Link to={link.to} className={link.to === MAIN_TAB ? "is-main" : undefined} aria-current={current ? "page" : undefined}>
      <Icon name={link.icon} />
      <span>{link.label}</span>
      {count > 0 && <b aria-label={`${count} việc đang chờ`}>{count}</b>}
    </Link>
  );
}

export default function WorkShell() {
  const { user } = useAuth();
  const { pathname, hash } = useLocation();
  const { connected } = useStaffOrders();
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const isAdmin = user?.role === "admin";
  const isReady = isAdmin || user?.role === "staff";
  const groups = isAdmin ? ADMIN_NAV : STAFF_NAV;
  const links = groups.flatMap((group) => group.links);
  const tabs = (isAdmin ? ADMIN_TABS : STAFF_TABS).map((to) => links.find((link) => link.to === to));
  const badges = useWorkBadges(isAdmin, pathname);
  const row = { badges, pathname, hash };

  // Vào từ trang của khách thì trang chưa có tệp mô tả ứng dụng, iPhone cần nó khi thêm vào màn hình chính.
  useEffect(() => {
    if (document.querySelector('link[rel="manifest"]')) return;
    document.head.append(Object.assign(document.createElement("link"), { rel: "manifest", href: "/quan-ly.webmanifest" }));
  }, []);
  useEffect(() => setIsSheetOpen(false), [pathname, hash]);
  useEffect(() => {
    if (!isReady) return undefined;
    const open = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsPaletteOpen(true);
      }
    };
    document.addEventListener("keydown", open);
    return () => document.removeEventListener("keydown", open);
  }, [isReady]);

  return (
    <div className={`app-shell work${isReady ? "" : " is-loading"}`}>
      {isReady && (
        <aside className="work-side">
          <Link className="brand" to={isAdmin ? "/admin" : "/orders"} aria-label="Cafe 448 - Trang làm việc">
            <span>Cafe</span>{" "}<span className="plate">448</span>
          </Link>
          <nav aria-label="Khu làm việc">
            {groups.map((group) => (
              <div key={group.title ?? "chinh"}>
                {group.title && <h2>{group.title}</h2>}
                {group.links.map((link) => <NavLinkRow key={link.to} link={link} {...row} />)}
              </div>
            ))}
          </nav>
        </aside>
      )}
      <div className="work-body">
        {isReady && (
          <header className="work-top">
            <Link className="brand" to={isAdmin ? "/admin" : "/orders"} aria-label="Cafe 448 - Trang làm việc">
              <span className="plate">448</span>
            </Link>
            <button className="work-search" type="button" onClick={() => setIsPaletteOpen(true)}>
              <Icon name="search" />
              <span>Tìm trang, món hoặc đơn</span>
              <kbd>Ctrl K</kbd>
            </button>
            <span className={`work-live${connected ? "" : " is-off"}`} role="status">
              {connected ? "Đơn mới tự hiện" : "Mất kết nối, đang nối lại"}
            </span>
            <AlertsMenu />
            <Link className="icon-button work-visit" to="/" aria-label="Xem website như khách" title="Xem website"><Icon name="external" /></Link>
            <AccountMenu user={user} />
          </header>
        )}
        <main className="app-main">
          <div className="work-page" key={pathname}><AppRoutes /></div>
        </main>
      </div>
      {isReady && (
        <nav className="work-tabs" aria-label="Trang chính">
          {tabs.map((link) => <NavLinkRow key={link.to} link={link} {...row} />)}
          <button type="button" aria-expanded={isSheetOpen} onClick={() => setIsSheetOpen((open) => !open)}>
            <Icon name={isSheetOpen ? "close" : "more"} />
            <span>Thêm</span>
            {!isSheetOpen && badges.reviews + badges.feedback > 0 && <b aria-label="Có việc đang chờ">{badges.reviews + badges.feedback}</b>}
          </button>
        </nav>
      )}
      {isReady && isSheetOpen && (
        <div className="work-sheet">
          <nav aria-label="Các trang khác">
            {groups.map((group) => (
              <div key={group.title ?? "chinh"}>
                {group.title && <h2>{group.title}</h2>}
                {group.links.map((link) => <NavLinkRow key={link.to} link={link} {...row} />)}
              </div>
            ))}
          </nav>
        </div>
      )}
      {isPaletteOpen && <CommandPalette groups={groups} isAdmin={isAdmin} onClose={() => setIsPaletteOpen(false)} />}
      <ScrollToLocation />
    </div>
  );
}
