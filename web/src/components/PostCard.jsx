import { dateVi } from '../data.js';
import { coverFor } from './Illustrations.jsx';

// Thẻ bài viết: ảnh bìa (ảnh tải lên trong /quan-tri, hoặc hình minh hoạ theo chủ đề), ngày, tiêu đề, mô tả
export function PostCard({ post, delay = 0, level = 3 }) {
  const Cover = coverFor(post.tag);
  const H = level === 2 ? 'h2' : 'h3'; // /blog không có h2 ở trên nên thẻ dùng h2, để đề mục không nhảy cấp
  return (
    <article className="card reveal" style={{ '--d': `${delay}s` }}>
      <div className="card-cover">{post.cover ? <img src={post.cover} alt="" loading="lazy" decoding="async" /> : <Cover preserveAspectRatio="xMidYMid slice" />}</div>
      <div className="card-body">
        <div className="meta">{post.tag ? <span className="tag">{post.tag}</span> : null}<time dateTime={post.date}>{dateVi(post.date)}</time></div>
        <H><a href={`/blog/${post.slug}`}>{post.title}</a></H>
        <p>{post.description}</p>
      </div>
    </article>
  );
}
