import { useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useApiResource } from "../api.js";
import { familiesOf, familyOf, topicOf, TOPICS } from "../data/blogTopics.js";
import { MAPS_URL } from "../data/cafe.js";
import Icon from "../components/common/Icon.jsx";
import ResourceStatus from "../components/common/ResourceStatus.jsx";
import SectionIndex from "../components/layout/SectionIndex.jsx";
import { LeadStory, ShelfStory, StoryRow } from "../components/blog/StoryTile.jsx";
import { glideToElement, isCalm } from "../hooks/scroll.js";

const [READING, NUTRITION, COMMUNITY] = TOPICS;
const ofTopic = (posts, { slug }) => posts.filter((post) => topicOf(post).slug === slug);

/** Mấy bài mới nhất, ưu tiên bài khác loại đồ uống và khác danh mục để màn hình đầu không na ná nhau. */
function pickVaried(posts, count) {
  const seen = new Set();
  const varied = posts.filter((post) => {
    const kind = familyOf(post) ?? topicOf(post).slug;
    return !seen.has(kind) && seen.add(kind);
  });
  return [...varied, ...posts.filter((post) => !varied.includes(post))].slice(0, count);
}

const BESIDE_LEAD = 6; // cạnh thẻ lớn xếp được ba hàng, mỗi hàng hai bài

/** Bài cuối dãn ra cho kín hàng, để lưới không có ô trống. Trả về số cột bài cuối chiếm trên lưới ba cột. */
function lastSpan(count) {
  if (count <= BESIDE_LEAD) return count % 2 ? 2 : 1;
  return [1, 3, 2][(count - BESIDE_LEAD) % 3];
}

/** Một loại đồ uống: thẻ lớn và các bài còn lại. Loại sau đổi bên thẻ lớn cho đỡ đều đều. */
function Family({ family, isFlipped }) {
  const [first, ...rest] = family.posts;
  const last = lastSpan(rest.length);
  return (
    <section className="family" id={family.id} aria-labelledby={`${family.id}-ten`} tabIndex={-1}>
      <h3 id={`${family.id}-ten`}>{family.name}<small>{family.posts.length} bài</small></h3>
      <div className={`family-grid${isFlipped ? " is-flipped" : ""}`} style={{ "--rows": Math.min(3, Math.ceil(rest.length / 2)) || 1, "--last": last }}>
        <LeadStory post={first} headingLevel="h4" />
        {rest.map((post, index) => <StoryRow post={post} headingLevel="h4" isWide={index === rest.length - 1 && last > 1} key={post.slug} />)}
      </div>
    </section>
  );
}

/** Bài đọc: kệ kéo ngang. */
function Shelf({ posts }) {
  const shelfRef = useRef(null);
  const slide = (way) => {
    const shelf = shelfRef.current;
    shelf.scrollBy({ left: way * shelf.clientWidth * 0.8, behavior: isCalm() ? "instant" : "smooth" });
  };
  return (
    <section className="blog-part" id={READING.slug} aria-labelledby="muc-bai-doc" tabIndex={-1}>
      <header className="blog-head">
        <h2 id="muc-bai-doc">Hiểu món trước khi gọi</h2>
        <span className="shelf-turn">
          <button className="icon-button is-back" type="button" aria-label="Lùi lại" onClick={() => slide(-1)}><Icon name="chevron" /></button>
          <button className="icon-button" type="button" aria-label="Xem tiếp" onClick={() => slide(1)}><Icon name="chevron" /></button>
        </span>
      </header>
      <div className="shelf" ref={shelfRef} data-no-swipe="">{posts.map((post) => <ShelfStory post={post} key={post.slug} />)}</div>
    </section>
  );
}

/** Cộng đồng: chuyện ở quán, và chỗ để khách góp lời. */
function Community({ posts }) {
  // Bài có ảnh thật của quán lên trước.
  const [first, ...rest] = [...posts].sort((a, b) => b.cover.startsWith("/photos/web/") - a.cover.startsWith("/photos/web/"));
  return (
    <section className="blog-part is-night" id={COMMUNITY.slug} aria-labelledby="muc-cong-dong" tabIndex={-1}>
      <header className="blog-head"><h2 id="muc-cong-dong">Gặp nhau ở 448</h2></header>
      <div className="lead-grid">
        <LeadStory post={first} headingLevel="h3" />
        <div className="lead-side">
          {rest.map((post) => <StoryRow post={post} key={post.slug} />)}
          <div className="blog-talk">
            <p>Bạn từng ghé quán? Kể cho quán nghe chỗ nào ổn, chỗ nào cần sửa.</p>
            <Link className="button button-small" to="/gop-y">Gửi góp ý</Link>
            <a className="button button-small button-outline" href={MAPS_URL} target="_blank" rel="noopener noreferrer">Xem trên Google Maps</a>
          </div>
        </div>
      </div>
    </section>
  );
}

function Stories({ posts }) {
  const latest = pickVaried(posts, 5);
  const rest = posts.filter((post) => !latest.includes(post));
  const [reading, nutrition, community] = [READING, NUTRITION, COMMUNITY].map((topic) => ofTopic(rest, topic));
  const families = familiesOf(nutrition);
  const groups = [
    { id: "bai-moi", name: "Mới nhất" },
    families.length > 0 && { id: NUTRITION.slug, name: NUTRITION.name, items: families.map(({ id, name, posts: list }) => ({ id, name, count: list.length })) },
    reading.length > 0 && { id: READING.slug, name: READING.name, count: reading.length },
    community.length > 0 && { id: COMMUNITY.slug, name: COMMUNITY.name, count: community.length },
  ].filter(Boolean);

  // Liên kết kiểu cũ /blog?chu-de=… vẫn đưa tới đúng phần.
  const [params] = useSearchParams();
  const wanted = params.get("chu-de");
  useEffect(() => {
    if (wanted) glideToElement(document.getElementById((TOPICS.find(({ slug }) => slug === wanted) ?? topicOf({ tag: wanted })).slug), 0);
  }, [wanted]);

  return (
    <div className="container with-index">
      <SectionIndex label="Mục lục bài viết" groups={groups} />
      <div className="blog-flow">
        <section className="blog-part" id="bai-moi" aria-label="Mới nhất" tabIndex={-1}>
          <div className="lead-grid is-first">
            <LeadStory post={latest[0]} eager />
            <div className="lead-side">{latest.slice(1).map((post) => <StoryRow post={post} headingLevel="h2" eager key={post.slug} />)}</div>
          </div>
        </section>
        {families.length > 0 && (
          <section className="blog-part" id={NUTRITION.slug} aria-labelledby="muc-dinh-duong" tabIndex={-1}>
            <header className="blog-head"><h2 id="muc-dinh-duong">Trong ly có gì tốt</h2></header>
            {families.map((family, index) => <Family family={family} isFlipped={index % 2 === 1} key={family.id} />)}
          </section>
        )}
        {reading.length > 0 && <Shelf posts={reading} />}
        {community.length > 0 && <Community posts={community} />}
      </div>
    </div>
  );
}

export default function BlogPage() {
  const { data: posts, loading, error } = useApiResource("/blog");
  return (
    <div className="blog-page">
      <h1 className="visually-hidden">Blog Cafe 448</h1>
      {(loading || error || posts.length === 0) && (
        <div className="container blog-part">
          <ResourceStatus loading={loading} error={error} />
          {!loading && !error && <p>Quán chưa đăng bài nào. Bạn quay lại sau nhé.</p>}
        </div>
      )}
      {posts.length > 0 && <Stories posts={posts} />}
    </div>
  );
}
