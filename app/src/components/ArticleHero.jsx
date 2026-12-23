import { Link } from "react-router-dom";
import { layoutOf, shopPhoto, shopPhotosOf } from "../article.js";
import { formatDate } from "../format.js";
import { creditOf, stockPhotoOf, stockSrc } from "../stockPhotos.js";
import { Photo } from "./Photo.jsx";
import Icon from "./Icon.jsx";

export const topicPath = (tag) => `/blog?chu-de=${encodeURIComponent(tag)}`;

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
      src={photo ? stockSrc(photo.key, 1200) : post.cover}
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
  mon: "(max-width: 860px) 100vw, 52vw",
  "cam-nang": "(max-width: 1440px) 100vw, 1360px",
  quan: "(max-width: 860px) 100vw, 480px",
};

/** Đầu bài theo khuôn của bài. */
export default function ArticleHero({ post }) {
  const layout = layoutOf(post);
  const stock = stockPhotoOf(post.cover);
  const second = layout === "quan" && shopPhoto(shopPhotosOf(post.slug).second);
  return (
    <header className={`mag-hero is-${layout}`}>
      <div className="mag-hero-copy">
        <nav className="crumbs" aria-label="Điều hướng">
          <Link to="/blog">Blog</Link>
          {post.tag && <><Icon name="chevron" /><Link to={topicPath(post.tag)}>{post.tag}</Link></>}
        </nav>
        <h1>{post.title}</h1>
        <div className="mag-hero-deck">
          <p>{post.description}</p>
          <small>
            <time dateTime={post.date}>{formatDate(post.date)}</time>
            <span>{post.minutes} phút đọc</span>
            {post.updated && <span>Cập nhật <time dateTime={post.updated}>{formatDate(post.updated)}</time></span>}
          </small>
        </div>
      </div>
      <figure className="mag-hero-photo">
        <div className="mag-hero-frame">
          <Cover post={post} sizes={SIZES[layout]} />
          {second && <Photo photo={second} sizes="(max-width: 860px) 50vw, 300px" width={800} />}
        </div>
        {stock && <PhotoCaption photo={stock} />}
      </figure>
    </header>
  );
}
