import { useState, useSyncExternalStore } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useApiResource } from "../api.js";
import { topicPath } from "../components/ArticleHero.jsx";
import Icon from "../components/Icon.jsx";
import { Photo } from "../components/Photo.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import StoryTile from "../components/StoryTile.jsx";
import { PHOTOS } from "../photos.js";

export function BlogNextSteps({ photo = PHOTOS.sofa }) {
  return (
    <section className="blog-next">
      <div className="container">
        <Photo photo={photo} sizes="(max-width: 860px) 100vw, 620px" width={800} />
        <div>
          <h2>Đọc xong, ghé quán uống gì đó</h2>
          <p>Hai tầng ở số 448 Tây Sơn, có quầy bar, sofa và ban công nhìn xuống phố.</p>
          <div className="hero-448-actions">
            <Link className="button" to="/menu"><Icon name="cup" /> Xem menu</Link>
            <Link className="button button-outline" to="/visit"><Icon name="pin" /> Đường đến quán</Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Số bài hiện mỗi lần trong một chuyên mục, để trang nhiều bài vẫn mở nhanh. Google đọc đủ bài từ sitemap. */
const PAGE = 13;

/** Bài về công dụng xếp theo loại đồ uống mà bài nói tới đầu tiên. */
const FAMILIES = [
  ["Cà phê", /^(?:ca-phe|bac-xiu|coldbrew)/],
  ["Nước ép", /^nuoc-/],
  ["Sinh tố", /^(?:sinh-to|chanh-tuyet)/],
  ["Trà", /^tra-/],
  ["Sữa chua và hạt", /^(?:sua-chua|huong-duong)/],
];
const familyOf = (post) => FAMILIES.find(([, pattern]) => pattern.test(post.items?.[0] ?? ""))?.[0];

/** Mấy bài mới nhất, ưu tiên bài khác loại đồ uống và khác chuyên mục để trang nhất không na ná nhau. */
function pickVaried(posts, count) {
  const seen = new Set();
  const varied = posts.filter((post) => {
    const kind = familyOf(post) ?? post.tag;
    return !seen.has(kind) && seen.add(kind);
  });
  return [...varied, ...posts.filter((post) => !varied.includes(post))].slice(0, count);
}

function SectionHead({ id, title, children, tag, count, onOpen }) {
  return (
    <header className="block-head">
      <div><h2 id={id}>{title}</h2><p>{children}</p></div>
      {count > 0 && <Link className="text-link" to={topicPath(tag)} onClick={onOpen}>Xem cả {count} bài</Link>}
    </header>
  );
}

function FrontPage({ posts, onOpen }) {
  const top = pickVaried(posts, 5);
  const [lead, ...latest] = top;
  const rest = posts.filter((post) => !top.includes(post));
  const of = (...tags) => rest.filter((post) => tags.includes(post.tag));
  const total = (tag) => posts.filter((post) => post.tag === tag).length;

  const benefits = of("Công dụng");
  const families = FAMILIES.map(([name]) => [name, benefits.filter((post) => familyOf(post) === name)]).filter(([, list]) => list.length > 0);
  const [drink, ...drinks] = of("Đồ uống");
  const shop = of("Không gian", "Quán").sort((a, b) => b.cover.startsWith("/photos/web/") - a.cover.startsWith("/photos/web/"));
  const menu = of("Menu");
  const known = ["Công dụng", "Đồ uống", "Không gian", "Quán", "Menu"];
  const otherTags = [...new Set(rest.map((post) => post.tag))].filter((tag) => !known.includes(tag));

  return (
    <>
      <section className="mag-container mag-lead" aria-label="Bài mới">
        <StoryTile post={lead} size="lead" headingLevel="h2" eager showTag />
        {latest.length > 0 && (
          <div>
            <h2>Mới đăng</h2>
            {latest.map((post) => <StoryTile post={post} size="side" showTag key={post.slug} />)}
          </div>
        )}
      </section>

      {families.length > 0 && (
        <section className="mag-section is-mist" aria-labelledby="muc-cong-dung">
          <div className="mag-container">
            <SectionHead id="muc-cong-dung" title="Mỗi ly có gì tốt" tag="Công dụng" count={total("Công dụng")} onOpen={onOpen}>
              Chọn loại bạn hay uống, đọc phần được và phần nên để ý.
            </SectionHead>
            <div className="mag-families">
              {families.map(([name, [first, ...more]]) => (
                <div key={name}>
                  <h3>{name}</h3>
                  <StoryTile post={first} headingLevel="h4" />
                  <ul>{more.slice(0, 3).map((post) => <li key={post.slug}><StoryTile post={post} size="text" headingLevel="h4" /></li>)}</ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {drink && (
        <section className="mag-section" aria-labelledby="muc-do-uong">
          <div className="mag-container">
            <SectionHead id="muc-do-uong" title="Hiểu món trước khi gọi" tag="Đồ uống" count={total("Đồ uống")} onOpen={onOpen}>
              Tên gọi, cách pha và vị của từng món.
            </SectionHead>
            <div className="mag-feature">
              <StoryTile post={drink} size="tall" />
              <div>{drinks.slice(0, 4).map((post) => <StoryTile post={post} key={post.slug} />)}</div>
            </div>
          </div>
        </section>
      )}

      {shop.length > 0 && (
        <section className="mag-section is-night" aria-labelledby="muc-quan">
          <div className="mag-container">
            <SectionHead id="muc-quan" title="Ở số 448 Tây Sơn">Ngồi đâu, đi đường nào, giờ nào uống gì.</SectionHead>
            <div className="mag-row-3">{shop.slice(0, 3).map((post) => <StoryTile post={post} key={post.slug} />)}</div>
          </div>
        </section>
      )}

      {menu.length > 0 && (
        <section className="mag-section" aria-labelledby="muc-menu">
          <div className="mag-container">
            <SectionHead id="muc-menu" title="Gọi gì, hết bao nhiêu" tag="Menu" count={total("Menu")} onOpen={onOpen}>Bảng giá và vài cách gọi cho một người, cho cả nhóm.</SectionHead>
            <div className="mag-row-4">{menu.slice(0, 4).map((post) => <StoryTile post={post} key={post.slug} />)}</div>
          </div>
        </section>
      )}

      {otherTags.map((tag) => (
        <section className="mag-section is-mist" aria-label={tag || "Bài khác"} key={tag || "khac"}>
          <div className="mag-container">
            <SectionHead title={tag || "Bài khác"} tag={tag} count={tag ? total(tag) : 0} onOpen={onOpen} />
            <div className="mag-row-4">{of(tag).slice(0, 4).map((post) => <StoryTile post={post} key={post.slug} />)}</div>
          </div>
        </section>
      ))}
    </>
  );
}

function TopicView({ posts }) {
  const [shown, setShown] = useState(PAGE);
  const [first, ...rest] = posts.slice(0, shown);
  return (
    <div className="mag-container mag-topic-view">
      <StoryTile post={first} size="lead" headingLevel="h2" eager />
      <div className="mag-row-4">{rest.map((post) => <StoryTile post={post} key={post.slug} />)}</div>
      {posts.length > shown && (
        <p className="blog-more"><button className="button button-outline" type="button" onClick={() => setShown(shown + PAGE - 1)}>Xem thêm, còn {posts.length - shown} bài</button></p>
      )}
    </div>
  );
}

const toTop = () => document.querySelector(".app-main")?.scrollTo({ top: 0 });
const never = () => () => {};

export default function BlogPage() {
  const { data: posts, loading, error } = useApiResource("/blog");
  const [params, setParams] = useSearchParams();
  // Máy chủ dựng sẵn trang nhất cho mọi địa chỉ /blog, nên chuyên mục trong địa chỉ chỉ áp dụng sau khi trang đã nối tiếp xong.
  const wanted = useSyncExternalStore(never, () => params.get("chu-de") ?? "", () => "");
  const tags = [...new Set(posts.map((post) => post.tag).filter(Boolean))];
  const topic = tags.includes(wanted) ? wanted : "";
  const visible = topic ? posts.filter((post) => post.tag === topic) : posts;

  return (
    <>
      <div className="mag-front" id="blog-bai-moi">
        <header className="mag-container mag-masthead">
          <h1>Blog Cafe <span className="plate">448</span></h1>
          <p>Chuyện đồ uống, menu và những chỗ ngồi trong quán.</p>
        </header>
        {tags.length > 1 && (
          <nav className="mag-topics" aria-label="Chuyên mục">
            <div className="mag-container">
              {["", ...tags].map((name) => (
                <button key={name || "trang-nhat"} type="button" aria-pressed={topic === name} onClick={() => { setParams(name ? { "chu-de": name } : {}); toTop(); }}>{name || "Trang nhất"}</button>
              ))}
            </div>
          </nav>
        )}
        <div className="mag-container"><ResourceStatus loading={loading} error={error} /></div>
        {!loading && !error && posts.length === 0 && <p className="mag-container">Quán chưa đăng bài nào. Bạn quay lại sau nhé.</p>}
        {visible.length > 0 && (topic ? <TopicView posts={visible} key={topic} /> : <FrontPage posts={posts} onOpen={toTop} />)}
      </div>
      <BlogNextSteps />
    </>
  );
}
