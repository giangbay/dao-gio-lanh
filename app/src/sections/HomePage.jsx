import { useEffect, useState } from "react";
import { useApiResource } from "../api.js";
import { TOPPING_NOTE } from "../cafe.js";
import ResourceStatus from "../components/ResourceStatus.jsx";
import { BEVERAGE_CATEGORIES, isShopCategory } from "../menuCategories.js";
import { partOfDay } from "../today.js";
import DrinkShelf from "./DrinkShelf.jsx";
import PickTray from "./PickTray.jsx";
import Balcony from "./house/Balcony.jsx";
import FloorRail from "./house/FloorRail.jsx";
import SecondFloor from "./house/SecondFloor.jsx";
import Stairs from "./house/Stairs.jsx";
import Street from "./house/Street.jsx";

const BOARD = ["Cà phê muối", "Trà đào cam sả", "Sinh tố xoài"];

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

/** Ba món trên bảng đứng ngoài vỉa hè; món nào hết thì thay bằng món của nhóm khác. */
function boardDrinks(items) {
  const chosen = BOARD.map((name) => items.find((item) => item.name === name)).filter((item) => item?.status === "active");
  return chosen.length === BOARD.length ? chosen : pickDrinks(items, 3);
}

/** Ba bài ở trang chủ: mỗi chủ đề một bài mới nhất, thiếu thì lấy thêm bài mới. */
function homePosts(posts) {
  const firsts = posts.filter((post, index) => posts.findIndex(({ tag }) => tag === post.tag) === index);
  return [...firsts, ...posts.filter((post) => !firsts.includes(post))].slice(0, 3);
}

/**
 * Trang chủ là căn nhà 448: đứng ngoài vỉa hè, đẩy cửa vào quầy bar tầng 1, lên cầu thang, tới tầng 2 rồi ra ban công.
 * Trời ở vỉa hè và ban công theo buổi trong ngày ở Hà Nội (styles/house.css).
 */
export default function HomePage() {
  const { data: items, loading, error } = useApiResource("/menu");
  const { data: posts } = useApiResource("/blog");
  const [time, setTime] = useState(() => partOfDay());
  useEffect(() => {
    const timer = window.setInterval(() => setTime(partOfDay()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const drinks = items.filter((item) => !isShopCategory(item.category));
  const groups = BEVERAGE_CATEGORIES
    .map((category) => ({ ...category, items: drinks.filter((item) => item.category === category.value) }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="house" data-time={time} suppressHydrationWarning>
      <Street drinks={boardDrinks(drinks)} />
      <div className="first-floor" data-floor="Tầng 1">
        <section className="home-shelf" id="menu" aria-label="Các nhóm món">
          <div className="container">
            <ResourceStatus loading={loading} error={error} />
            {groups.length > 0 && <DrinkShelf groups={groups} total={drinks.length} />}
          </div>
        </section>
        {drinks.length > 0 && (
          <section className="home-counter" id="chon-nhanh" aria-labelledby="home-picks">
            <div className="container">
              <header className="block-head">
                <h2 id="home-picks">Chọn nhanh vài món</h2>
                <p>Bấm tên món để xem ảnh, vị và công thức. Bấm dấu cộng là món vào giỏ. {TOPPING_NOTE}.</p>
              </header>
              <div className="counter-top"><PickTray items={pickDrinks(drinks, 10)} /></div>
            </div>
          </section>
        )}
      </div>
      <Stairs />
      <SecondFloor posts={homePosts(posts)} />
      <Balcony />
      <FloorRail />
    </div>
  );
}
