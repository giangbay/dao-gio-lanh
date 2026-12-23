import { Link, useNavigate, useParams } from "react-router-dom";
import { useApiResource } from "../api.js";
import { SITE_URL } from "../cafe.js";
import BlogCard from "../components/BlogCard.jsx";
import DrinkCard from "../components/DrinkCard.jsx";
import Icon from "../components/Icon.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import ScrollProgress from "../components/ScrollProgress.jsx";
import SeoMetadata from "../components/SeoMetadata.jsx";
import { formatDate } from "../format.js";
import { slugifyMenuName } from "../menuSlug.js";
import { postMeta } from "../seo.js";
import { stockPhotoOf, stockSrc } from "../stockPhotos.js";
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
    <div className="post-body" onClick={followLink} dangerouslySetInnerHTML={{ __html: html }} />
  );
}

export default function BlogPostPage() {
  const { slug } = useParams();
  const { data, loading, error, status } = useApiResource(`/blog/${slug}`);
  const { data: menu } = useApiResource("/menu");
  const { post, related = [] } = data;

  if (status === 404) return <NotFoundPage />;
  if (!post) {
    return (
      <section className="post"><div className="container"><ResourceStatus loading={loading} error={error} /></div></section>
    );
  }

  // Món của bài lên trước, rồi tới các món khác có nhắc tên.
  const text = post.html.toLowerCase();
  const isMain = (item) => Boolean(post.items?.includes(slugifyMenuName(item.name)));
  const drinks = menu.filter((item) => isMain(item) || text.includes(item.name.toLowerCase()))
    .sort((a, b) => isMain(b) - isMain(a)).slice(0, 8);
  const cover = stockPhotoOf(post.cover);

  return (
    <>
      <SeoMetadata meta={postMeta(post)} />
      <ScrollProgress />
      <article className="post" id="bai-viet">
        <header className="post-head container">
          <nav className="crumbs" aria-label="Điều hướng">
            <Link to="/blog">Blog</Link>
            {post.tag && <><Icon name="chevron" /><span>{post.tag}</span></>}
          </nav>
          <h1>{post.title}</h1>
          <p>
            <time dateTime={post.date}>{formatDate(post.date)}</time>
            <span>{post.minutes} phút đọc</span>
            {post.updated && <span>Cập nhật <time dateTime={post.updated}>{formatDate(post.updated)}</time></span>}
          </p>
        </header>
        <div className="post-cover container">
          <img src={cover ? stockSrc(cover.key, 1200) : post.cover} alt={post.coverAlt} width="1200" height="675" fetchPriority="high" />
        </div>
        <ArticleBody html={post.html} />
        {post.tag === "Công dụng" && (
          <p className="post-note container">Bài tổng hợp từ các nguồn ghi ở trên, để tham khảo khi chọn món, không thay lời khuyên của bác sĩ.</p>
        )}
      </article>
      {drinks.length > 0 && (
        <section className="home-block is-mist" aria-labelledby="mon-trong-bai">
          <div className="container">
            <header className="block-head"><h2 id="mon-trong-bai">Món nhắc trong bài</h2><Link className="text-link" to="/menu">Xem cả menu</Link></header>
            <div className="drink-rail">
              {drinks.map((item, index) => <DrinkCard item={item} order={index} key={item.id} sizes="(max-width: 760px) 62vw, 260px" />)}
            </div>
          </div>
        </section>
      )}
      {related.length > 0 && (
        <section className="home-block" id="doc-tiep" aria-labelledby="blog-more-heading">
          <div className="container">
            <header className="block-head"><h2 id="blog-more-heading">Đọc tiếp</h2><Link className="text-link" to="/blog">Tất cả bài viết</Link></header>
            <div className="story-grid">
              {related.slice(0, 3).map((entry, index) => <BlogCard post={entry} order={index} key={entry.slug} />)}
            </div>
          </div>
        </section>
      )}
      <BlogNextSteps />
    </>
  );
}
