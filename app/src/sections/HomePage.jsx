import { Link } from "react-router-dom";
import { useApiResource } from "../api.js";
import { ADDRESS, FACEBOOK_URL, HOURS_LABEL, MAPS_URL, PHONE, PHONE_TEL, STREET } from "../cafe.js";
import BlogCard from "../components/BlogCard.jsx";
import MenuBoard from "../components/MenuBoard.jsx";
import { Photo } from "../components/Photo.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import { useSite } from "../context/SiteContext.jsx";
import { formatPrice } from "../format.js";
import { isShopCategory } from "../menuCategories.js";
import { PHOTOS } from "../photos.js";

const CAFE_CORNERS = [
  { label: "Mặt tiền", title: "Tìm biển Café 448", text: "Biển gỗ sáng đèn, dây đèn vàng trước cửa kính ở số 448 Tây Sơn.", photo: PHOTOS.front, layout: "tall" },
  { label: "Tầng 1", title: "Quầy bar chữ U", text: "Có ghế ngồi quầy, ngồi đó là thấy pha từng ly.", photo: PHOTOS.bar, layout: "wide" },
  { label: "Quầy pha chế", title: "Kệ búp bê lật đật", text: "Kệ trắng trên tường gỗ, ngay cạnh quầy.", photo: PHOTOS.dolls, layout: "square" },
  { label: "Tầng 2", title: "Sofa cho cả nhóm", text: "Sofa xanh, bàn gỗ và bàn dài khi bạn đi đông.", photo: PHOTOS.sofa, layout: "square" },
  { label: "Tầng 2 · ban công", title: "Cây hoa đào", text: "Tường gạch, hoa đào và cửa kính lùa ra ban công nhìn xuống phố.", photo: PHOTOS.blossom, layout: "tall" },
];

function OpenStatus() {
  const { isKnown, isOpenNow } = useSite();
  if (!isKnown) return <span>{`Mỗi ngày ${HOURS_LABEL}`}</span>;
  return (
    <>
      <span className={`open-status${isOpenNow ? " is-open" : ""}`}>
        {isOpenNow ? "Đang mở cửa" : "Đang nghỉ"}
      </span>
      <span>{`Mỗi ngày ${HOURS_LABEL}`}</span>
    </>
  );
}

export default function HomePage() {
  const { data: items, loading, error } = useApiResource("/menu");
  const { data: posts } = useApiResource("/blog");
  const { hasShop } = useSite();
  const drinks = items.filter((item) => !isShopCategory(item.category));
  const prices = drinks.map((item) => item.price);
  const discoverCards = [
    { to: "/menu", tone: "is-menu", kicker: "Đồ uống", icon: "☕", title: `${drinks.length || ""} món trong menu`.trim(), text: prices.length ? `Cà phê, nước ép, sinh tố, trà. Từ ${formatPrice(Math.min(...prices))} đến ${formatPrice(Math.max(...prices))}.` : "Cà phê, nước ép, sinh tố và trà.", link: "Xem và đặt món", photo: PHOTOS.grinder },
    { to: "/space", tone: "is-space", kicker: "Chỗ ngồi", icon: "⌂", title: "Hai tầng và ban công", text: "Ngồi quầy ở tầng 1, sofa và bàn dài ở tầng 2.", link: "Xem không gian", photo: PHOTOS.floorTwo },
    hasShop
      ? { to: "/shop", tone: "is-shop", kicker: "Mang về", icon: "◌", title: "Cửa hàng của quán", text: "Đặt trước trên web, ghé quán nhận.", link: "Xem cửa hàng", photo: PHOTOS.dolls }
      : { to: "/blog", tone: "is-shop", kicker: "Bài viết", icon: "✎", title: "Chuyện từ quầy bar", text: "Về cà phê, trái cây và những chỗ ngồi trong quán.", link: "Đọc blog", photo: PHOTOS.dolls },
    { to: "/visit", tone: "is-visit", kicker: "Đường đi", icon: "⌖", title: STREET, text: `Đống Đa, Hà Nội. Mở cửa ${HOURS_LABEL} mỗi ngày.`, link: "Tìm đường đến quán", photo: PHOTOS.sign },
  ];

  return (
    <>
      <section className="hero container" id="trang-chu" data-section-label="Cafe 448">
        <div className="hero-copy">
          <span className="eyebrow">{ADDRESS}</span>
          <h1>
            Cafe 448, <em>hai tầng cà phê trên phố Tây Sơn.</em>
          </h1>
          <p>
            Cà phê, nước ép, sinh tố và trà ở số 448 phố Tây Sơn. Đặt món
            trước trên web rồi ghé lấy, hoặc ngồi lại ở quầy bar tầng 1, sofa
            tầng 2.
          </p>
          <div className="hero-actions">
            <Link className="button" to="/menu">
              Xem menu, đặt món <span aria-hidden="true">→</span>
            </Link>
            <a className="button button-outline" href={MAPS_URL} target="_blank" rel="noopener noreferrer">
              Chỉ đường
            </a>
          </div>
          <div className="hero-note">
            <OpenStatus />
          </div>
        </div>
        <div className="hero-visual">
          <Photo
            className="hero-image"
            photo={PHOTOS.floorTwo}
            sizes="(max-width: 576px) calc(100vw - 54px), (max-width: 760px) 522px, (max-width: 1168px) 50vw, 560px"
            loading="eager"
            fetchPriority="high"
          />
          <aside className="winter-feature-card">
            <span className="winter-feature-icon" aria-hidden="true">☕</span>
            <div className="winter-feature-copy">
              <span>ĐẶT TRƯỚC TRÊN WEB</span>
              <strong>Gọi món, ghé là có</strong>
              <p>Chọn món, để lại tên và số điện thoại. Trả tiền tại quán.</p>
              <Link to="/menu">Chọn món <span aria-hidden="true">→</span></Link>
            </div>
          </aside>
        </div>
      </section>
      <section className="home-discover-section" id="kham-pha" data-section-label="Khám phá">
        <div className="container">
          <header className="home-discover-heading">
            <span className="eyebrow">Ghé uống gì, ngồi đâu</span>
            <h2>Bạn muốn xem gì trước?</h2>
          </header>
          <div className="home-discover-grid">
            {discoverCards.map((card) => (
              <Link className={`home-discover-card ${card.tone}`} to={card.to} key={card.to}>
                <Photo className="home-discover-photo" photo={card.photo} sizes="(max-width: 760px) 100vw, 25vw" width={800} alt="" />
                <span className="home-discover-number">{card.kicker}</span>
                <span className="home-discover-icon" aria-hidden="true">{card.icon}</span>
                <strong>{card.title}</strong>
                <span>{card.text}</span>
                <span className="home-discover-link">{card.link} <b aria-hidden="true">↗</b></span>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="home-menu-section" id="menu" data-section-label="Menu và giá" aria-labelledby="home-menu-heading">
        <div className="container">
          <header className="home-journal-heading">
            <div>
              <span className="eyebrow">Menu và bảng giá</span>
              <h2 id="home-menu-heading">Menu của quán.</h2>
            </div>
            <Link className="text-link" to="/menu">Đặt món trên web →</Link>
          </header>
          <ResourceStatus loading={loading} error={error} />
          {drinks.length > 0 && <MenuBoard items={drinks} />}
        </div>
      </section>
      <section className="home-day-section" id="khong-gian" data-section-label="Không gian" aria-labelledby="home-space-heading">
        <div className="container">
          <header className="home-day-heading">
            <div>
              <span className="eyebrow">Từ cửa vào đến ban công</span>
              <h2 id="home-space-heading">Một vòng quanh quán.</h2>
            </div>
            <p>
              Một căn nhà nhỏ hai tầng. Tầng 1 có quầy bar chữ U, tầng 2 có
              sofa, bàn dài cho nhóm và ban công nhìn xuống phố.
            </p>
          </header>
          <div className="home-day-grid">
            {CAFE_CORNERS.map((corner) => (
              <figure className={`home-day-card is-${corner.layout}`} key={corner.title}>
                <Photo photo={corner.photo} sizes="(max-width: 760px) 100vw, 40vw" width={800} />
                <figcaption>
                  <span>{corner.label}</span>
                  <strong>{corner.title}</strong>
                  <p>{corner.text}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
      {posts.length > 0 && (
        <section className="home-journal-section" id="bai-viet" data-section-label="Bài viết mới" aria-labelledby="home-journal-heading">
          <div className="container">
            <header className="home-journal-heading">
              <div>
                <span className="eyebrow">Từ blog của quán</span>
                <h2 id="home-journal-heading">Bài viết mới.</h2>
              </div>
              <Link className="text-link" to="/blog">Đọc tất cả bài viết →</Link>
            </header>
            <div className="home-journal-grid">
              {posts.slice(0, 2).map((post) => <BlogCard post={post} key={post.slug} />)}
            </div>
          </div>
        </section>
      )}
      <section className="home-pickup-section" id="ghe-quan" data-section-label="Ghé quán" aria-labelledby="home-pickup-heading">
        <div className="home-pickup-content container">
          <span className="eyebrow">{`Mỗi ngày ${HOURS_LABEL}`}</span>
          <h2 id="home-pickup-heading">{ADDRESS}.</h2>
          <p>
            Cần hỏi quán, gọi <a href={`tel:${PHONE_TEL}`}>{PHONE}</a> hoặc
            nhắn qua{" "}
            <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">Facebook</a>.
            Ghé rồi, <Link to="/gop-y">góp ý</Link> để quán làm tốt hơn.
          </p>
          <div className="hero-actions">
            <a className="button" href={MAPS_URL} target="_blank" rel="noopener noreferrer">Mở Google Maps</a>
            <Link className="button button-outline" to="/chinh-sach">
              Cách đặt và nhận món
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
