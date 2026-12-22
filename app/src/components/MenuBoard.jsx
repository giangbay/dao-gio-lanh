import { Link } from "react-router-dom";
import { TOPPING_NOTE } from "../cafe.js";
import { BEVERAGE_CATEGORIES, getCategoryIllustration } from "../menuCategories.js";
import { getMenuItemPath } from "../menuSlug.js";

/** Bảng giá đầy đủ, xếp theo nhóm như menu treo ở quán. */
export default function MenuBoard({ items }) {
  const groups = BEVERAGE_CATEGORIES.map((category) => ({
    ...category,
    items: items.filter((item) => item.category === category.value),
  })).filter((group) => group.items.length > 0);

  return (
    <>
      <div className="menu-board">
        {groups.map((group) => (
          <section className="menu-board-group" key={group.value} aria-labelledby={`bang-gia-${group.value}`}>
            <header>
              <img src={getCategoryIllustration(group.value)} alt="" width="64" height="64" loading="lazy" />
              <div>
                <h3 id={`bang-gia-${group.value}`}>{group.label}</h3>
                <span lang="en">{group.englishLabel}</span>
              </div>
            </header>
            <ul>
              {group.items.map((item) => (
                <li key={item.id}>
                  <Link to={getMenuItemPath(item)}>
                    <span className="menu-board-name">
                      {item.name}
                      {item.englishName && <small lang="en">{item.englishName}</small>}
                    </span>
                    <span className="menu-board-dots" aria-hidden="true" />
                    <span className="menu-board-price">
                      {item.status === "soldout" ? "Tạm hết" : `${item.price.toLocaleString("vi-VN")}đ`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="menu-board-note">{TOPPING_NOTE}. Giá theo menu tại quán.</p>
    </>
  );
}
