import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useOrder } from "../context/OrderContext.jsx";
import { useApiResource } from "../api.js";
import MenuItemSidebar from "../components/MenuItemSidebar.jsx";
import MenuReviews from "../components/MenuReviews.jsx";
import { RichTextContent } from "../components/RichTextEditor.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import SeoMetadata from "../components/SeoMetadata.jsx";
import NotFoundPage from "./NotFoundPage.jsx";
import { getMenuCategoryLabel, isIllustration, isShopCategory } from "../menuCategories.js";
import { getMenuItemPath } from "../menuSlug.js";
import { ADDRESS, TOPPING_NOTE } from "../cafe.js";
import { menuItemMeta } from "../seo.js";

export default function MenuItemPage() {
  const { slug } = useParams();
  const { addToOrder } = useOrder();
  const { user } = useAuth();
  const { data: items, loading, error } = useApiResource("/menu");
  const {
    data: blogPosts,
    loading: blogLoading,
    error: blogError,
  } = useApiResource("/blog");
  const item = items.find(
    (menuItem) => getMenuItemPath(menuItem).split("/").at(-1) === slug,
  );
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const galleryImages = item?.galleryImages?.length
    ? item.galleryImages
    : item
      ? [{ url: item.image, alt: item.imageAlt }]
      : [];

  useEffect(() => {
    setSelectedImageIndex(0);
  }, [item?.id]);

  if (loading || error) {
    return (
      <section className="menu-section menu-item-section">
        <div className="container">
          <ResourceStatus loading={loading} error={error} />
        </div>
      </section>
    );
  }
  if (!item) return <NotFoundPage />;

  const isShopItem = isShopCategory(item.category);
  const catalogPath = isShopItem ? "/shop" : "/menu";
  const catalogLabel = isShopItem ? "Cửa hàng" : "Menu";
  const itemType = isShopItem ? "vật phẩm" : "món";
  const isSoldOut = item.status === "soldout";
  const bestSellerItems = items.filter(
    (menuItem) =>
      Boolean(menuItem.bestSeller) &&
      isShopCategory(menuItem.category) === isShopItem &&
      menuItem.id !== item.id,
  );
  const sameCategoryItems = items
    .filter(
      (menuItem) =>
        menuItem.category === item.category && menuItem.id !== item.id,
    )
    .sort((left, right) => Number(right.bestSeller) - Number(left.bestSeller))
    .slice(0, 3);
  const suggestedItems = [
    ...sameCategoryItems,
    ...items.filter(
      (menuItem) =>
        isShopCategory(menuItem.category) === isShopItem &&
        menuItem.category !== item.category &&
        menuItem.id !== item.id &&
        !sameCategoryItems.some((suggestion) => suggestion.id === menuItem.id),
    ),
  ].slice(0, 3);
  return (
    <>
      <SeoMetadata meta={menuItemMeta(item)} />
      <section
        className="menu-item-section"
        id={isShopItem ? "chi-tiet-vat-pham" : "chi-tiet-mon"}
        data-section-label={isShopItem ? "Chi tiết vật phẩm" : "Chi tiết món"}
      >
        <div className="container">
          <nav className="menu-breadcrumb" aria-label="Điều hướng">
            <Link to="/">Trang chủ</Link>
            <span aria-hidden="true">/</span>
            <Link to={catalogPath}>{catalogLabel}</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{item.name}</span>
          </nav>
          <div
            className={`menu-item-page-layout${user?.role === "admin" ? " is-admin" : ""}`}
          >
            <div className="menu-item-main">
              <article className="menu-item-detail">
                <div className="menu-item-gallery">
                  <div className="menu-item-image-wrap">
                    <img
                      src={galleryImages[selectedImageIndex].url}
                      alt={galleryImages[selectedImageIndex].alt}
                    />
                  </div>
                  {isIllustration(galleryImages[selectedImageIndex].url) && (
                    <span className="product-image-credit">Hình minh hoạ</span>
                  )}
                  {galleryImages.length > 1 && (
                    <div
                      className="menu-item-gallery-thumbnails"
                      aria-label="Thư viện hình ảnh sản phẩm"
                    >
                      {galleryImages.map((galleryImage, index) => (
                        <button
                          aria-label={`Xem hình ${index + 1}: ${galleryImage.alt}`}
                          aria-pressed={selectedImageIndex === index}
                          className={selectedImageIndex === index ? "is-selected" : ""}
                          key={`${galleryImage.url}-${index}`}
                          onClick={() => {
                            setSelectedImageIndex(index);
                          }}
                          type="button"
                        >
                          <img src={galleryImage.url} alt="" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="menu-item-copy">
                  <span className="eyebrow">
                    {getMenuCategoryLabel(item.category)}
                  </span>
                  <h1>{item.name}</h1>
                  {Boolean(item.bestSeller) && (
                    <span className="best-seller-badge">
                      Bán chạy
                    </span>
                  )}
                  {item.englishName && (
                    <p className="menu-item-english" lang="en">{item.englishName}</p>
                  )}
                  {item.description && (
                    <p className="menu-item-description">{item.description}</p>
                  )}
                  <p className="menu-item-price">
                    {item.price.toLocaleString("vi-VN")}đ
                  </p>
                  <p className="menu-item-location">
                    {isShopItem
                      ? `Đặt trước trên web, nhận tại quán: ${ADDRESS}.`
                      : `${TOPPING_NOTE}. Dùng tại quán hoặc mang đi, ở ${ADDRESS}.`}
                  </p>
                  <div className="menu-item-actions">
                    <button
                      className="button"
                      type="button"
                      disabled={isSoldOut}
                      onClick={() => addToOrder(item, true)}
                    >
                      {isSoldOut
                        ? "Tạm hết"
                        : isShopItem
                          ? "Thêm vào giỏ hàng"
                          : "Thêm vào đơn"}
                    </button>
                    <Link className="text-link" to={catalogPath}>
                      ← Quay lại {catalogLabel.toLowerCase()}
                    </Link>
                    {user?.role === "admin" && (
                      <Link
                        className="text-link"
                        to={`/admin/menu?edit=${encodeURIComponent(item.id)}#admin-product-form`}
                      >
                        Chỉnh sửa sản phẩm →
                      </Link>
                    )}
                  </div>
                </div>
              </article>
              {item.introduction && (
              <section
                className="menu-item-introduction"
                id={isShopItem ? "gioi-thieu-vat-pham" : "gioi-thieu-mon"}
                data-section-label={`Giới thiệu ${itemType}`}
                aria-labelledby="menu-introduction-heading"
              >
                <span className="eyebrow">
                  {isShopItem ? "Về sản phẩm" : "Về món này"}
                </span>
                <h2 id="menu-introduction-heading">Tìm hiểu về {item.name}</h2>
                <RichTextContent
                  className="menu-item-introduction-content"
                  content={item.introduction}
                />
              </section>
              )}
              <MenuReviews
                menuId={item.id}
                menuName={item.name}
              />
              {bestSellerItems.length > 0 && (
                <section
                  className="best-seller-recommendations"
                  id={isShopItem ? "vat-pham-yeu-thich" : "mon-ban-chay"}
                  data-section-label={isShopItem ? "Sản phẩm bán chạy" : "Món bán chạy"}
                  aria-labelledby="best-seller-heading"
                >
                  <div className="best-seller-heading">
                    <div>
                      <span className="eyebrow">Khách hay gọi</span>
                      <h2 id="best-seller-heading">
                        {isShopItem ? "Sản phẩm bán chạy" : "Món bán chạy"}
                      </h2>
                    </div>
                    <Link className="text-link" to={catalogPath}>
                      Xem toàn bộ {catalogLabel.toLowerCase()} →
                    </Link>
                  </div>
                  <div className="best-seller-grid">
                    {bestSellerItems.map((recommendedItem) => (
                      <Link
                        className="best-seller-card"
                        key={recommendedItem.id}
                        to={getMenuItemPath(recommendedItem)}
                      >
                        <img
                          src={recommendedItem.image}
                          alt={recommendedItem.imageAlt}
                          loading="lazy"
                        />
                        <div>
                          <span className="best-seller-badge">Bán chạy</span>
                          <h3>{recommendedItem.name}</h3>
                          <span className="price">
                            {recommendedItem.price.toLocaleString("vi-VN")}đ
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </div>
            <MenuItemSidebar
              products={suggestedItems}
              blogPosts={Array.isArray(blogPosts) ? blogPosts : []}
              blogLoading={blogLoading}
              blogError={blogError}
            />
          </div>
        </div>
      </section>
    </>
  );
}
