import { dateVi } from '../data.js';

export function PostCard({ post }) {
  return (
    <article className="card">
      <div className="meta">{post.tag ? <span className="tag">{post.tag}</span> : null}<time dateTime={post.date}>{dateVi(post.date)}</time></div>
      <h3><a href={`/blog/${post.slug}`}>{post.title}</a></h3>
      <p>{post.description}</p>
    </article>
  );
}
