import { useState } from "react";
import { Link } from "react-router-dom";
import { useApiResource } from "../api.js";
import { useOrder } from "../context/OrderContext.jsx";
import { isShopCategory, SHOP_CATEGORIES } from "../menuCategories.js";
import { getMenuItemPath } from "../menuSlug.js";
import ResourceStatus from "../components/ResourceStatus.jsx";
import { ADDRESS } from "../cafe.js";
import { Photo } from "../components/Photo.jsx";
import { PHOTOS } from "../photos.js";

function ShopProductCard({ item, onAdd }) {
  return (
    <article className="shop-product-card">
      <Link
        className="shop-product-image"
        to={getMenuItemPath(item)}
        aria-label={`Xem chi tiết ${item.name}`}
      >
        <img src={item.image} alt={item.imageAlt} loading="lazy" />
        <span>{SHOP_CATEGORIES.find((category) => category.value === item.category)?.label}</span>
      </Link>
      <div className="shop-product-copy">
        <div className="shop-product-heading">
          <h2>
            <Link to={getMenuItemPath(item)}>{item.name}</Link>
          </h2>
          <strong>{item.price.toLocaleString("vi-VN")}đ</strong>
        </div>
        <p>{item.description}</p>
        <div className="shop-product-actions">
          <Link className="text-link" to={getMenuItemPath(item)}>
            Chi tiết <span aria-hidden="true">↗</span>
          </Link>
          <button className="button" type="button" disabled={item.status === "soldout"} onClick={() => onAdd(item, true)}>
            {item.status === "soldout" ? "Tạm hết" : "Thêm vào giỏ"}
          </button>
        </div>
      </div>
    </article>
  );
}

export default function ShopPage() {
  const { data: items, loading, error } = useApiResource("/menu");
  const { addToOrder, cartCount, setIsOrderPanelOpen } = useOrder();
  const [selectedCategory, setSelectedCategory] = useState("all");
  const products = items.filter((item) => isShopCategory(item.category));
  const visibleProducts =
    selectedCategory === "all"
      ? products
      : products.filter((item) => item.category === selectedCategory);

  return (
    <>
      <section
        className="shop-hero"
        id="shop-intro"
        data-section-label="Cửa hàng"
        aria-labelledby="shop-heading"
      >
        <div className="shop-hero-copy">
          <span className="eyebrow">Cafe 448 · Mang về nhà</span>
          <h1 id="shop-heading">Cửa hàng Cafe 448</h1>
          <p>Đặt trước trên web, nhận và trả tiền tại quán.</p>
          <Link className="button" to="/shop#shop-products">
            Xem sản phẩm <span aria-hidden="true">↓</span>
          </Link>
          <p className="shop-hero-note">{ADDRESS}</p>
        </div>
        <div className="shop-hero-image">
          <Photo photo={PHOTOS.dolls} loading="eager" />
        </div>
      </section>

      <section
        className="shop-products-section"
        id="shop-products"
        data-section-label="Sản phẩm"
        aria-labelledby="shop-products-heading"
      >
        <div className="shop-content container">
          <header className="shop-section-heading">
            <div>
              <span className="eyebrow">Đang có tại quán</span>
              <h2 id="shop-products-heading">Chọn món mang về.</h2>
            </div>
            <button
              className="shop-cart-link"
              type="button"
              onClick={() => setIsOrderPanelOpen(true)}
              disabled={cartCount === 0}
            >
              Giỏ hàng <span>{cartCount}</span>
            </button>
          </header>

          <nav className="shop-category-nav" aria-label="Danh mục cửa hàng">
            <button
              type="button"
              aria-pressed={selectedCategory === "all"}
              onClick={() => setSelectedCategory("all")}
            >
              Tất cả <span>{products.length}</span>
            </button>
            {SHOP_CATEGORIES.map((category) => (
              <button
                type="button"
                key={category.value}
                aria-pressed={selectedCategory === category.value}
                onClick={() => setSelectedCategory(category.value)}
              >
                {category.label}
                <span>
                  {products.filter((item) => item.category === category.value).length}
                </span>
              </button>
            ))}
          </nav>

          <ResourceStatus loading={loading} error={error} />
          {!loading && !error && visibleProducts.length > 0 && (
            <div className="shop-product-grid">
              {visibleProducts.map((item) => (
                <ShopProductCard item={item} key={item.id} onAdd={addToOrder} />
              ))}
            </div>
          )}
          {!loading && !error && visibleProducts.length === 0 && (
            <div className="shop-empty-state">
              <span className="eyebrow">Chưa có sản phẩm</span>
              <p>Nhóm này chưa có sản phẩm. Bạn xem menu đồ uống trong lúc chờ nhé.</p>
              <Link className="text-link" to="/menu">Xem menu →</Link>
            </div>
          )}
        </div>
      </section>

      <section
        className="shop-pickup-section"
        id="shop-pickup"
        data-section-label="Nhận hàng tại quán"
        aria-labelledby="shop-pickup-heading"
      >
        <div className="shop-pickup-card container">
          <span className="eyebrow">Đặt trên web · Nhận tại quán</span>
          <h2 id="shop-pickup-heading">Đặt trước, ghé quán nhận.</h2>
          <p>
            Bạn nhận và trả tiền tại 448 Tây Sơn. Web chưa có giao tận nơi.
          </p>
          <div className="shop-pickup-actions">
            <Link className="button" to="/visit">Xem đường đến quán</Link>
            <Link className="text-link" to="/chinh-sach">Cách đặt và nhận →</Link>
          </div>
        </div>
      </section>
    </>
  );
}
