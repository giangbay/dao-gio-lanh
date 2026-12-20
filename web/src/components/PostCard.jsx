import { dateVi } from '../data.js';
import { coverFor } from './Illustrations.jsx';

// Thẻ bài viết: ảnh bìa (ảnh tải lên trong /quan-tri, hoặc hình minh hoạ theo chủ đề), ngày, tiêu đề, mô tả
export function PostCard({ post, delay = 0 }) {
  const Cover = coverFor(post.tag);
  return (
    <article className="card reveal" style={{ '--d': `${delay}s` }}>
      <div className="card-cover">{post.cover ? <img src={post.cover} alt="" loading="lazy" decoding="async" /> : <Cover preserveAspectRatio="xMidYMid slice" />}</div>
      <div className="card-body">
        <div className="meta">{post.tag ? <span className="tag">{post.tag}</span> : null}<time dateTime={post.date}>{dateVi(post.date)}</time></div>
        <h3><a href={`/blog/${post.slug}`}>{post.title}</a></h3>
        <p>{post.description}</p>
      </div>
    </article>
  );
}
