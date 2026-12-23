import { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApiResource } from "../api.js";
import { arrange, closingPhotoOf, shopPhoto, splitArticle } from "../article.js";
import { SITE_URL } from "../cafe.js";
import ArticleHero, { PhotoCaption, topicPath } from "../components/ArticleHero.jsx";
import { ArticleToc, ArticleTocFold } from "../components/ArticleToc.jsx";
import DrinkCard from "../components/DrinkCard.jsx";
import { Photo } from "../components/Photo.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import ScrollProgress from "../components/ScrollProgress.jsx";
import SeoMetadata from "../components/SeoMetadata.jsx";
import { DrinkPhoto, StockPhoto } from "../components/StockPhoto.jsx";
import StoryTile from "../components/StoryTile.jsx";
import { formatPrice } from "../format.js";
import { getMenuItemPath, slugifyMenuName } from "../menuSlug.js";
import { postMeta } from "../seo.js";
import { BlogNextSteps } from "./BlogPage.jsx";
import NotFoundPage from "./NotFoundPage.jsx";

/** Nội dung bài là HTML đã được máy chủ lọc. */
const Prose = ({ html, className = "" }) => <div className={`prose ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;

/** Món của bài, đặt ở lề ngay đầu bài: một món thì hiện cả thẻ để gọi luôn, nhiều món thì xếp danh sách. */
function DrinksAside({ drinks }) {
  if (drinks.length === 1) return <DrinkCard item={drinks[0]} sizes="(max-width: 700px) 60vw, 300px" />;
  return (
    <div className="mag-drinks">
      <h2>Món trong bài</h2>
      <ul>
        {drinks.map((item) => (
          <li key={item.id}>
            <Link to={getMenuItemPath(item)}>
              <DrinkPhoto item={item} sizes="64px" alt="" />
              <span>{item.name}<b>{formatPrice(item.price)}</b></span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ArticleBody({ post, drinks }) {
  const navigate = useNavigate();
  const article = useMemo(() => splitArticle(post.html), [post.html]);
  const plan = useMemo(() => arrange(post, article, drinks.length > 0), [post, article, drinks.length]);
  const body = useMemo(() => article.sections.filter((section) => !section.isSources), [article]);
  const sources = article.sections.filter((section) => section.isSources);
  const isBenefit = post.tag === "Công dụng";
  const hasToc = body.length > 2;

  // Liên kết trong bài đi qua bộ định tuyến để không tải lại trang.
  function followLink(event) {
    const link = event.target.closest(".prose a[href]");
    if (!link || event.defaultPrevented || event.button !== 0 || link.target) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const url = new URL(link.href);
    if (![window.location.origin, SITE_URL].includes(url.origin) || /\.\w+$/.test(url.pathname)) return;
    event.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  }

  return (
    <div className={`mag-body${hasToc ? "" : " has-no-toc"}`} onClick={followLink}>
      {hasToc && <ArticleToc sections={body} />}
      <div className="mag-flow">
        {hasToc && <ArticleTocFold sections={body} />}
        {(article.lead || drinks.length > 0) && (
          <div className="mag-row">
            <div>
              <Prose className="is-lead" html={article.lead} />
              {plan.opensWithFirst && <section aria-labelledby={body[0].id}><Prose html={body[0].html} /></section>}
            </div>
            {drinks.length > 0 && <aside className="mag-aside"><DrinksAside drinks={drinks} /></aside>}
          </div>
        )}
        {body.map((section, index) => {
          if (index === 0 && plan.opensWithFirst) return null;
          const photo = shopPhoto(plan.beside[index]);
          const hasQuote = plan.quoteAt === index;
          const isCare = isBenefit && section.isCare;
          return [
            plan.photoAt === index && (
              <figure className="mag-wide" key="anh">
                <StockPhoto name={plan.photo.key} sizes="(max-width: 1100px) 100vw, 1080px" />
                <PhotoCaption photo={plan.photo} />
              </figure>
            ),
            <section className={`mag-row${photo ? " is-spread" : section.isWide ? " is-wide" : ""}${isCare ? " is-care" : ""}`} aria-labelledby={section.id} key={section.id}>
              <Prose html={section.html} />
              {hasQuote && <aside className="mag-aside"><blockquote className="mag-quote">{post.quote}</blockquote></aside>}
              {photo && <figure><Photo photo={photo} sizes="(max-width: 860px) 100vw, 520px" width={800} /></figure>}
            </section>,
          ];
        })}
        {(sources.length > 0 || isBenefit) && (
          <footer className="mag-sources">
            {sources.map((section) => <Prose html={section.html} key={section.id} />)}
            {isBenefit && <p>Bài tổng hợp từ các nguồn ghi trong bài, để tham khảo khi chọn món, không thay lời khuyên của bác sĩ.</p>}
          </footer>
        )}
      </div>
    </div>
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

  // Món chính của bài nằm ở lề đầu bài; các món khác có nhắc tên thì xếp thành hàng ở cuối, để không món nào hiện hai lần.
  const text = post.html.toLowerCase();
  const named = menu.filter((item) => post.items?.includes(slugifyMenuName(item.name))).slice(0, 6);
  const others = menu.filter((item) => !named.includes(item) && text.includes(item.name.toLowerCase())).slice(0, 8);
  const mainDrinks = named.length > 0 || others.length > 4 ? named : others;
  const mentioned = mainDrinks === others || others.length < 3 ? [] : others;
  const [next, ...more] = related;

  return (
    <>
      <SeoMetadata meta={postMeta(post)} />
      <ScrollProgress />
      <article className="mag" id="bai-viet">
        <ArticleHero post={post} />
        <ArticleBody post={post} drinks={mainDrinks} key={post.slug} />
      </article>
      {mentioned.length > 0 && (
        <section className="home-block is-mist" aria-labelledby="mon-trong-bai">
          <div className="mag-container">
            <header className="block-head"><h2 id="mon-trong-bai">{mainDrinks.length > 0 ? "Món khác nhắc trong bài" : "Món nhắc trong bài"}</h2><Link className="text-link" to="/menu">Xem cả menu</Link></header>
            <div className="drink-rail">
              {mentioned.map((item, index) => <DrinkCard item={item} order={index} key={item.id} sizes="(max-width: 760px) 62vw, 260px" />)}
            </div>
          </div>
        </section>
      )}
      {next && (
        <section className="home-block" id="doc-tiep" aria-labelledby="blog-more-heading">
          <div className="mag-container">
            <header className="block-head"><h2 id="blog-more-heading">Đọc tiếp</h2><Link className="text-link" to={post.tag ? topicPath(post.tag) : "/blog"}>{post.tag ? `Cả chuyên mục ${post.tag}` : "Tất cả bài viết"}</Link></header>
            <div className="mag-next">
              <StoryTile post={next} size="lead" showTag />
              <div>{more.map((entry) => <StoryTile post={entry} size="mid" showTag key={entry.slug} />)}</div>
            </div>
          </div>
        </section>
      )}
      <BlogNextSteps photo={closingPhotoOf(post.slug)} />
    </>
  );
}
