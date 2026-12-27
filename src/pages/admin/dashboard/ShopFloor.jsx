// Căn quán cắt lớp ở trang tổng quan: tranh vẽ, còn người trong tranh lấy từ đơn đang mở và ca đang làm.
import "../../../styles/shop-floor.css";
import { Link } from "react-router-dom";
import { useSite } from "../../../context/SiteContext.jsx";
import { useStaffOrders } from "../../../context/StaffOrdersContext.jsx";
import { getOrderPlace, ORDER_STATUS_LABELS } from "../orderActions.js";
import { isOpenOrder } from "../orderStates.js";
import { placeGuests, placeStaff, STEPS, VIEW } from "./places.js";

/** Chỗ bấm trong tranh, mở trang quản lý phần đó. Vùng tính theo toạ độ của hình vẽ. */
const SPOTS = [
  { to: "/admin/menu", label: "Sản phẩm", x: 466, y: -190, width: 288, height: 74 },
  { to: "/admin/orders", label: "Đơn hàng", x: 462, y: -56, width: 342, height: 60 },
  { to: "/admin/tables", label: "Bàn và mã QR", x: 370, y: -322, width: 260, height: 74 },
  { to: "/admin/posts", label: "Bài viết", x: -118, y: -130, width: 66, height: 132 },
];
const LAYER = (name) => ({ src: `/quan-ly/${name}-800.webp`, srcSet: `/quan-ly/${name}-800.webp 800w, /quan-ly/${name}-1880.webp 1880w`, sizes: "(max-width: 1000px) 100vw, 60vw", alt: "" });
const at = ({ x, y }) => ({ "--x": x - VIEW.x, "--y": y - VIEW.y });

function Figure({ image, flip, index }) {
  return <i className={`shop-figure${flip ? " is-flipped" : ""}`} style={{ backgroundImage: `url(${image})`, animationDelay: `${index * -0.37}s` }} aria-hidden="true" />;
}

function summary({ isOpenNow, hours, staff, open }) {
  if (!isOpenNow) return `Đang đóng cửa. Giờ mở cửa: ${hours}`;
  return `${staff.length ? `${staff.length} người đang làm` : "Chưa ai bấm vào ca"}, ${open.length ? `${open.length} đơn đang mở` : "chưa có đơn nào đang mở"}`;
}

export default function ShopFloor({ shifts, now }) {
  const { orders } = useStaffOrders();
  const { isOpenNow, hours } = useSite();
  const open = orders.filter(isOpenOrder);
  const staff = placeStaff(shifts, open);
  const guests = placeGuests(open);
  const hour = Number(now.slice(11, 13));
  const isDay = hour >= 6 && hour < 18;

  return (
    <section className="panel shop-floor" aria-labelledby="quan-luc-nay">
      <header>
        <h2 id="quan-luc-nay">Quán lúc này</h2>
        <span>{summary({ isOpenNow, hours, staff, open })}</span>
      </header>
      <div className={`shop-scene${isOpenNow ? "" : " is-closed"}`}>
        <img {...LAYER(isDay ? "quan-ngay" : "quan-toi")} width={VIEW.width} height={VIEW.height} />
        {staff.map((person, index) => (
          <div key={person.id} className="shop-person" style={at(person)}>
            <Figure {...person} index={index} />
            <span className="shop-name">{person.name}</span>
          </div>
        ))}
        <img {...LAYER("quay")} width={VIEW.width} height={VIEW.height} />
        {SPOTS.map(({ to, label, x, y, width, height }) => (
          <Link key={to} className="shop-spot" to={to} aria-label={label} style={{ ...at({ x, y }), "--w": width, "--h": height }}><span aria-hidden="true">{label}</span></Link>
        ))}
        {guests.map(({ order, step, ...guest }, index) => (
          <Link key={order.id} className="shop-person" to={`/admin/orders#don-${order.id}`} style={at(guest)} aria-label={`Đơn #${order.id}, ${getOrderPlace(order)}, ${ORDER_STATUS_LABELS[order.status].toLowerCase()}`}>
            <Figure {...guest} index={index + 2} />
            <span className={`shop-tag is-${step}`} aria-hidden="true">#{order.id}</span>
          </Link>
        ))}
      </div>
      <ul className="shop-steps">
        {STEPS.map(({ key, label, statuses }) => {
          const count = open.filter(({ status }) => statuses.includes(status)).length;
          return <li key={key} className={`is-${key}${count ? "" : " is-none"}`}><b>{count}</b>{label}</li>;
        })}
      </ul>
    </section>
  );
}
