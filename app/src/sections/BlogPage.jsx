import { useRef, useState, useSyncExternalStore } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useApiResource } from "../api.js";
import { familiesOf, familyOf, topicOf, topicPath, TOPICS } from "../blogTopics.js";
import { MAPS_URL } from "../cafe.js";
import Icon from "../components/Icon.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import { LeadStory, ShelfStory, StoryRow } from "../components/StoryTile.jsx";
import { goToPanel, usePanels } from "../usePanels.js";

const ofTopic = (posts, slug) => posts.filter((post) => topicOf(post).slug === slug);

/** Mấy bài mới nhất, ưu tiên bài khác loại đồ uống và khác danh mục để màn hình đầu không na ná nhau. */
function pickVaried(posts, count) {
  const seen = new Set();
  const varied = posts.filter((post) => {
    const kind = familyOf(post) ?? topicOf(post).slug;
    return !seen.has(kind) && seen.add(kind);
  });
  return [...varied, ...posts.filter((post) => !varied.includes(post))].slice(0, count);
}

const chunk = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, index) => list.slice(index * size, (index + 1) * size));

function TopicTabs({ posts, current }) {
  const toTop = () => document.querySelector(".app-main")?.scrollTo({ top: 0 });
  return (
    <nav className="topic-tabs" aria-label="Danh mục bài viết">
      <Link to="/blog" aria-current={current ? undefined : "page"} onClick={toTop}>Mới nhất</Link>
      {TOPICS.map((topic) => (
        <Link key={topic.slug} to={topicPath(topic)} aria-current={current === topic ? "page" : undefined} onClick={toTop}>
          {topic.name}<small>{ofTopic(posts, topic.slug).length}</small>
        </Link>
      ))}
    </nav>
  );
}

/** Nút nhỏ ở đáy mỗi phần: cho biết phần kế là gì, bấm là lướt xuống. */
function NextPanel({ children }) {
  return (
    <button className="panel-next" type="button" onClick={(event) => goToPanel(event.currentTarget.closest("[data-panel]").nextElementSibling)}>
      {children}<Icon name="down" />
    </button>
  );
}

function PanelHead({ id, title, topic, count, children }) {
  return (
    <header className="panel-head">
      <h2 id={id}>{title}</h2>
      {children}
      {topic && <Link className="text-link" to={topicPath(topic)} onClick={() => document.querySelector(".app-main")?.scrollTo({ top: 0 })}>Xem cả {count} bài</Link>}
    </header>
  );
}

/** Dinh dưỡng: chọn loại đồ uống, các bài của loại đó đổi ngay tại chỗ. */
function NutritionPanel({ posts, total }) {
  const families = familiesOf(posts);
  const [chosen, setChosen] = useState(families[0]?.name);
  const family = families.find(({ name }) => name === chosen) ?? families[0];
  if (!family) return null;
  const [first, ...rest] = family.posts;
  return (
    <section className="panel is-white" data-panel aria-labelledby="muc-dinh-duong">
      <div className="mag-container panel-body">
        <PanelHead id="muc-dinh-duong" title="Trong ly có gì tốt" topic={TOPICS[1]} count={total}>
          <div className="family-tabs" role="group" aria-label="Loại đồ uống">
            {families.map(({ name }) => (
              <button key={name} type="button" aria-pressed={name === family.name} onClick={() => setChosen(name)}>{name}</button>
            ))}
          </div>
        </PanelHead>
        <div className="front is-swap" key={family.name}>
          <LeadStory post={first} headingLevel="h3" />
          <div className="row-grid">{rest.slice(0, 6).map((post, index) => <StoryRow post={post} order={index} key={post.slug} />)}</div>
        </div>
      </div>
      <NextPanel>Bài đọc</NextPanel>
    </section>
  );
}

/** Bài đọc: kệ kéo ngang. */
function ShelfPanel({ posts, total }) {
  const shelfRef = useRef(null);
  const slide = (way) => {
    const shelf = shelfRef.current;
    shelf.scrollBy({ left: way * shelf.clientWidth * 0.8, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };
  return (
    <section className="panel is-blossom" data-panel aria-labelledby="muc-bai-doc">
      <div className="mag-container panel-body">
        <PanelHead id="muc-bai-doc" title="Hiểu món trước khi gọi" topic={TOPICS[0]} count={total}>
          <span className="shelf-turn">
            <button className="icon-button is-back" type="button" aria-label="Lùi lại" onClick={() => slide(-1)}><Icon name="chevron" /></button>
            <button className="icon-button" type="button" aria-label="Xem tiếp" onClick={() => slide(1)}><Icon name="chevron" /></button>
          </span>
        </PanelHead>
        <div className="shelf" ref={shelfRef}>{posts.map((post, index) => <ShelfStory post={post} order={index} key={post.slug} />)}</div>
      </div>
      <NextPanel>Cộng đồng</NextPanel>
    </section>
  );
}

/** Cộng đồng: chuyện ở quán, và chỗ để khách góp lời. */
function CommunityPanel({ posts }) {
  // Bài có ảnh thật của quán lên trước.
  const [first, ...rest] = [...posts].sort((a, b) => b.cover.startsWith("/photos/web/") - a.cover.startsWith("/photos/web/"));
  return (
    <section className="panel is-night" data-panel aria-labelledby="muc-cong-dong">
      <div className="mag-container panel-body">
        <PanelHead id="muc-cong-dong" title="Gặp nhau ở 448" />
        <div className="front">
          <LeadStory post={first} headingLevel="h3" />
          <div className="front-side">
            {rest.slice(0, 3).map((post, index) => <StoryRow post={post} order={index} key={post.slug} />)}
            <div className="front-talk">
              <p>Bạn từng ghé quán? Kể cho quán nghe chỗ nào ổn, chỗ nào cần sửa.</p>
              <Link className="button button-small" to="/gop-y">Gửi góp ý</Link>
              <a className="button button-small button-outline" href={MAPS_URL} target="_blank" rel="noopener noreferrer">Xem trên Google Maps</a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function FrontPage({ posts }) {
  const top = pickVaried(posts, 5);
  const [lead, ...latest] = top;
  const rest = posts.filter((post) => !top.includes(post));
  const count = (slug) => ofTopic(posts, slug).length;
  const [reading, nutrition, community] = TOPICS.map(({ slug }) => ofTopic(rest, slug));
  return (
    <>
      <section className="panel is-mist" data-panel aria-label="Bài mới">
        <div className="mag-container panel-body">
          <TopicTabs posts={posts} />
          <div className="front">
            <LeadStory post={lead} eager />
            <div className="front-side">{latest.map((post, index) => <StoryRow post={post} headingLevel="h2" order={index} eager key={post.slug} />)}</div>
          </div>
        </div>
        <NextPanel>Dinh dưỡng</NextPanel>
      </section>
      {nutrition.length > 0 && <NutritionPanel posts={nutrition} total={count("dinh-duong")} />}
      {reading.length > 0 && <ShelfPanel posts={reading} total={count("bai-doc")} />}
      {community.length > 0 && <CommunityPanel posts={community} />}
    </>
  );
}

/** Một danh mục: mỗi màn hình chín bài. */
function TopicPage({ topic, posts, all }) {
  return chunk(posts, 9).map((part, index, parts) => (
    <section className={`panel ${index % 2 ? "is-white" : "is-mist"}`} data-panel aria-label={`${topic.name}, phần ${index + 1}`} key={part[0].slug}>
      <div className="mag-container panel-body">
        {index === 0 ? <TopicTabs posts={all} current={topic} /> : <PanelHead title={`${topic.name}, phần ${index + 1}`} />}
        <div className="row-grid is-three">{part.map((post, order) => <StoryRow post={post} headingLevel="h2" order={order} eager={index === 0} key={post.slug} />)}</div>
      </div>
      {index < parts.length - 1 && <NextPanel>Còn {posts.length - (index + 1) * 9} bài</NextPanel>}
    </section>
  ));
}

const never = () => () => {};

export default function BlogPage() {
  const { data: posts, loading, error } = useApiResource("/blog");
  const [params] = useSearchParams();
  // Máy chủ dựng sẵn trang đầu cho mọi địa chỉ /blog, nên danh mục trong địa chỉ chỉ áp dụng sau khi trang đã nối tiếp xong.
  const wanted = useSyncExternalStore(never, () => params.get("chu-de") ?? "", () => "");
  const topic = wanted ? TOPICS.find(({ slug }) => slug === wanted) ?? topicOf({ tag: wanted }) : undefined;
  const visible = topic ? ofTopic(posts, topic.slug) : posts;
  usePanels(`${topic?.slug ?? "moi-nhat"} ${posts.length > 0}`);

  return (
    <div className="blog-front" id="blog-bai-moi">
      <h1 className="visually-hidden">Blog Cafe 448{topic ? `, ${topic.name}` : ""}</h1>
      {(loading || error || posts.length === 0) && (
        <div className="mag-container panel-body">
          <ResourceStatus loading={loading} error={error} />
          {!loading && !error && <p>Quán chưa đăng bài nào. Bạn quay lại sau nhé.</p>}
        </div>
      )}
      {visible.length > 0 && (topic ? <TopicPage topic={topic} posts={visible} all={posts} key={topic.slug} /> : <FrontPage posts={posts} />)}
    </div>
  );
}
