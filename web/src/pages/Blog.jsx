import { PostCard } from '../components/PostCard.jsx';
import { CAFE, PHONE_TEL, MAPS_URL, MIN_PRICE, dateVi } from '../data.js';
import { coverFor, CupsIllo } from '../components/Illustrations.jsx';

export function BlogIndex({ posts }) {
  return (
    <>
      <section className="page-head blog-hero">
        <div className="wrap blog-hero-in">
          <div className="blog-hero-art" aria-hidden="true"><CupsIllo /></div>
          <div>
          <nav className="crumbs" aria-label="Đường dẫn"><a href="/">Trang chủ</a> / Blog</nav>
          <h1>{`Blog ${CAFE.name}`}</h1>
          <p>{`Chuyện đồ uống, menu và góc ngồi ở ${CAFE.name}, ${CAFE.address.street}, ${CAFE.address.district}.`}</p>
          </div>
        </div>
      </section>
      <section className="blog-list" aria-label="Bài viết">
        <div className="wrap">
          {posts.length ? <div className="cards">{posts.map((p, i) => <PostCard key={p.slug} post={p} level={2} delay={(i % 3) * 0.1} />)}</div>
            : <p className="empty">Bài viết đầu tiên sắp lên.</p>}
        </div>
      </section>
    </>
  );
}

export function BlogPost({ post, related }) {
  const Cover = coverFor(post.tag);
  return (
    <article className="article">
      <header className="page-head">
        <div className="wrap">
          <nav className="crumbs" aria-label="Đường dẫn"><a href="/">Trang chủ</a> / <a href="/blog">Blog</a></nav>
          <h1>{post.title}</h1>
          <div className="meta">{post.tag ? <span className="tag">{post.tag}</span> : null}<time dateTime={post.date}>{dateVi(post.date)}</time>{post.minutes ? ` · ${post.minutes} phút đọc` : ''}</div>
        </div>
      </header>
      <div className="wrap">
        <figure className="article-cover">{post.cover ? <img src={post.cover} alt="" decoding="async" /> : <Cover label={`Minh hoạ cho bài: ${post.title}`} preserveAspectRatio="xMidYMid slice" />}</figure>
        {/* Nội dung bài viết là Markdown trong repo (web/content/blog), đã chuyển sang HTML lúc build */}
        <div className="article-body" dangerouslySetInnerHTML={{ __html: post.html }} />
        <aside className="cta reveal" aria-label="Ghé quán">
          <h2>{`Ghé ${CAFE.name}`}</h2>
          <p>{`${CAFE.address.street}, ${CAFE.address.district}, ${CAFE.address.city}. Đồ uống từ ${MIN_PRICE}k.`}</p>
          <div className="hero-actions">
            <a className="btn btn-main" href="/#menu">Xem menu</a>
            <a className="btn btn-ghost" href={MAPS_URL} target="_blank" rel="noopener">Chỉ đường</a>
            <a className="btn btn-ghost" href={`tel:${PHONE_TEL}`}>Gọi quán</a>
          </div>
        </aside>
        {related && related.length ? (
          <section className="related" aria-labelledby="rel-h">
            <h2 id="rel-h">Đọc thêm</h2>
            <div className="cards">{related.map(p => <PostCard key={p.slug} post={p} />)}</div>
          </section>
        ) : null}
      </div>
    </article>
  );
}

export function NotFound() {
  return (
    <section className="page-head" style={{ paddingBottom: 72 }}>
      <div className="wrap">
        <h1>Không tìm thấy trang</h1>
        <p>Trang này không có hoặc đã chuyển chỗ.</p>
        <div className="hero-actions"><a className="btn btn-main" href="/">Về trang chủ</a><a className="btn btn-ghost" href="/blog">Đọc blog</a></div>
      </div>
    </section>
  );
}
