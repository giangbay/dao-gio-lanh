import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useApiResource } from "../api.js";
import ChalkBoard from "../components/menu/ChalkBoard.jsx";
import DrinkCard from "../components/menu/DrinkCard.jsx";
import { GroupStoryTeaser } from "../components/menu/GroupStory.jsx";
import Icon from "../components/common/Icon.jsx";
import MenuBar from "../components/menu/MenuBar.jsx";
import { Photo } from "../components/common/Photo.jsx";
import ResourceStatus from "../components/common/ResourceStatus.jsx";
import { useOrder } from "../context/OrderContext.jsx";
import { useSite } from "../context/SiteContext.jsx";
import { HOURS_LABEL, TOPPING_NOTE } from "../data/cafe.js";
import { formatPrice } from "../utils/format.js";
import { BEVERAGE_CATEGORIES, getMenuCategoryLabel, isIllustration, isShopCategory } from "../menuCategories.js";
import { PHOTOS } from "../photos.js";
import { tableLabel } from "../utils/tableLabel.js";
import { useScrollSpy } from "../hooks/useScrollSpy.js";
import { useGradual } from "../hooks/useGradual.js";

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

const BOARD = "bang-phan"; // /menu?xem=bang-phan mở thẳng bảng phấn
const noChange = () => () => {};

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
  // Máy chủ dựng trang theo đường dẫn, không thấy phần sau dấu ?, nên bảng phấn chỉ hiện khi trang đã chạy.
  const [params, setParams] = useSearchParams();
  const isRunning = useSyncExternalStore(noChange, () => true, () => false);
  const [isFresh, setIsFresh] = useState(false);
  const isBoard = isRunning && params.get("xem") === BOARD;
  function choose(view) {
    setIsFresh(view === BOARD);
    setSearchQuery("");
    setSort("menu");
    setParams(view ? { xem: view } : {}, { replace: true, preventScrollReset: true });
  }

  const spied = useScrollSpy(flatList || isBoard ? [] : groups.map(({ slug }) => slug), { hasHash: true });
  const currentGroup = groups.find(({ slug }) => slug === spied)?.value ?? groups[0]?.value;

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
      <MenuBar groups={groups} current={flatList || isBoard ? null : currentGroup}>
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
          {groups.length > 0 && (
            <div className="segmented menu-view" role="group" aria-label="Cách xem menu">
              <button type="button" aria-pressed={!isBoard} onClick={() => choose("")}>Xem ảnh món</button>
              <button type="button" aria-pressed={isBoard} onClick={() => choose(BOARD)}>Xem bảng giá</button>
            </div>
          )}
          {flatList ? (
            <>
              <p className="menu-found" aria-live="polite">
                {flatList.length} món{query && ` khớp với “${searchQuery.trim()}”`}
              </p>
              {flatList.length > 0 ? (
                <div className="card-grid">
                  {flatList.map((item, index) => <DrinkCard isFan item={item} headingLevel="h2" order={index} key={item.id} />)}
                </div>
              ) : (
                <p className="menu-empty">
                  Chưa có món nào như vậy.{" "}
                  <button type="button" className="text-link" onClick={() => setSearchQuery("")}>Xem cả menu</button>
                </p>
              )}
            </>
          ) : isBoard ? <ChalkBoard groups={groups} isFresh={isFresh} /> : (
            groups.slice(0, shownGroups).map((group, groupIndex) => (
              <section className="menu-group" id={group.slug} key={group.value} aria-labelledby={`ten-${group.slug}`}>
                <header>
                  <h2 id={`ten-${group.slug}`}><Link to={group.path}>{group.label}</Link></h2>
                  <p>{group.items.length} món, từ {formatPrice(Math.min(...group.items.map((item) => item.price)))}</p>
                </header>
                <div className="card-grid" style={{ "--count": group.items.length }}>
                  {group.items.map((item, index) => (
                    <DrinkCard isFan item={item} order={index} key={item.id} loading={groupIndex === 0 && index < 4 ? "eager" : "lazy"} />
                  ))}
                  <GroupStoryTeaser category={group} />
                </div>
              </section>
            ))
          )}
          {!isBoard && drinks.some((item) => isIllustration(item.image)) && (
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
