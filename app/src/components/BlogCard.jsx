import { Link } from "react-router-dom";
import { formatDate } from "../format.js";
import { stockPhotoOf } from "../stockPhotos.js";

const localSrcSet = (cover) => {
  const [, base] = /^(\/photos\/.+)-\d+\.webp$/.exec(cover) ?? [];
  if (!base) return undefined;
  const widths = stockPhotoOf(cover)?.widths ?? [480, 800];
  return widths.map((width) => `${base}-${width}.webp ${width}w`).join(", ");
};

export default function BlogCard({ post, headingLevel: Heading = "h3", featured = false, order = 0 }) {
  return (
    <article className={`story-card${featured ? " is-featured" : ""}`} data-reveal style={{ "--order": order % 3 }}>
      <div className="story-card-photo">
        <img
          src={post.cover}
          srcSet={localSrcSet(post.cover)}
          sizes={featured ? "(max-width: 900px) 100vw, 680px" : "(max-width: 700px) 100vw, 380px"}
          alt={post.coverAlt}
          width="800"
          height="534"
          loading={featured ? "eager" : "lazy"}
          fetchPriority={featured ? "high" : undefined}
          decoding="async"
        />
      </div>
      <div className="story-card-copy">
        {post.tag && <span className="tag">{post.tag}</span>}
        <Heading><Link to={`/blog/${post.slug}`}>{post.title}</Link></Heading>
        <p>{post.description}</p>
        <small>
          <time dateTime={post.date}>{formatDate(post.date)}</time>
          {post.minutes ? <span>{post.minutes} phút đọc</span> : null}
        </small>
      </div>
    </article>
  );
}
