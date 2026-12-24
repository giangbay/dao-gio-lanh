import { Link } from "react-router-dom";
import { layoutOf, shopPhoto, shopPhotosOf } from "../../utils/article.js";
import { topicOf, topicPath } from "../../data/blogTopics.js";
import { formatDate } from "../../utils/format.js";
import { creditOf, stockPhotoOf, stockSrc } from "../../data/stockPhotos.js";
import { Photo } from "../common/Photo.jsx";
import Icon from "../common/Icon.jsx";
import { focusStyle } from "../../utils/photoFocus.js";

/** Dòng chú thích dưới ảnh: trong ảnh có gì, và ảnh minh hoạ lấy từ đâu. */
export function PhotoCaption({ photo }) {
  return (
    <figcaption>
      {photo.alt}. <span>Minh hoạ: <a href={photo.link} target="_blank" rel="noopener noreferrer">{creditOf(photo)}</a></span>
    </figcaption>
  );
}

function Cover({ post, sizes }) {
  const photo = stockPhotoOf(post.cover);
  const shop = shopPhoto(/^\/photos\/web\/([\w-]+)-\d+\.webp$/.exec(post.cover)?.[1]);
  if (shop) return <Photo photo={shop} alt={post.coverAlt} sizes={sizes} loading="eager" fetchPriority="high" />;
  return (
    <img
      style={focusStyle(post.cover)}
      src={photo ? stockSrc(photo.key, 800) : post.cover}
      srcSet={photo?.widths.map((width) => `${stockSrc(photo.key, width)} ${width}w`).join(", ")}
      sizes={photo ? sizes : undefined}
      alt={post.coverAlt}
      width="1200"
      height="800"
      fetchPriority="high"
    />
  );
}

const SIZES = {
  mon: "(max-width: 860px) 100vw, 420px",
  "cam-nang": "(max-width: 1000px) 100vw, 800px",
  quan: "(max-width: 860px) 100vw, 380px",
};

/** Đầu bài theo khuôn của bài. */
export default function ArticleHero({ post }) {
  const layout = layoutOf(post);
  const stock = stockPhotoOf(post.cover);
  const second = layout === "quan" && shopPhoto(shopPhotosOf(post.slug).second);
  const topic = topicOf(post);
  return (
    <header className={`mag-hero is-${layout}`}>
      <div className="mag-hero-copy">
        <nav className="crumbs" aria-label="Điều hướng">
          <Link to="/blog">Blog</Link>
          <Icon name="chevron" /><Link to={topicPath(topic)}>{topic.name}</Link>
        </nav>
        <h1>{post.title}</h1>
        <p className="mag-hero-deck">{post.description}</p>
        <small>
          <time dateTime={post.date}>{formatDate(post.date)}</time>
          <span>{post.minutes} phút đọc</span>
          {post.updated && <span>Cập nhật <time dateTime={post.updated}>{formatDate(post.updated)}</time></span>}
        </small>
      </div>
      <figure className="mag-hero-photo">
        <div className="mag-hero-frame hero-photo" style={stock && { backgroundImage: `url(${stockSrc(stock.key, 480)})` }}>
          <Cover post={post} sizes={SIZES[layout]} />
          {second && <Photo photo={second} sizes="(max-width: 860px) 50vw, 220px" width={480} />}
        </div>
        {stock && <PhotoCaption photo={stock} />}
      </figure>
    </header>
  );
}
