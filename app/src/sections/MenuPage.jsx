import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useApiResource } from "../api.js";
import ResourceStatus from "../components/ResourceStatus.jsx";
import { BEVERAGE_CATEGORIES, getMenuCategoryLabel, isIllustration, isShopCategory } from "../menuCategories.js";
import { getMenuItemPath } from "../menuSlug.js";
import { useOrder } from "../context/OrderContext.jsx";
import { useSite } from "../context/SiteContext.jsx";
import { Photo } from "../components/Photo.jsx";
import { HOURS_LABEL, TOPPING_NOTE } from "../cafe.js";
import { PHOTOS, photoSrc } from "../photos.js";

const BAR_NOTES = [
  { title: "Máy xay và máy pha ngay ở quầy", text: "Ngồi quầy bar tầng 1 là thấy cà phê được xay và pha.", photo: PHOTOS.grinder },
  { title: "Tủ mát trái cây cạnh quầy", text: "Trái cây cho nước ép và sinh tố nằm trong tủ mát phía sau quầy.", photo: PHOTOS.bar },
  { title: "Mang lên tầng 2", text: "Gọi ở quầy, rồi chọn sofa hoặc bàn gỗ ở tầng trên.", photo: PHOTOS.sofa },
];

const SORT_OPTIONS = [
  { value: "default", label: "Theo menu quán" },
  { value: "price-asc", label: "Giá thấp đến cao" },
  { value: "price-desc", label: "Giá cao đến thấp" },
];
const BEST_SELLER_SORT = { value: "best-seller", label: "Bán chạy trước" };

// Bỏ dấu tiếng Việt để "ca phe" vẫn tìm ra "Cà phê".
function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function sortItems(items, sortBy) {
  const sorted = [...items];
  if (sortBy === "price-asc") sorted.sort((a, b) => a.price - b.price);
  if (sortBy === "price-desc") sorted.sort((a, b) => b.price - a.price);
  if (sortBy === "best-seller") {
    sorted.sort((a, b) => Number(Boolean(b.bestSeller)) - Number(Boolean(a.bestSeller)));
  }
  return sorted;
}

function MenuCard({ item, onAdd }) {
  return (
    <article className="menu-card">
      <Link
        className="menu-card-link"
        to={getMenuItemPath(item)}
        aria-label={`Xem chi tiết ${item.name}`}
      >
        <img src={item.image} alt={item.imageAlt} width="400" height="400" loading="lazy" />
        <div className="menu-card-body">
          <div className="menu-card-title">
            <div className="menu-card-name">
              <h2>{item.name}</h2>
              {Boolean(item.bestSeller) && (
                <span className="best-seller-badge">Bán chạy</span>
              )}
            </div>
            <span className="price">{item.price.toLocaleString("vi-VN")}đ</span>
          </div>
          <p>{item.description || <span lang="en">{item.englishName}</span>}</p>
          <span className="menu-card-more">Xem chi tiết món <span aria-hidden="true">→</span></span>
        </div>
      </Link>
      <button
        className="menu-card-add"
        type="button"
        disabled={item.status === "soldout"}
        onClick={() => onAdd(item, true)}
      >
        {item.status === "soldout" ? "Tạm hết" : "Chọn món"}
      </button>
    </article>
  );
}

export default function MenuPage() {
  const { data: items, loading, error } = useApiResource("/menu");
  const { addToOrder } = useOrder();
  const { isKnown, orderingOpen, orderingMessage, hasShop } = useSite();
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("default");
  const beverageItems = useMemo(
    () => items.filter((item) => !isShopCategory(item.category)),
    [items],
  );
  const normalizedQuery = normalizeText(searchQuery);
  const visibleItems = useMemo(() => {
    const inCategory =
      selectedCategory === "all"
        ? beverageItems
        : beverageItems.filter((item) => item.category === selectedCategory);
    const matched = normalizedQuery
      ? inCategory.filter((item) =>
          normalizeText(
            `${item.name} ${item.englishName} ${item.description} ${getMenuCategoryLabel(item.category)}`,
          ).includes(normalizedQuery),
        )
      : inCategory;
    return sortItems(matched, sortBy);
  }, [beverageItems, selectedCategory, normalizedQuery, sortBy]);
  const sortOptions = beverageItems.some((item) => item.bestSeller)
    ? [SORT_OPTIONS[0], BEST_SELLER_SORT, ...SORT_OPTIONS.slice(1)]
    : SORT_OPTIONS;
  const hasIllustrations = visibleItems.some((item) => isIllustration(item.image));

  return (
    <>
      <section
        className="menu-hero"
        style={{ "--menu-hero-image": `url("${photoSrc(PHOTOS.barCorner, 1200)}")` }}
        id="thuc-don"
        data-section-label="Menu Cafe 448"
        aria-labelledby="menu-page-heading"
      >
        <div className="menu-hero-copy container">
          <span className="eyebrow">Cafe 448 · 448 Tây Sơn</span>
          <h1 id="menu-page-heading">Menu và bảng giá Cafe 448</h1>
          <p>
            Cà phê, nước ép, sinh tố, trà và sữa chua. Chọn món trên web, ghé
            quán nhận hoặc nhờ mang ra bàn, trả tiền tại quầy.
          </p>
          <div className="menu-hero-actions">
            <Link className="button" to="/menu#menu-catalog">Chọn món ↓</Link>
            {hasShop && <Link className="text-link" to="/shop">Xem cửa hàng →</Link>}
          </div>
        </div>
      </section>
      <section
        className="menu-section"
        id="menu-catalog"
        data-section-label="Chọn món"
        aria-labelledby="menu-catalog-heading"
      >
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="eyebrow">{`Nhận đơn ${HOURS_LABEL} mỗi ngày`}</span>
              <h2 id="menu-catalog-heading">Chọn món bạn thích.</h2>
            </div>
            <p>{`Đặt trước để nhận tại quán hoặc chọn dùng tại bàn. ${TOPPING_NOTE}.`}</p>
          </div>
          {isKnown && !orderingOpen && (
            <p className="ordering-notice" role="status">{orderingMessage}</p>
          )}
          <ResourceStatus loading={loading} error={error} />
          {!loading && !error && (
            <>
              <nav className="menu-category-nav" aria-label="Nhóm món">
                <button
                  type="button"
                  aria-pressed={selectedCategory === "all"}
                  onClick={() => setSelectedCategory("all")}
                >
                  Tất cả <span>{beverageItems.length}</span>
                </button>
                {BEVERAGE_CATEGORIES.map((category) => {
                  const count = beverageItems.filter(
                    (item) => item.category === category.value,
                  ).length;
                  return (
                    <button
                      type="button"
                      key={category.value}
                      aria-pressed={selectedCategory === category.value}
                      onClick={() => setSelectedCategory(category.value)}
                    >
                      {category.label} <span>{count}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="menu-toolbar">
                <label className="menu-search">
                  <span className="visually-hidden">Tìm món</span>
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16">
                    <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
                    <path d="m20 20-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Tìm món, ví dụ: ca phe muoi, mango…"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="menu-search-clear"
                      onClick={() => setSearchQuery("")}
                      aria-label="Xoá từ khoá tìm kiếm"
                    >
                      ×
                    </button>
                  )}
                </label>
                <label className="menu-sort">
                  <span>Sắp xếp</span>
                  <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                    {sortOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="menu-result-count" aria-live="polite">
                  {visibleItems.length} món
                  {normalizedQuery ? ` cho “${searchQuery.trim()}”` : ""}
                </p>
              </div>
              {hasIllustrations && (
                <p className="illustration-note">
                  Hình vẽ là hình minh hoạ, ảnh thật của từng món sẽ được cập nhật sau.
                </p>
              )}
              {visibleItems.length > 0 ? (
                <div className="menu-grid">
                  {visibleItems.map((item) => (
                    <MenuCard item={item} key={item.id} onAdd={addToOrder} />
                  ))}
                </div>
              ) : (
                <div className="menu-category-empty">
                  <span className="eyebrow">
                    {getMenuCategoryLabel(selectedCategory)}
                  </span>
                  {normalizedQuery ? (
                    <>
                      <p>Chưa có món nào khớp với “{searchQuery.trim()}”.</p>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => setSearchQuery("")}
                      >
                        Xoá tìm kiếm
                      </button>
                    </>
                  ) : (
                    <p>Danh mục này đang được cập nhật. Mời bạn quay lại sau nhé.</p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </section>
      <section
        className="menu-brew-section"
        id="quay-bar"
        data-section-label="Quầy bar của quán"
        aria-labelledby="menu-origin-heading"
      >
        <div className="container">
          <header className="menu-brew-heading">
            <span className="eyebrow">Ở quầy bar tầng 1</span>
            <h2 id="menu-origin-heading">Ngồi quầy là thấy pha từng ly.</h2>
            <p>Muốn thêm topping hay cần dặn gì, bạn ghi chú trong đơn hoặc nói với quán khi nhận.</p>
          </header>
          <ul className="menu-brew-steps is-three">
            {BAR_NOTES.map((item) => (
              <li key={item.title}>
                <Photo photo={item.photo} sizes="(max-width: 760px) 100vw, 33vw" width={800} />
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </li>
            ))}
          </ul>
          <div className="menu-brew-footer">
            <Link className="text-link" to="/space">Xem không gian quán →</Link>
          </div>
        </div>
      </section>
    </>
  );
}
