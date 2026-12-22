import { Link, useNavigate, useParams } from "react-router-dom";
import { useApiResource } from "../api.js";
import { SITE_URL } from "../cafe.js";
import BlogCard from "../components/BlogCard.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import SeoMetadata from "../components/SeoMetadata.jsx";
import { formatDate } from "../format.js";
import { postMeta } from "../seo.js";
import { BlogNextSteps } from "./BlogPage.jsx";
import NotFoundPage from "./NotFoundPage.jsx";

/** Nội dung bài là HTML đã được máy chủ lọc. Liên kết trong trang đi qua bộ định tuyến để không tải lại. */
function ArticleBody({ html }) {
  const navigate = useNavigate();

  function followLink(event) {
    const link = event.target.closest("a[href]");
    if (!link || event.defaultPrevented || event.button !== 0 || link.target) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const url = new URL(link.href);
    if (![window.location.origin, SITE_URL].includes(url.origin) || /\.\w+$/.test(url.pathname)) return;
    event.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  }

  return (
    <div className="blog-article-content" onClick={followLink} dangerouslySetInnerHTML={{ __html: html }} />
  );
}

export default function BlogPostPage() {
  const { slug } = useParams();
  const { data, loading, error, status } = useApiResource(`/blog/${slug}`);
  const { post, related = [] } = data;

  if (status === 404) return <NotFoundPage />;
  if (!post) {
    return (
      <section className="blog-page">
        <div className="blog-container"><ResourceStatus loading={loading} error={error} /></div>
      </section>
    );
  }

  return (
    <>
      <SeoMetadata meta={postMeta(post)} />
      <article className="blog-article-page" id="bai-viet" data-section-label="Bài viết">
        <div className="blog-container">
          <nav className="menu-breadcrumb" aria-label="Điều hướng">
            <Link to="/">Trang chủ</Link>
            <span aria-hidden="true">/</span>
            <Link to="/blog">Blog</Link>
          </nav>
          <header className="blog-article-heading">
            <h1>{post.title}</h1>
            <p className="blog-article-meta">
              {post.tag ? `${post.tag} · ` : ""}
              <time dateTime={post.date}>{formatDate(post.date)}</time>
              {` · ${post.minutes} phút đọc`}
              {post.updated && <> · Cập nhật <time dateTime={post.updated}>{formatDate(post.updated)}</time></>}
            </p>
          </header>
          <img className="blog-article-cover" src={post.cover} alt={post.coverAlt} width="1200" height="675" fetchPriority="high" />
          <ArticleBody html={post.html} />
        </div>
      </article>
      {related.length > 0 && (
        <section className="blog-page blog-more" id="doc-tiep" data-section-label="Đọc tiếp" aria-labelledby="blog-more-heading">
          <div className="blog-container">
            <h2 id="blog-more-heading">Đọc tiếp</h2>
            <div className="blog-list">
              {related.map((entry) => <BlogCard post={entry} key={entry.slug} />)}
            </div>
          </div>
        </section>
      )}
      <BlogNextSteps />
    </>
  );
}
