import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useApiResource } from "../api.js";
import { ADDRESS, TOPPING_NOTE } from "../cafe.js";
import BlogCard from "../components/BlogCard.jsx";
import DrinkCard, { AddButton } from "../components/DrinkCard.jsx";
import Icon from "../components/Icon.jsx";
import MenuReviews from "../components/MenuReviews.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import { RichTextContent } from "../components/RichTextEditor.jsx";
import SeoMetadata from "../components/SeoMetadata.jsx";
import { DrinkPhoto } from "../components/StockPhoto.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useOrder } from "../context/OrderContext.jsx";
import { formatPrice } from "../format.js";
import { getMenuCategory, isShopCategory } from "../menuCategories.js";
import { getMenuItemPath } from "../menuSlug.js";
import { productPhotos } from "../productGuides.js";
import { menuItemMeta } from "../seo.js";
import { creditOf, stockPhotoOf } from "../stockPhotos.js";
import NotFoundPage from "./NotFoundPage.jsx";
import ProductPage from "./ProductPage.jsx";

const PLAIN = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

/** Bài viết có nhắc tên món hoặc cùng loại lên trước, còn lại lấy bài mới. */
function relatedPosts(posts, item) {
  const words = PLAIN(item.name).split(" ").filter((word) => word.length > 1);
  const score = (post) => {
    const text = PLAIN(`${post.title} ${post.description}`);
    return words.filter((word) => text.includes(word)).length;
  };
  return [...posts].sort((a, b) => score(b) - score(a)).slice(0, 3);
}

export default function MenuItemPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { cartCount, setIsOrderPanelOpen } = useOrder();
  const { data: items, loading, error } = useApiResource("/menu");
  const { data: posts } = useApiResource("/blog");
  const [selected, setSelected] = useState(0);
  const item = items.find((entry) => getMenuItemPath(entry).split("/").at(-1) === slug);
  useEffect(() => setSelected(0), [item?.id]);

  if (loading || error) {
    return <section className="item-page"><div className="container"><ResourceStatus loading={loading} error={error} /></div></section>;
  }
  if (!item) return <NotFoundPage />;
  // Bố cục mới dành cho món đã có từ ba ảnh. Hiện mới có món làm mẫu; duyệt xong sẽ áp dụng cho mọi món.
  if (productPhotos(item).length >= 3) return <ProductPage item={item} items={items} posts={relatedPosts(posts, item)} />;

  const isShopItem = isShopCategory(item.category);
  const catalog = isShopItem ? { path: "/shop", label: "Cửa hàng" } : { path: "/menu", label: "Menu" };
  const gallery = item.galleryImages.length ? item.galleryImages : [{ url: item.image, alt: item.imageAlt }];
  const shown = gallery[selected] ?? gallery[0];
  const credit = stockPhotoOf(shown.url);
  const neighbours = items.filter((entry) => entry.id !== item.id && isShopCategory(entry.category) === isShopItem);
  const suggestions = [
    ...neighbours.filter((entry) => entry.category === item.category),
    ...neighbours.filter((entry) => entry.category !== item.category),
  ].slice(0, 4);

  return (
    <>
      <SeoMetadata meta={menuItemMeta(item)} />
      <section className="item-page" id="chi-tiet-mon">
        <div className="container">
          <nav className="crumbs" aria-label="Điều hướng">
            <Link to={catalog.path}>{catalog.label}</Link>
            <Icon name="chevron" />
            <Link to={getMenuCategory(item.category)?.path ?? catalog.path}>{getMenuCategory(item.category)?.label}</Link>
          </nav>
          <article className="item">
            <div className="item-photo">
              <DrinkPhoto item={{ image: shown.url, imageAlt: shown.alt }} sizes="(max-width: 860px) 100vw, 560px" loading="eager" fetchPriority="high" key={shown.url} />
              {credit && (
                <small>
                  Ảnh minh hoạ: <a href={credit.link} target="_blank" rel="noopener noreferrer">{creditOf(credit)}</a>
                </small>
              )}
              {gallery.length > 1 && (
                <div className="item-thumbs" aria-label="Các ảnh của món">
                  {gallery.map((image, index) => (
                    <button key={image.url} type="button" aria-pressed={index === selected} aria-label={`Xem ảnh ${index + 1}: ${image.alt}`} onClick={() => setSelected(index)}>
                      <img src={image.url} alt="" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="item-copy">
              <h1>{item.name}</h1>
              {item.englishName && <p className="item-english" lang="en">{item.englishName}</p>}
              <p className="item-price">{formatPrice(item.price)}</p>
              {item.description && <p className="item-lead">{item.description}</p>}
              <div className="hero-448-actions">
                <AddButton item={item}>Thêm vào giỏ</AddButton>
                {cartCount > 0 && (
                  <button className="button button-outline" type="button" onClick={() => setIsOrderPanelOpen(true)}>
                    <Icon name="bag" /> Xem giỏ, {cartCount} món
                  </button>
                )}
              </div>
              <ul className="item-notes">
                {!isShopItem && <li><Icon name="plus" /> {TOPPING_NOTE}, ghi trong đơn hoặc nói ở quầy</li>}
                <li><Icon name="cup" /> {isShopItem ? "Đặt trước trên web, nhận tại quán" : "Dùng tại quán hoặc mang đi"}</li>
                <li><Icon name="pin" /> {ADDRESS}</li>
              </ul>
              {user?.role === "admin" && (
                <Link className="text-link" to={`/admin/menu?edit=${encodeURIComponent(item.id)}`}>Sửa món này trong trang quản trị</Link>
              )}
            </div>
          </article>
          {item.introduction && (
            <section className="item-about" aria-labelledby="ve-mon">
              <h2 id="ve-mon">Về {item.name}</h2>
              <RichTextContent className="menu-item-introduction-content" content={item.introduction} />
            </section>
          )}
        </div>
      </section>
      {suggestions.length > 0 && (
        <section className="home-block is-mist" aria-labelledby="goi-y">
          <div className="container">
            <header className="block-head">
              <h2 id="goi-y">Gọi thêm món khác</h2>
              <Link className="text-link" to={catalog.path}>Xem cả {catalog.label.toLowerCase()}</Link>
            </header>
            <div className="drink-grid">
              {suggestions.map((entry, index) => <DrinkCard item={entry} order={index} key={entry.id} />)}
            </div>
          </div>
        </section>
      )}
      <section className="home-block">
        <div className="container"><MenuReviews menuId={item.id} menuName={item.name} /></div>
      </section>
      {posts.length > 0 && !isShopItem && (
        <section className="home-block" aria-labelledby="doc-them">
          <div className="container">
            <header className="block-head"><h2 id="doc-them">Đọc thêm</h2><Link className="text-link" to="/blog">Tất cả bài viết</Link></header>
            <div className="story-grid">
              {relatedPosts(posts, item).map((post, index) => <BlogCard post={post} order={index} key={post.slug} />)}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
