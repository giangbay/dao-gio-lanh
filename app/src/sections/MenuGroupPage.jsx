import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useApiResource } from "../api.js";
import BlogCard from "../components/BlogCard.jsx";
import DrinkCard from "../components/DrinkCard.jsx";
import GroupStory from "../components/GroupStory.jsx";
import Icon from "../components/Icon.jsx";
import MenuBar from "../components/MenuBar.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import { StockPhoto } from "../components/StockPhoto.jsx";
import { formatPrice } from "../format.js";
import { BEVERAGE_CATEGORIES, isIllustration } from "../menuCategories.js";
import { guideOf } from "../menuGuides.js";
import { getMenuItemPath } from "../menuSlug.js";

/** Nhóm đang làm mẫu thẻ ảnh xoè quạt; duyệt xong thì bỏ điều kiện này để mọi nhóm cùng dùng. */
const FAN_SAMPLE = "tea";

/** Trang riêng của một nhóm món, ví dụ /menu/tra. */
export default function MenuGroupPage({ category }) {
  const { data: menu, loading, error } = useApiResource("/menu");
  const { data: posts } = useApiResource("/blog");
  const groups = useMemo(
    () => BEVERAGE_CATEGORIES.map((entry) => ({ ...entry, items: menu.filter((item) => item.category === entry.value) })).filter(({ items }) => items.length > 0),
    [menu],
  );
  const items = groups.find(({ value }) => value === category.value)?.items ?? [];
  const guide = guideOf(category, items);
  const prices = items.map((item) => item.price);
  const [low, high] = [Math.min(...prices), Math.max(...prices)];
  const reading = guide.posts.map((slug) => posts.find((post) => post.slug === slug)).filter(Boolean).slice(0, 3);

  return (
    <>
      <MenuBar groups={groups} current={category.value} isPage />

      <section className="menu-head is-group" aria-labelledby="ten-nhom">
        <StockPhoto name={category.headPhoto} sizes="100vw" loading="eager" fetchPriority="high" alt="" />
        <div className="container">
          <nav className="crumbs" aria-label="Điều hướng">
            <Link to="/menu">Menu</Link>
            <Icon name="chevron" />
            <span aria-current="page">{category.label}</span>
          </nav>
          <h1 id="ten-nhom">{category.label} ở Cafe 448</h1>
          <p>{guide.lead}</p>
          {items.length > 0 && (
            <p className="menu-head-facts">
              <strong>{items.length} món</strong>
              <strong>{low === high ? formatPrice(low) : `${formatPrice(low)} đến ${formatPrice(high)}`}</strong>
            </p>
          )}
        </div>
      </section>

      <section className="menu-body" aria-label={`Các món ${category.label.toLowerCase()}`}>
        <div className="container">
          <ResourceStatus loading={loading} error={error} />
          {!loading && !error && items.length === 0 && (
            <p className="menu-empty">Nhóm này đang tạm nghỉ. <Link className="text-link" to="/menu">Xem các món khác</Link></p>
          )}
          <div className={`drink-grid${category.value === FAN_SAMPLE ? " is-fans" : ""}`}>
            {items.map((item, index) => <DrinkCard item={item} isFan={category.value === FAN_SAMPLE} headingLevel="h2" note={guide.noteOf(item)} order={index} key={item.id} loading={index < 4 ? "eager" : "lazy"} />)}
          </div>
          {items.some((item) => isIllustration(item.image)) && <p className="menu-photo-note">Ảnh món là ảnh minh hoạ, ly thật ở quán có thể khác đôi chút.</p>}
        </div>
      </section>

      {items.length > 0 && <GroupStory category={category} />}

      {items.length > 0 && (
        <section className="group-guide home-block is-mist">
          <div className="container">
            <div>
              <h2>{guide.pickTitle}</h2>
              <ul className="group-picks">
                {guide.pick.map(({ need, items: suited }) => (
                  <li key={need}>
                    <span>{need}</span>
                    <span>{suited.map((item) => <Link key={item.id} to={getMenuItemPath(item)}>{item.name} <b>{formatPrice(item.price)}</b></Link>)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2>Hay được hỏi</h2>
              <div className="group-faq">
                {guide.faq.map(([question, answer], index) => (
                  <details key={question} open={index === 0}>
                    <summary>{question}<Icon name="chevron" /></summary>
                    <p>{answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {reading.length > 0 && (
        <section className="home-block" aria-labelledby="doc-ve-nhom">
          <div className="container">
            <header className="block-head"><h2 id="doc-ve-nhom">Đọc thêm về {category.label.toLowerCase()}</h2><Link className="text-link" to="/blog">Tất cả bài viết</Link></header>
            <div className="story-grid">{reading.map((post, index) => <BlogCard post={post} order={index} key={post.slug} />)}</div>
          </div>
        </section>
      )}
    </>
  );
}
