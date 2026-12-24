import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useApiResource } from "../api.js";
import BlogCard from "../components/blog/BlogCard.jsx";
import DrinkCard from "../components/menu/DrinkCard.jsx";
import Faq from "../components/common/Faq.jsx";
import GroupStory, { GroupStoryTeaser } from "../components/menu/GroupStory.jsx";
import Icon from "../components/common/Icon.jsx";
import MenuBar from "../components/menu/MenuBar.jsx";
import ResourceStatus from "../components/common/ResourceStatus.jsx";
import { StockPhoto } from "../components/common/StockPhoto.jsx";
import { formatPrice } from "../utils/format.js";
import { BEVERAGE_CATEGORIES, isIllustration } from "../menuCategories.js";
import { guideOf } from "../data/menuGuides.js";
import { getMenuItemPath } from "../menuSlug.js";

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
          <div className="card-grid" style={{ "--count": items.length }}>
            {items.map((item, index) => <DrinkCard item={item} isFan headingLevel="h2" note={guide.noteOf(item)} order={index} key={item.id} loading={index < 4 ? "eager" : "lazy"} />)}
            {items.length > 0 && <GroupStoryTeaser category={category} isDrawn />}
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
              <Faq name={`hoi-${category.value}`} items={guide.faq} />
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
