import { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApiResource } from "../api.js";
import { arrange, shopPhoto, shopPhotosOf, splitArticle } from "../article.js";
import { isNutrition, topicOf, topicPath } from "../blogTopics.js";
import { SITE_URL } from "../cafe.js";
import AdSlot from "../components/AdSlot.jsx";
import ArticleHero, { PhotoCaption } from "../components/ArticleHero.jsx";
import { ArticleToc, ArticleTocFold, ArticleTocMenu } from "../components/ArticleToc.jsx";
import MiniDrink from "../components/MiniDrink.jsx";
import { Photo } from "../components/Photo.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import SeoMetadata from "../components/SeoMetadata.jsx";
import { StockPhoto } from "../components/StockPhoto.jsx";
import { LeadStory, StoryRow } from "../components/StoryTile.jsx";
import { slugifyMenuName } from "../menuSlug.js";
import { postMeta } from "../seo.js";
import { usePanels } from "../usePanels.js";
import NotFoundPage from "./NotFoundPage.jsx";

/** Nội dung bài là HTML đã được máy chủ lọc. */
const Prose = ({ html, className = "" }) => <div className={`prose ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;

function ArticleBody({ post, article, body }) {
  const plan = useMemo(() => arrange(post, article), [post, article]);
  const sources = article.sections.filter((section) => section.isSources);
  const isBenefit = isNutrition(post);

  return (
    <div className="reader-text">
      {body.length > 2 && <ArticleTocFold sections={body} />}
      {article.lead && <Prose className="is-lead" html={article.lead} />}
      {body.map((section, index) => {
        const photo = shopPhoto(plan.beside[index]);
        const isCare = isBenefit && section.isCare;
        return [
          plan.wideAt === index && (
            <figure className="mag-wide" key="anh">
              <StockPhoto name={plan.wide.key} sizes="(max-width: 1000px) 100vw, 760px" />
              <PhotoCaption photo={plan.wide} />
            </figure>
          ),
          <section className={`mag-part${photo ? " is-spread" : ""}${isCare ? " is-care" : ""}`} aria-labelledby={section.id} key={section.id}>
            {plan.smallAt === index && plan.small && (
              <figure className="mag-float">
                <StockPhoto name={plan.small.key} sizes="(max-width: 640px) 100vw, 300px" />
                <PhotoCaption photo={plan.small} />
              </figure>
            )}
            {photo && <figure><Photo photo={photo} sizes="(max-width: 700px) 100vw, 380px" width={800} /></figure>}
            <Prose html={section.html} />
          </section>,
          plan.quoteAt === index && <blockquote className="mag-quote" key="trich">{post.quote}</blockquote>,
        ];
      })}
      {(sources.length > 0 || isBenefit) && (
        <footer className="mag-sources">
          {sources.map((section) => <Prose html={section.html} key={section.id} />)}
          {isBenefit && <p>Bài tổng hợp từ các nguồn ghi trong bài, để tham khảo khi chọn món, không thay lời khuyên của bác sĩ.</p>}
        </footer>
      )}
    </div>
  );
}

/** Màn hình rộng: mục lục bên trái, bài nằm trong khung cuộn ở giữa, món và chỗ quảng cáo bên phải, vừa một màn hình. */
function Reader({ post, menu, related }) {
  const navigate = useNavigate();
  const article = useMemo(() => splitArticle(post.html), [post.html]);
  const body = useMemo(() => article.sections.filter((section) => !section.isSources), [article]);

  // Món chính của bài nằm ở cột phải; các món khác có nhắc tên thì xếp thành hàng ở cuối bài, để không món nào hiện hai lần.
  const text = post.html.toLowerCase();
  const named = menu.filter((item) => post.items?.includes(slugifyMenuName(item.name)));
  const others = menu.filter((item) => !named.includes(item) && text.includes(item.name.toLowerCase()));
  const drinks = (named.length > 0 ? named : others).slice(0, 3);
  const mentioned = [...named, ...others].filter((item) => !drinks.includes(item)).slice(0, 8);

  // Ảnh của quán đã có trong bài hay ở phần Đọc tiếp thì thẻ giới thiệu bên phải dùng ảnh khác.
  const shop = shopPhotosOf(post.slug);
  const usedPhotos = [shop.second, ...Object.values(shop.beside), ...[post, ...related].map(({ cover }) => /^\/photos\/web\/([\w-]+)-\d+/.exec(cover)?.[1])];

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
    <section className="panel reader" data-panel="Bài viết" id="bai-viet" aria-label="Bài viết">
      <div className="mag-container reader-grid">
        <div className="reader-left">{body.length > 2 && <ArticleToc sections={body} />}</div>
        <article className="reader-box" data-scroll-box="" tabIndex={0} aria-label={post.title} onClick={followLink}>
          <div className="reader-progress" aria-hidden="true" />
          {body.length > 2 && <ArticleTocMenu sections={body} />}
          <ArticleHero post={post} />
          <ArticleBody post={post} article={article} body={body} />
          {mentioned.length > 0 && (
            <div className="reader-drinks">
              <h2>{named.length > 0 ? "Món khác nhắc trong bài" : "Món nhắc trong bài"}</h2>
              <div className="mini-strip">{mentioned.map((item) => <MiniDrink item={item} key={item.id} />)}</div>
            </div>
          )}
        </article>
        <aside className="reader-right" aria-label="Món và giới thiệu">
          {drinks.length > 0 && (
            <section className="side-drinks">
              <h2>{drinks.length === 1 ? "Gọi thử ly này" : "Món trong bài"}</h2>
              {drinks.map((item) => <MiniDrink item={item} canAdd key={item.id} />)}
            </section>
          )}
          <AdSlot place="bai-viet" index={0} avoid={usedPhotos} />
          {drinks.length === 0 && <AdSlot place="bai-viet" index={1} avoid={usedPhotos} />}
        </aside>
      </div>
    </section>
  );
}

export default function BlogPostPage() {
  const { slug } = useParams();
  const { data, loading, error, status } = useApiResource(`/blog/${slug}`);
  const { data: menu } = useApiResource("/menu");
  const { post, related = [] } = data;
  usePanels(`${slug} ${Boolean(post)}`);

  if (status === 404) return <NotFoundPage />;
  if (!post) {
    return (
      <section className="panel reader"><div className="mag-container"><ResourceStatus loading={loading} error={error} /></div></section>
    );
  }
  const [next, ...more] = related;
  const topic = topicOf(post);

  return (
    <>
      <SeoMetadata meta={postMeta(post)} />
      <Reader post={post} menu={menu} related={related} key={post.slug} />
      {next && (
        <section className="panel is-night" data-panel="Đọc tiếp" id="doc-tiep" aria-labelledby="blog-more-heading">
          <div className="mag-container panel-body">
            <header className="panel-head">
              <h2 id="blog-more-heading">Đọc tiếp</h2>
              <Link className="text-link" to={topicPath(topic)}>Cả danh mục {topic.name}</Link>
            </header>
            <div className="front">
              <LeadStory post={next} headingLevel="h3" />
              <div className="front-side">{more.map((entry, index) => <StoryRow post={entry} order={index} key={entry.slug} />)}</div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
