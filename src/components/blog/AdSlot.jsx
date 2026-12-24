import { Link } from "react-router-dom";
import ADS from "../../data/ads.json" with { type: "json" };
import { ADDRESS, HOURS_LABEL } from "../../data/cafe.js";
import { PHOTOS } from "../../photos.js";
import Icon from "../common/Icon.jsx";
import { Photo } from "../common/Photo.jsx";

/** Thẻ của quán, hiện khi chỗ quảng cáo còn trống. */
const HOUSE = [
  { photos: [PHOTOS.bar, PHOTOS.grinder, PHOTOS.dolls], title: "Đặt trước, ghé là có", text: "Chọn món trên web, trả tiền tại quầy.", to: "/menu", action: "Xem menu", icon: "cup" },
  { photos: [PHOTOS.sign, PHOTOS.blossom, PHOTOS.floorTwo], title: "448 Tây Sơn, Đống Đa", text: `Mở cửa ${HOURS_LABEL} mỗi ngày.`, to: "/visit", action: "Đường đến quán", icon: "pin" },
];

/**
 * Chỗ đặt thẻ quảng cáo, cỡ chuẩn 300×250. Thêm quảng cáo: ghi vào src/data/ads.json, trong danh sách của vị trí đó, một mục
 * { "image": "/photos/quang-cao/ten.webp", "alt": "...", "link": "https://...", "sponsor": "Tên đơn vị" }.
 * avoid: tên các ảnh của quán trang đang dùng, để thẻ này không lặp lại ảnh.
 * Quảng cáo thật luôn có chữ "Quảng cáo" để người đọc phân biệt với nội dung của quán.
 */
export default function AdSlot({ place, index = 0, avoid = [] }) {
  const ad = ADS[place]?.[index];
  if (ad) {
    return (
      <aside className="ad-slot is-ad" aria-label="Quảng cáo">
        <small>Quảng cáo của {ad.sponsor}</small>
        <a href={ad.link} target="_blank" rel="sponsored noopener noreferrer"><img src={ad.image} alt={ad.alt} width="300" height="250" loading="lazy" decoding="async" /></a>
      </aside>
    );
  }
  const card = HOUSE[index % HOUSE.length];
  const photo = card.photos.find(({ key }) => !avoid.includes(key)) ?? card.photos[0];
  return (
    <aside className="ad-slot" aria-label="Giới thiệu của quán">
      <Photo photo={photo} sizes="300px" width={480} alt="" />
      <div>
        <strong>{card.title}</strong>
        <p>{card.text}</p>
        <Link className="button button-small" to={card.to} title={ADDRESS}><Icon name={card.icon} />{card.action}</Link>
      </div>
    </aside>
  );
}
