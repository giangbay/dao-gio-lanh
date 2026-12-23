import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ADDRESS, HOURS_LABEL, TOPPING_PRICE } from "../cafe.js";
import BlogCard from "../components/BlogCard.jsx";
import Icon from "../components/Icon.jsx";
import MenuReviews from "../components/MenuReviews.jsx";
import PhotoStrip from "../components/PhotoStrip.jsx";
import { RichTextContent } from "../components/RichTextEditor.jsx";
import SeoMetadata from "../components/SeoMetadata.jsx";
import { DrinkPhoto } from "../components/StockPhoto.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useOrder } from "../context/OrderContext.jsx";
import { formatPrice } from "../format.js";
import { getMenuCategory, isShopCategory } from "../menuCategories.js";
import { getMenuItemPath } from "../menuSlug.js";
import { productGuide, productNeighbours, productPhotos, productTone, similarProducts } from "../productGuides.js";
import { menuItemMeta } from "../seo.js";

const MAX = 20;

/** Chọn số ly rồi thêm vào giỏ; nút ghi sẵn tổng tiền. */
function BuyRow({ item }) {
  const { addToOrder } = useOrder();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(0);
  const timer = useRef(0);
  const isSoldOut = item.status === "soldout";
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function add() {
    addToOrder(item, false, quantity);
    setAdded(quantity);
    setQuantity(1);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAdded(0), 1800);
  }

  return (
    <div className="buy">
      <div className="buy-count" role="group" aria-label="Số lượng">
        <button type="button" aria-label="Bớt một" disabled={quantity === 1 || isSoldOut} onClick={() => setQuantity(quantity - 1)}><Icon name="minus" /></button>
        <b key={quantity} aria-live="polite">{quantity}</b>
        <button type="button" aria-label="Thêm một" disabled={quantity === MAX || isSoldOut} onClick={() => setQuantity(quantity + 1)}><Icon name="plus" /></button>
      </div>
      <button className={`button buy-add${added ? " is-added" : ""}`} type="button" disabled={isSoldOut} onClick={add}>
        <Icon name={added ? "check" : "bag"} />
        {isSoldOut ? "Tạm hết" : added ? `Đã thêm ${added} vào giỏ` : <>Thêm vào giỏ <span>{formatPrice(item.price * quantity)}</span></>}
      </button>
    </div>
  );
}

/** Trang sản phẩm: ảnh, giá và nút đặt gọn trong một màn hình; phần đọc thêm nằm bên dưới. */
export default function ProductPage({ item, items, posts }) {
  const { user } = useAuth();
  const isShopItem = isShopCategory(item.category);
  const category = getMenuCategory(item.category);
  const guide = productGuide(item);
  const [before, after] = productNeighbours(item, items);
  const similar = similarProducts(item, items);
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

          <PhotoStrip key={item.id} photos={productPhotos(item)} label={`Ảnh ${item.name}`} />

          <div className="product-copy">
            <div className="product-name">
              <h1>{item.name}</h1>
              {item.englishName && <p lang="en">{item.englishName}</p>}
            </div>
            <p className="product-price">{formatPrice(item.price)}</p>
            {lead && <p className="product-lead">{lead}</p>}
            <BuyRow key={item.id} item={item} />
            <ul className="product-facts">
              {!isShopItem && <li><Icon name="plus" /><span>Topping {formatPrice(TOPPING_PRICE)} một phần, chọn trong giỏ</span></li>}
              <li><Icon name="cup" /><span>{isShopItem ? "Đặt trước, nhận tại quán" : "Mang đi hoặc dùng tại quán"}</span></li>
              <li><Icon name="pin" /><span>{ADDRESS}, {HOURS_LABEL}</span></li>
            </ul>
            {similar.items.length > 0 && (
              <div className="product-similar">
                <h2>{similar.title}</h2>
                <ul>
                  {similar.items.map((entry) => (
                    <li key={entry.id}>
                      <Link to={getMenuItemPath(entry)}>
                        <DrinkPhoto item={entry} sizes="64px" alt="" />
                        <span>{entry.name}<b>{formatPrice(entry.price)}</b></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {user?.role === "admin" && <Link className="text-link" to={`/admin/menu?edit=${encodeURIComponent(item.id)}`}>Sửa món này trong trang quản trị</Link>}
          </div>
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

      {posts.length > 0 && !isShopItem && (
        <section className="home-block" aria-labelledby="doc-them">
          <div className="container">
            <header className="block-head"><h2 id="doc-them">Đọc thêm</h2><Link className="text-link" to="/blog">Tất cả bài viết</Link></header>
            <div className="story-grid">{posts.map((post, index) => <BlogCard post={post} order={index} key={post.slug} />)}</div>
          </div>
        </section>
      )}
    </>
  );
}
