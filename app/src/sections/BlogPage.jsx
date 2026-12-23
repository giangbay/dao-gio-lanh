import { useState } from "react";
import { Link } from "react-router-dom";
import { useApiResource } from "../api.js";
import BlogCard from "../components/BlogCard.jsx";
import Icon from "../components/Icon.jsx";
import { Photo } from "../components/Photo.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import { PHOTOS } from "../photos.js";

export function BlogNextSteps() {
  return (
    <section className="blog-next">
      <div className="container">
        <Photo photo={PHOTOS.sofa} sizes="(max-width: 760px) 100vw, 480px" width={800} />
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

/** Số bài hiện mỗi lần, để trang nhiều bài vẫn mở nhanh. Google đọc đủ bài từ sitemap. */
const PAGE = 13;

export default function BlogPage() {
  const { data: posts, loading, error } = useApiResource("/blog");
  const [tag, setTag] = useState("");
  const [shown, setShown] = useState(PAGE);
  const tags = [...new Set(posts.map((post) => post.tag).filter(Boolean))];
  const visible = tag ? posts.filter((post) => post.tag === tag) : posts;
  const [first, ...rest] = visible.slice(0, shown);

  return (
    <>
      <section className="blog-index" id="blog-bai-moi">
        <div className="container">
          <header className="blog-index-head">
            <h1>Blog Cafe 448</h1>
            <p>Chuyện đồ uống, menu và những chỗ ngồi trong quán.</p>
            {tags.length > 1 && (
              <div className="tag-filter" role="group" aria-label="Lọc theo chủ đề">
                {["", ...tags].map((name) => (
                  <button key={name || "tat-ca"} type="button" aria-pressed={tag === name} onClick={() => { setTag(name); setShown(PAGE); }}>{name || "Tất cả"}</button>
                ))}
              </div>
            )}
          </header>
          <ResourceStatus loading={loading} error={error} />
          {!loading && !error && posts.length === 0 && <p>Quán chưa đăng bài nào. Bạn quay lại sau nhé.</p>}
          {first && <BlogCard post={first} headingLevel="h2" featured key={first.slug} />}
          <div className="story-grid">
            {rest.map((post, index) => <BlogCard post={post} headingLevel="h2" order={index} key={post.slug} />)}
          </div>
          {visible.length > shown && (
            <p className="blog-more"><button className="button button-outline" type="button" onClick={() => setShown(shown + PAGE - 1)}>Xem thêm, còn {visible.length - shown} bài</button></p>
          )}
        </div>
      </section>
      <BlogNextSteps />
    </>
  );
}
