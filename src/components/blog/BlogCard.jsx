import { Link } from "react-router-dom";
import { formatDate } from "../../utils/format.js";
import { stockPhotoOf } from "../../data/stockPhotos.js";
import { TopicChip } from "./StoryTile.jsx";
import { focusStyle } from "../../utils/photoFocus.js";

/** Các cỡ của ảnh bìa có sẵn trên web, để trình duyệt chọn cỡ vừa khung. */
export const localSrcSet = (cover) => {
  const [, base] = /^(\/photos\/.+)-\d+\.webp$/.exec(cover) ?? [];
  if (!base) return undefined;
  const widths = stockPhotoOf(cover)?.widths ?? [480, 800];
  return widths.map((width) => `${base}-${width}.webp ${width}w`).join(", ");
};

export default function BlogCard({ post, headingLevel: Heading = "h3", order = 0 }) {
  return (
    <article className="story-card" data-reveal style={{ "--order": order % 3 }}>
      <div className="story-card-photo" data-morph>
        <img
          style={focusStyle(post.cover)}
          src={post.cover}
          srcSet={localSrcSet(post.cover)}
          sizes="(max-width: 700px) 100vw, 380px"
          alt={post.coverAlt}
          width="800"
          height="534"
          loading="lazy"
          decoding="async"
        />
      </div>
      <div className="story-card-copy">
        <TopicChip post={post} />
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
