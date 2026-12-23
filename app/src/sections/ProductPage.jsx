import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ADDRESS, HOURS_LABEL, TOPPING_PRICE } from "../cafe.js";
import Icon from "../components/Icon.jsx";
import MenuReviews from "../components/MenuReviews.jsx";
import ProductGallery from "../components/ProductGallery.jsx";
import { RichTextContent } from "../components/RichTextEditor.jsx";
import SeoMetadata from "../components/SeoMetadata.jsx";
import { DrinkPhoto } from "../components/StockPhoto.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useOrder } from "../context/OrderContext.jsx";
import { formatPrice } from "../format.js";
import { getMenuCategory, isShopCategory } from "../menuCategories.js";
import { getMenuItemPath } from "../menuSlug.js";
import { postsAbout, productGuide, productNeighbours, productPhotos, productTone, similarProducts, takesTopping } from "../productGuides.js";
import { menuItemMeta } from "../seo.js";

const MAX = 20;

function Stepper({ name, value, min = 0, disabled, onChange }) {
  return (
    <div className="buy-count" role="group" aria-label={name}>
      <button type="button" aria-label={`Bớt một ${name.toLowerCase()}`} disabled={disabled || value === min} onClick={() => onChange(value - 1)}><Icon name="minus" /></button>
      <b key={value} aria-live="polite">{value}</b>
      <button type="button" aria-label={`Thêm một ${name.toLowerCase()}`} disabled={disabled || value === MAX} onClick={() => onChange(value + 1)}><Icon name="plus" /></button>
    </div>
  );
}

/** Chọn topping, số ly rồi thêm vào giỏ; nút ghi sẵn tổng tiền gồm cả topping. */
function Buy({ item }) {
  const { addToOrder } = useOrder();
  const [quantity, setQuantity] = useState(1);
  const [toppings, setToppings] = useState(0);
  const [added, setAdded] = useState("");
  const timer = useRef(0);
  const isSoldOut = item.status === "soldout";
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function add() {
    addToOrder(item, false, quantity, toppings);
    setAdded(toppings ? `Đã thêm ${quantity} món, ${toppings} topping` : `Đã thêm ${quantity} vào giỏ`);
    setQuantity(1);
    setToppings(0);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAdded(""), 2000);
  }

  return (
    <div className="buy">
      {takesTopping(item) && (
        toppings === 0 ? (
          <button className="buy-topping" type="button" disabled={isSoldOut} onClick={() => setToppings(1)}>
            <Icon name="plus" /> Thêm topping <b>+{formatPrice(TOPPING_PRICE)}</b>
          </button>
        ) : (
          <div className="buy-topping is-on">
            <span>Topping <b>+{formatPrice(toppings * TOPPING_PRICE)}</b></span>
            <Stepper name="Phần topping" value={toppings} onChange={setToppings} />
          </div>
        )
      )}
      <div className="buy-row">
        <Stepper name="Ly" value={quantity} min={1} disabled={isSoldOut} onChange={setQuantity} />
        <button className={`button buy-add${added ? " is-added" : ""}`} type="button" disabled={isSoldOut} onClick={add}>
          <Icon name={added ? "check" : "bag"} />
          {isSoldOut ? "Tạm hết" : added || <>Thêm vào giỏ <span>{formatPrice(item.price * quantity + toppings * TOPPING_PRICE)}</span></>}
        </button>
      </div>
    </div>
  );
}

/** Trang sản phẩm: ảnh, giá, nút đặt, món tương ứng và bài viết gọn trong một màn hình. */
export default function ProductPage({ item, items, posts }) {
  const { user } = useAuth();
  const isShopItem = isShopCategory(item.category);
  const category = getMenuCategory(item.category);
  const guide = productGuide(item);
  const [before, after] = productNeighbours(item, items);
  const similar = similarProducts(item, items);
  const reading = isShopItem ? [] : postsAbout(item, posts);
  const lead = item.description || guide?.lead;

  return (
    <>
      <SeoMetadata meta={menuItemMeta(item)} />
      <section className="product" id="chi-tiet-mon" style={{ "--tone": productTone(item) }}>
        <div className="container product-frame">
          <div className="product-top">
            <nav className="crumbs" aria-label="Điều hướng">
              <Link to={isShopItem ? "/shop" : "/menu"}>{isShopItem ? "Cửa hàng" : "Menu"}</Link>
              <Icon name="chevron" />
              <Link to={category?.path ?? "/shop"}>{category?.label}</Link>
            </nav>
            {before && (
              <nav className="product-turn" aria-label="Món khác trong nhóm">
                <Link to={getMenuItemPath(before)} aria-label={`Món trước: ${before.name}`}><Icon name="chevron" /><span>{before.name}</span></Link>
                <Link to={getMenuItemPath(after)} aria-label={`Món sau: ${after.name}`}><span>{after.name}</span><Icon name="chevron" /></Link>
              </nav>
            )}
          </div>

          <ProductGallery key={item.id} photos={productPhotos(item)} label={`Ảnh ${item.name}`} />

          <div className="product-copy">
            <div className="product-name">
              <h1>{item.name}</h1>
              {item.englishName && <p lang="en">{item.englishName}</p>}
            </div>
            <p className="product-price">{formatPrice(item.price)}</p>
            {lead && <p className="product-lead">{lead}</p>}
            <Buy key={item.id} item={item} />
            <ul className="product-facts">
              <li><Icon name="cup" /><span>{isShopItem ? "Đặt trước, nhận tại quán" : "Mang đi hoặc dùng tại quán"}</span></li>
              <li><Icon name="pin" /><span>{ADDRESS}, {HOURS_LABEL}</span></li>
            </ul>
            {user?.role === "admin" && <Link className="text-link" to={`/admin/menu?edit=${encodeURIComponent(item.id)}`}>Sửa món này</Link>}
          </div>

          <aside className="product-side">
            {similar.items.length > 0 && (
              <section aria-labelledby="mon-tuong-ung">
                <h2 id="mon-tuong-ung">{similar.title}</h2>
                <ul>
                  {similar.items.map((entry) => (
                    <li key={entry.id}>
                      <Link to={getMenuItemPath(entry)}>
                        <DrinkPhoto item={entry} sizes="64px" alt="" />
                        <span>{entry.name}<small>{formatPrice(entry.price)}</small></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {reading.length > 0 && (
              <section aria-labelledby="doc-ve-mon">
                <h2 id="doc-ve-mon">Đọc về món này</h2>
                <ul>
                  {reading.map((post) => (
                    <li key={post.slug}>
                      <Link to={`/blog/${post.slug}`}>
                        <img src={post.cover.replace(/-800\.webp$/, "-480.webp")} alt="" width="120" height="120" loading="lazy" decoding="async" />
                        <span>{post.title}<small>{post.minutes} phút đọc</small></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </section>

      {(item.introduction || guide) && (
        <section className="product-about" aria-labelledby="ve-mon">
          <div className="container">
            <h2 id="ve-mon">Về {item.name.toLowerCase()}</h2>
            {item.introduction
              ? <RichTextContent className="menu-item-introduction-content" content={item.introduction} />
              : <dl>{guide.about.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl>}
          </div>
        </section>
      )}

      <section className="product-reviews"><div className="container"><MenuReviews menuId={item.id} menuName={item.name} /></div></section>
    </>
  );
}
