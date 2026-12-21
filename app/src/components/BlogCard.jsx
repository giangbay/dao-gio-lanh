import { Link } from "react-router-dom";
import { formatDate } from "../format.js";

export default function BlogCard({ post, headingLevel: Heading = "h3" }) {
  return (
    <Link className="home-journal-card" to={`/blog/${post.slug}`}>
      <img src={post.cover} alt={post.coverAlt} width="800" height="600" loading="lazy" decoding="async" />
      <div>
        <span>
          {post.tag ? `${post.tag} · ` : ""}
          <time dateTime={post.date}>{formatDate(post.date)}</time>
          {post.minutes ? ` · ${post.minutes} phút đọc` : ""}
        </span>
        <Heading>{post.title}</Heading>
        <p>{post.description}</p>
        <strong>Đọc bài <span aria-hidden="true">↗</span></strong>
      </div>
    </Link>
  );
}
