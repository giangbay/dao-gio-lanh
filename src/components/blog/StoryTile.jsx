import { Link } from "react-router-dom";
import { shopPhoto } from "../../utils/article.js";
import { topicOf } from "../../data/blogTopics.js";
import { photoSrcSet } from "../../photos.js";
import { stockPhotoOf, stockSrc } from "../../data/stockPhotos.js";
import { formatDate } from "../../utils/format.js";
import { focusStyle } from "../../utils/photoFocus.js";

const srcSetOf = (cover) => {
  const stock = stockPhotoOf(cover);
  if (stock) return stock.widths.map((width) => `${stockSrc(stock.key, width)} ${width}w`).join(", ");
  const shop = shopPhoto(/^\/photos\/web\/([\w-]+)-\d+\.webp$/.exec(cover)?.[1]);
  return shop ? photoSrcSet(shop) : undefined;
};

export function TopicChip({ post }) {
  const topic = topicOf(post);
  return <span className={`topic-chip is-${topic.slug}`}>{topic.name}</span>;
}

function Cover({ post, sizes, eager }) {
  return (
    <span className="tile-photo" data-morph>
      <img style={focusStyle(post.cover)} src={post.cover} srcSet={srcSetOf(post.cover)} sizes={sizes} alt={post.coverAlt} width="800" height="534"
        loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" />
    </span>
  );
}

const Minutes = ({ post }) => (post.minutes ? <span>{post.minutes} phút đọc</span> : null);

const PostDate = ({ post }) => <time dateTime={post.date}>{formatDate(post.date)}</time>;

/** Bài nổi bật: ảnh phủ cả ô, chữ nằm trên ảnh. */
export function LeadStory({ post, headingLevel: Heading = "h2", eager = false }) {
  return (
    <article className="tile is-lead">
      <Cover post={post} sizes="(max-width: 860px) 100vw, 860px" eager={eager} />
      <div className="tile-copy">
        <TopicChip post={post} />
        <Heading><Link to={`/blog/${post.slug}`}>{post.title}</Link></Heading>
        <p>{post.description}</p>
        <small><PostDate post={post} /><Minutes post={post} /></small>
      </div>
    </article>
  );
}

/** Bài nhỏ: ảnh vuông bên cạnh, tên bài và danh mục. */
export function StoryRow({ post, headingLevel: Heading = "h3", eager = false, isWide = false }) {
  return (
    <article className="tile is-row">
      <Cover post={post} sizes={isWide ? "260px" : "132px"} eager={eager} />
      <div className="tile-copy">
        <Heading><Link to={`/blog/${post.slug}`}>{post.title}</Link></Heading>
        {isWide && <p>{post.description}</p>}
        <small><TopicChip post={post} /><PostDate post={post} /><Minutes post={post} /></small>
      </div>
    </article>
  );
}

/** Bài trên kệ kéo ngang: ảnh trên, chữ dưới. */
export function ShelfStory({ post, headingLevel: Heading = "h3" }) {
  return (
    <article className="tile is-shelf">
      <Cover post={post} sizes="280px" />
      <div className="tile-copy">
        <TopicChip post={post} />
        <Heading><Link to={`/blog/${post.slug}`}>{post.title}</Link></Heading>
        <small><PostDate post={post} /><Minutes post={post} /></small>
      </div>
    </article>
  );
}
