import { Link } from "react-router-dom";
import { useApiResource } from "../api.js";
import { ADDRESS, FACEBOOK_URL, HOURS_LABEL, MAPS_URL, PHONE, PHONE_TEL, TOPPING_NOTE } from "../cafe.js";
import BlogCard from "../components/BlogCard.jsx";
import DrinkCard, { AddButton } from "../components/DrinkCard.jsx";
import Icon from "../components/Icon.jsx";
import { Photo } from "../components/Photo.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import { DrinkPhoto, StockPhoto } from "../components/StockPhoto.jsx";
import { useSite } from "../context/SiteContext.jsx";
import { formatPrice } from "../format.js";
import { BEVERAGE_CATEGORIES, isShopCategory } from "../menuCategories.js";
import { getMenuItemPath } from "../menuSlug.js";
import { PHOTOS } from "../photos.js";

const CORNERS = [
  { title: "Tầng 2, dưới cây hoa đào", text: "Tường gạch, sofa xanh và cửa kính lùa ra ban công.", photo: PHOTOS.blossom },
  { title: "Quầy bar chữ U", text: "Ngồi đây là thấy pha từng ly.", photo: PHOTOS.bar },
  { title: "Kệ búp bê lật đật", text: "Ngay cạnh quầy, tầng 1.", photo: PHOTOS.dolls },
  { title: "Sofa cho cả nhóm", text: "Tầng 2, có cả bàn dài.", photo: PHOTOS.sofa },
];
const STEPS = [
  { title: "Chọn món", text: "Bấm dấu cộng để thêm vào giỏ." },
  { title: "Để lại tên và số điện thoại", text: "Không cần tạo tài khoản." },
  { title: "Ghé quầy nhận món", text: "Đọc mã đơn, trả tiền tại quán." },
];
const TICKET = ["Cà phê muối", "Trà đào cam sả", "Sinh tố xoài"];

/** Mỗi nhóm một món, món bán chạy lên trước, để khách thấy đủ kiểu đồ uống. */
function pickDrinks(items, count) {
  const groups = BEVERAGE_CATEGORIES.map(({ value }) =>
    items.filter((item) => item.category === value && item.status === "active")
      .sort((a, b) => Number(b.bestSeller) - Number(a.bestSeller)));
  const picked = [];
  for (let row = 0; picked.length < count && groups.some((group) => group[row]); row += 1) {
    for (const group of groups) if (group[row] && picked.length < count) picked.push(group[row]);
  }
  return picked;
}

function HeroTicket({ items }) {
  const chosen = TICKET.map((name) => items.find((item) => item.name === name)).filter((item) => item?.status === "active");
  const drinks = chosen.length === TICKET.length ? chosen : pickDrinks(items, 3);
  if (drinks.length === 0) return null;
  return (
    <aside className="ticket" aria-label="Đặt nhanh">
      <div>
      <p>Đặt trước, ghé là có</p>
      <ul>
        {drinks.map((item) => (
          <li key={item.id}>
            <DrinkPhoto item={item} sizes="56px" alt="" />
            <span><Link to={getMenuItemPath(item)}>{item.name}</Link><b>{formatPrice(item.price)}</b></span>
            <AddButton item={item} />
          </li>
        ))}
      </ul>
      </div>
    </aside>
  );
}

/** Ba bài ở trang chủ: mỗi chủ đề một bài mới nhất, thiếu thì lấy thêm bài mới. */
function homePosts(posts) {
  const firsts = posts.filter((post, index) => posts.findIndex(({ tag }) => tag === post.tag) === index);
  return [...firsts, ...posts.filter((post) => !firsts.includes(post))].slice(0, 3);
}

export default function HomePage() {
  const { data: items, loading, error } = useApiResource("/menu");
  const { data: posts } = useApiResource("/blog");
  const { isKnown, isOpenNow } = useSite();
  const drinks = items.filter((item) => !isShopCategory(item.category));
  const groups = BEVERAGE_CATEGORIES
    .map((category) => ({ ...category, items: drinks.filter((item) => item.category === category.value) }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      <section className="hero-448" id="trang-chu">
        <div className="hero-448-copy">
          <h1>Cafe 448, {"hai\u00a0tầng"} {"cà\u00a0phê"} trên phố {"Tây\u00a0Sơn"}</h1>
          <p>
            Cà phê, nước ép, sinh tố và trà. Đặt trước trên web rồi ghé lấy,
            hoặc ngồi lại ở quầy bar tầng 1, sofa tầng 2.
          </p>
          <div className="hero-448-actions">
            <Link className="button" to="/menu"><Icon name="cup" /> Xem menu, đặt món</Link>
            <a className="button button-outline" href={MAPS_URL} target="_blank" rel="noopener noreferrer">
              <Icon name="pin" /> Chỉ đường
            </a>
          </div>
          <dl className="hero-448-facts">
            <div><dt>Địa chỉ</dt><dd>{ADDRESS}</dd></div>
            <div>
              <dt>Giờ mở cửa</dt>
              <dd>{HOURS_LABEL} mỗi ngày{isKnown && <span className={`open-now${isOpenNow ? " is-open" : ""}`}>{isOpenNow ? "Đang mở" : "Đang nghỉ"}</span>}</dd>
            </div>
          </dl>
        </div>
        <div className="hero-448-stage">
          <Photo
            className="hero-448-photo"
            photo={PHOTOS.floorTwo}
            sizes="(max-width: 960px) 100vw, 56vw"
            loading="eager"
            fetchPriority="high"
          />
          <span className="plate hero-448-plate" aria-hidden="true">448</span>
          <HeroTicket items={drinks} />
        </div>
      </section>

      <section className="home-block" id="menu" aria-labelledby="home-groups">
        <div className="container">
          <header className="block-head" data-reveal>
            <h2 id="home-groups">Hôm nay uống gì?</h2>
            <Link className="text-link" to="/menu">Xem cả {drinks.length || ""} món</Link>
          </header>
          <ResourceStatus loading={loading} error={error} />
          <div className="group-tiles">
            {groups.map((group, index) => (
              <Link className={`group-tile is-${group.value}`} to={group.path} key={group.value} data-reveal style={{ "--order": index }}>
                {/* Ô đầu rộng cả hàng trên điện thoại, các ô sau rộng nửa hàng (hai ô đầu nửa, ba ô sau một phần ba trên máy tính). */}
                <StockPhoto
                  name={group.photo}
                  sizes={index === 0 ? "(max-width: 640px) 100vw, 600px" : index === 1 ? "(max-width: 640px) 50vw, 600px" : "(max-width: 640px) 50vw, 400px"}
                  alt=""
                />
                <span>
                  <strong>{group.label}</strong>
                  {group.items.length} món, từ {formatPrice(Math.min(...group.items.map((item) => item.price)))}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {drinks.length > 0 && (
        <section className="home-block is-mist" id="chon-nhanh" aria-labelledby="home-picks">
          <div className="container">
            <header className="block-head" data-reveal>
              <h2 id="home-picks">Chọn nhanh vài món</h2>
              <p>Bấm dấu cộng là món vào giỏ. {TOPPING_NOTE}.</p>
            </header>
            <div className="drink-rail">
              {pickDrinks(drinks, 10).map((item, index) => (
                <DrinkCard item={item} key={item.id} order={index} sizes="(max-width: 760px) 62vw, 260px" />
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="home-block" id="khong-gian" aria-labelledby="home-space">
        <div className="container">
          <header className="block-head" data-reveal>
            <h2 id="home-space">Hai tầng cà phê trong một căn nhà nhỏ</h2>
            <div className="space-links">
              <Link className="text-link" to="/space#tham-quan-3d">Tham quan quán 3D</Link>
              <Link className="text-link" to="/space">Xem các góc ngồi</Link>
            </div>
          </header>
          <div className="corners">
            {CORNERS.map((corner, index) => (
              <figure key={corner.title} data-reveal style={{ "--order": index }}>
                <Photo photo={corner.photo} sizes={index === 0 ? "(max-width: 760px) 100vw, 600px" : "(max-width: 760px) 100vw, 300px"} width={800} />
                <figcaption><strong>{corner.title}</strong><span>{corner.text}</span></figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="home-steps" id="dat-truoc" aria-labelledby="home-steps">
        <div className="container">
          <div className="home-steps-photo" data-reveal>
            <StockPhoto name="rot-sua" sizes="(max-width: 860px) 100vw, 420px" />
          </div>
          <div>
            <h2 id="home-steps">Đặt trên web, ghé là lấy</h2>
            <ol>
              {STEPS.map((step, index) => (
                <li key={step.title} data-reveal style={{ "--order": index }}>
                  <strong>{step.title}</strong>
                  <span>{step.text}</span>
                </li>
              ))}
            </ol>
            <Link className="button" to="/menu">Bắt đầu chọn món</Link>
          </div>
        </div>
      </section>

      {posts.length > 0 && (
        <section className="home-block" id="bai-viet" aria-labelledby="home-posts">
          <div className="container">
            <header className="block-head" data-reveal>
              <h2 id="home-posts">Đọc trước khi ghé</h2>
              <Link className="text-link" to="/blog">Tất cả bài viết</Link>
            </header>
            <div className="story-grid">
              {homePosts(posts).map((post, index) => <BlogCard post={post} key={post.slug} order={index} />)}
            </div>
          </div>
        </section>
      )}

      <section className="home-visit" id="ghe-quan" aria-labelledby="home-visit">
        <Photo photo={PHOTOS.front} sizes="100vw" alt="" />
        <div className="container">
          <div className="home-visit-card" data-reveal>
            <h2 id="home-visit">Tìm biển gỗ sáng đèn ở số 448 Tây Sơn</h2>
            <p>
              Quán mở {HOURS_LABEL} mỗi ngày. Cần hỏi gì, gọi{" "}
              <a href={`tel:${PHONE_TEL}`}>{PHONE}</a> hoặc nhắn qua{" "}
              <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">Facebook</a>.
            </p>
            <div className="hero-448-actions">
              <a className="button" href={MAPS_URL} target="_blank" rel="noopener noreferrer"><Icon name="pin" /> Mở Google Maps</a>
              <Link className="button button-outline" to="/gop-y">Gửi góp ý</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
