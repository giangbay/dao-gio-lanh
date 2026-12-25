import { useMemo } from "react";
import { arrange, shopPhoto } from "../../utils/article.js";
import { isNutrition } from "../../data/blogTopics.js";
import { Photo } from "../common/Photo.jsx";
import { StockPhoto } from "../common/StockPhoto.jsx";
import { PhotoCaption } from "./ArticleHero.jsx";
import { ArticleTocFold } from "./ArticleToc.jsx";

/** Nội dung bài là HTML đã được máy chủ lọc. */
const Prose = ({ html, className = "" }) => <div className={`prose ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;

/** Thân bài kiểu tạp chí. Dùng cho trang khách đọc và cho khung đọc thử ở trang quản trị. */
export default function ArticleBody({ post, article, body, hasToc = true }) {
  const plan = useMemo(() => arrange(post, article), [post, article]);
  const sources = article.sections.filter((section) => section.isSources);
  const isBenefit = isNutrition(post);

  return (
    <div className="reader-text">
      {hasToc && body.length > 2 && <ArticleTocFold sections={body} />}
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
