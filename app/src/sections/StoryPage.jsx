import { Link } from "react-router-dom";
import { useApiResource } from "../api.js";
import { ADDRESS, HOURS_LABEL } from "../cafe.js";
import { Photo } from "../components/Photo.jsx";
import { useSite } from "../context/SiteContext.jsx";
import { BEVERAGE_CATEGORIES, isShopCategory } from "../menuCategories.js";
import { PHOTOS } from "../photos.js";

const CAFE_FACTS = [
  { title: "Pha ở quầy, ngay trước mặt bạn", text: "Quầy bar chữ U nằm ở tầng 1, có ghế ngồi quầy. Ngồi đó là thấy pha từng ly.", photo: PHOTOS.bar },
  { title: "Menu rõ giá", text: "Món nào cũng ghi giá trên web, đúng với menu tại quán. Thêm topping thì cộng 5.000đ.", photo: PHOTOS.barCorner },
  { title: "Tầng trên để ngồi lại", text: "Tầng 2 có sofa, bàn dài cho nhóm và ban công nhìn xuống phố Tây Sơn.", photo: PHOTOS.floorTwo },
];
const STORY_STRIP = [PHOTOS.sign, PHOTOS.dolls, PHOTOS.sofa];

export default function StoryPage() {
  const { data: items } = useApiResource("/menu");
  const { hasShop } = useSite();
  const drinks = items.filter((item) => !isShopCategory(item.category));
  const groupNames = BEVERAGE_CATEGORIES.map(({ label }) => label.toLowerCase()).join(", ");

  return (
    <>
      <section className="intro" id="ve-quan" data-section-label="Về Cafe 448">
        <div className="intro-grid container">
          <div className="intro-copy">
            <span className="eyebrow">Về Cafe 448</span>
            <h1>Quán nhỏ hai tầng ở số 448 Tây Sơn.</h1>
            <p>
              {`Cafe 448 nằm ở ${ADDRESS}, mở cửa ${HOURS_LABEL} mỗi ngày. Bạn nhận ra quán nhờ tấm biển gỗ Café 448 Tây Sơn và dây đèn vàng trước cửa kính.`}
            </p>
            <p>
              {`Menu có ${drinks.length ? `${drinks.length} món` : "đủ món"} chia thành các nhóm ${groupNames}. Tầng 1 là quầy bar chữ U, tầng 2 là sofa, bàn dài và ban công.`}
            </p>
            <Link className="text-link" to="/visit">
              Tìm đường đến quán <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="intro-photo-wrap">
            <Photo className="intro-photo" photo={PHOTOS.front} sizes="(max-width: 760px) 100vw, 50vw" loading="eager" />
          </div>
        </div>
      </section>
      <section className="story-values-section" id="o-quan-co-gi" data-section-label="Ở quán có gì" aria-labelledby="story-values-heading">
        <div className="container">
          <header className="story-section-heading">
            <span className="eyebrow">Ở quán có gì</span>
            <h2 id="story-values-heading">Gọi ở tầng 1, ngồi lại ở tầng 2.</h2>
          </header>
          <div className="story-values-grid has-photos">
            {CAFE_FACTS.map((fact) => (
              <article key={fact.title}>
                <Photo photo={fact.photo} sizes="(max-width: 760px) 100vw, 33vw" width={800} />
                <h3>{fact.title}</h3>
                <p>{fact.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="photo-strip-section" aria-label="Vài góc trong quán">
        <div className="photo-strip container">
          {STORY_STRIP.map((photo) => (
            <Photo key={photo.key} photo={photo} sizes="(max-width: 760px) 100vw, 33vw" width={800} />
          ))}
        </div>
      </section>
      <section className="story-shop-section" id="uong-gi" data-section-label="Uống gì ở quán" aria-labelledby="story-shop-heading">
        <div className="story-shop-grid container">
          <Photo photo={PHOTOS.grinder} sizes="(max-width: 760px) 100vw, 50vw" />
          <div>
            <span className="eyebrow">Uống gì</span>
            <h2 id="story-shop-heading">Từ ly cà phê đen đến sinh tố bơ.</h2>
            <p>
              Xem đủ món và giá trên web. Bạn có thể đặt trước để ghé lấy, hoặc
              chọn dùng tại quán và để lại số bàn.
            </p>
            <Link className="button" to="/menu">Xem menu</Link>
            {hasShop && <Link className="text-link" to="/shop">Xem cửa hàng →</Link>}
          </div>
        </div>
      </section>
    </>
  );
}
