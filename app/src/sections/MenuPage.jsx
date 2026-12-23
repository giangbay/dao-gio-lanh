import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useApiResource } from "../api.js";
import DrinkCard from "../components/DrinkCard.jsx";
import { GroupStoryTeaser } from "../components/GroupStory.jsx";
import Icon from "../components/Icon.jsx";
import MenuBar from "../components/MenuBar.jsx";
import { Photo } from "../components/Photo.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import { useOrder } from "../context/OrderContext.jsx";
import { useSite } from "../context/SiteContext.jsx";
import { HOURS_LABEL, TOPPING_NOTE } from "../cafe.js";
import { formatPrice } from "../format.js";
import { BEVERAGE_CATEGORIES, getMenuCategoryLabel, isIllustration, isShopCategory } from "../menuCategories.js";
import { PHOTOS } from "../photos.js";
import { tableLabel } from "../tableLabel.js";
import { useGradual } from "../useGradual.js";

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

const SORTS = {
  menu: { label: "Theo menu quán" },
  low: { label: "Giá thấp đến cao", compare: (a, b) => a.price - b.price },
  high: { label: "Giá cao đến thấp", compare: (a, b) => b.price - a.price },
};

/** Nhóm đang nằm ở đầu khung nhìn, để thanh nhóm món sáng đúng chỗ khi khách cuộn. */
function useCurrentGroup(groups, isGrouped) {
  const [current, setCurrent] = useState(groups[0]?.value);
  useEffect(() => {
    const main = document.querySelector(".app-main");
    if (!main || !isGrouped || groups.length === 0) return undefined;
    const observer = new IntersectionObserver(
      (entries) => entries.forEach(({ isIntersecting, target }) => isIntersecting && setCurrent(target.dataset.group)),
      { root: main, rootMargin: "-25% 0px -65% 0px" },
    );
    main.querySelectorAll("[data-group]").forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [groups, isGrouped]);
  return current;
}

export default function MenuPage() {
  const { data: items, loading, error } = useApiResource("/menu");
  const { isKnown, orderingOpen, orderingMessage, hasShop } = useSite();
  const { table, tableProblem, leaveTable } = useOrder();
  const [searchQuery, setSearchQuery] = useState("");
  const [sort, setSort] = useState("menu");
  const drinks = useMemo(() => items.filter((item) => !isShopCategory(item.category)), [items]);
  const query = normalizeText(searchQuery);

  const groups = useMemo(
    () => BEVERAGE_CATEGORIES.map((category) => ({ ...category, items: drinks.filter((item) => item.category === category.value) }))
      .filter((group) => group.items.length > 0),
    [drinks],
  );
  // Đang tìm hoặc xếp theo giá thì gộp thành một danh sách; bình thường xếp theo nhóm như menu ở quán.
  const flatList = useMemo(() => {
    if (!query && sort === "menu") return null;
    const matched = drinks.filter((item) =>
      normalizeText(`${item.name} ${item.englishName} ${item.description} ${getMenuCategoryLabel(item.category)}`).includes(query));
    return SORTS[sort].compare ? [...matched].sort(SORTS[sort].compare) : matched;
  }, [drinks, query, sort]);
  const currentGroup = useCurrentGroup(groups, !flatList);

  // Liên kết cũ kiểu /menu#nhom-tea, có thể khách đã lưu: đưa sang trang riêng của nhóm.
  // Máy chủ không thấy phần sau dấu #, nên chỉ chuyển khi trang đã chạy, không đổi nội dung lần vẽ đầu.
  const { hash } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const oldGroup = /^#nhom-(\w+)$/.exec(hash)?.[1];
    const moved = BEVERAGE_CATEGORIES.find(({ value }) => value === oldGroup);
    if (moved) navigate(moved.path, { replace: true });
  }, [hash, navigate]);

  const shownGroups = useGradual(groups.length, 1);
  return (
    <>
      <MenuBar groups={groups} current={flatList ? null : currentGroup}>
        <label className="menu-sort-by">
          <span className="visually-hidden">Sắp xếp</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            {Object.entries(SORTS).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </MenuBar>

      <section className="menu-head" id="thuc-don" aria-labelledby="menu-heading">
        <Photo photo={PHOTOS.barCorner} sizes="100vw" loading="eager" fetchPriority="high" alt="" />
        <div className="container">
          <h1 id="menu-heading">Menu và bảng giá Cafe 448</h1>
          <p>Chọn món trên web, ghé quán nhận hoặc nhờ mang ra bàn, trả tiền tại quầy. {TOPPING_NOTE}.</p>
          <label className="menu-find">
            <span className="visually-hidden">Tìm món</span>
            <Icon name="search" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Tìm món, ví dụ: ca phe muoi, mango"
            />
          </label>
        </div>
      </section>

      <section className="menu-body" id="menu-catalog" aria-label="Danh sách món">
        <div className="container">
          {table && (
            <p className="menu-table" role="status">
              <span className="plate">{table.name}</span>
              <span><strong>Bạn đang ngồi ở {tableLabel(table.name)}</strong>Chọn món rồi bấm gọi, quán mang ra bàn.</span>
              <button className="text-link" type="button" onClick={leaveTable}>Không phải</button>
            </p>
          )}
          {tableProblem && <p className="menu-notice" role="status"><Icon name="seat" /> {tableProblem}</p>}
          {isKnown && !orderingOpen && <p className="menu-notice" role="status"><Icon name="clock" /> {orderingMessage}</p>}
          <ResourceStatus loading={loading} error={error} />
          {flatList ? (
            <>
              <p className="menu-found" aria-live="polite">
                {flatList.length} món{query && ` khớp với “${searchQuery.trim()}”`}
              </p>
              {flatList.length > 0 ? (
                <div className="drink-grid is-fans">
                  {flatList.map((item, index) => <DrinkCard isFan item={item} headingLevel="h2" order={index} key={item.id} />)}
                </div>
              ) : (
                <p className="menu-empty">
                  Chưa có món nào như vậy.{" "}
                  <button type="button" className="text-link" onClick={() => setSearchQuery("")}>Xem cả menu</button>
                </p>
              )}
            </>
          ) : (
            groups.slice(0, shownGroups).map((group, groupIndex) => (
              <section className="menu-group" id={group.slug} data-group={group.value} key={group.value} aria-labelledby={`ten-${group.slug}`}>
                <header>
                  <h2 id={`ten-${group.slug}`}><Link to={group.path}>{group.label}</Link></h2>
                  <p>{group.items.length} món, từ {formatPrice(Math.min(...group.items.map((item) => item.price)))}</p>
                </header>
                <div className="drink-grid is-fans">
                  {group.items.map((item, index) => (
                    <DrinkCard isFan item={item} order={index} key={item.id} loading={groupIndex === 0 && index < 4 ? "eager" : "lazy"} />
                  ))}
                </div>
                <GroupStoryTeaser category={group} />
              </section>
            ))
          )}
          {drinks.some((item) => isIllustration(item.image)) && (
            <p className="menu-photo-note">Ảnh món là ảnh minh hoạ, ly thật ở quán có thể khác đôi chút.</p>
          )}
        </div>
      </section>

      <section className="menu-end">
        <div className="container">
          <div>
            <h2>Ngồi quầy là thấy pha từng ly</h2>
            <p>
              Máy xay, máy pha và tủ mát trái cây nằm ngay sau quầy bar tầng 1.
              Web nhận đơn {HOURS_LABEL} mỗi ngày; cần dặn gì, bạn ghi trong đơn.
            </p>
            <div className="hero-448-actions">
              <Link className="button" to="/space">Xem chỗ ngồi</Link>
              {hasShop && <Link className="button button-outline" to="/shop">Xem cửa hàng</Link>}
            </div>
          </div>
          <Photo photo={PHOTOS.grinder} sizes="(max-width: 760px) 100vw, 360px" width={800} />
          <Photo photo={PHOTOS.bar} sizes="(max-width: 760px) 100vw, 360px" width={800} />
        </div>
      </section>
    </>
  );
}
