import { Link } from "react-router-dom";
import { formatDate, formatPrice } from "../format.js";
import { getMenuItemPath } from "../menuSlug.js";

export default function MenuItemSidebar({
  products,
  blogPosts,
  blogLoading,
  blogError,
}) {
  const latestPosts = blogPosts.slice(0, 3);

  return (
    <aside className="menu-item-visitor-sidebar" aria-label="Sản phẩm gợi ý và bài viết mới">
      <section
        className="menu-item-sidebar-section"
        aria-labelledby="menu-suggestions-heading"
      >
        <span className="eyebrow">Có thể bạn sẽ thích</span>
        <h2 id="menu-suggestions-heading">Món khác trong menu</h2>
        {products.length ? (
          <div className="menu-item-suggestion-list">
            {products.map((product) => (
              <Link
                className="menu-item-suggestion"
                key={product.id}
                to={getMenuItemPath(product)}
              >
                <img src={product.image} alt={product.imageAlt} loading="lazy" />
                <span>
                  <strong>{product.name}</strong>
                  <span>{formatPrice(product.price)}</span>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="menu-item-sidebar-empty">Chưa có sản phẩm cùng danh mục.</p>
        )}
      </section>

      <section
        className="menu-item-sidebar-section"
        aria-labelledby="menu-latest-blog-heading"
      >
        <span className="eyebrow">Từ blog của quán</span>
        <h2 id="menu-latest-blog-heading">Bài viết mới</h2>
        {blogError && (
          <p className="menu-item-sidebar-empty" role="status">
            Bài viết mới chưa tải được; bạn thử tải lại trang sau ít phút.
          </p>
        )}
        {latestPosts.length ? (
          <div className="menu-item-latest-blog">
            {latestPosts.map((post) => (
              <article className="menu-item-latest-blog-post" key={post.slug}>
                <Link to={`/blog/${post.slug}`}>{post.title}</Link>
                <time dateTime={post.date}>
                  {formatDate(post.date)}
                </time>
                <p>{post.description}</p>
              </article>
            ))}
          </div>
        ) : (
          <p className="menu-item-sidebar-empty">
            {blogLoading ? "Đang tải bài viết…" : "Chưa có bài viết nào."}
          </p>
        )}
        <Link className="menu-item-blog-all" to="/blog">
          Xem tất cả bài viết →
        </Link>
      </section>
    </aside>
  );
}
