import { Link } from "react-router-dom";
import { useApiResource } from "../api.js";
import { ADDRESS } from "../cafe.js";
import BlogCard from "../components/BlogCard.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";

export function BlogNextSteps() {
  return (
    <section className="blog-related-section" id="blog-ghe-quan" data-section-label="Ghé quán">
      <div className="blog-related-content container">
        <span className="eyebrow">{ADDRESS}</span>
        <h2>Đọc xong, ghé quán uống gì đó.</h2>
        <div className="blog-related-links">
          <Link to="/menu">Xem menu và giá <span aria-hidden="true">↗</span></Link>
          <Link to="/space">Xem chỗ ngồi <span aria-hidden="true">↗</span></Link>
          <Link to="/visit">Đường đến quán <span aria-hidden="true">↗</span></Link>
        </div>
      </div>
    </section>
  );
}

export default function BlogPage() {
  const { data: posts, loading, error } = useApiResource("/blog");

  return (
    <>
      <section className="blog-page" id="blog-bai-moi" data-section-label="Bài viết">
        <div className="blog-container">
          <header className="blog-heading">
            <h1>Blog Cafe 448</h1>
            <p>Chuyện đồ uống, menu và những chỗ ngồi trong quán.</p>
          </header>
          <ResourceStatus loading={loading} error={error} />
          {!loading && !error && posts.length === 0 && (
            <p className="blog-empty">Quán chưa đăng bài nào. Bạn quay lại sau nhé.</p>
          )}
          <div className="blog-list">
            {posts.map((post) => (
              <BlogCard post={post} headingLevel="h2" key={post.slug} />
            ))}
          </div>
        </div>
      </section>
      <BlogNextSteps />
    </>
  );
}
