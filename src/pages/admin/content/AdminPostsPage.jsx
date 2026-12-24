import { useState } from "react";
import { Link } from "react-router-dom";
import { useApiResource } from "../../../api.js";
import ResourceStatus from "../../../components/common/ResourceStatus.jsx";
import { formatDate, formatDateTime } from "../../../utils/format.js";
import { PLATFORMS, POST_STATUSES, POST_TONES, TOPICS } from "./labels.js";
import { Empty, Heading, Options, Pill } from "./parts.jsx";

export default function AdminPostsPage() {
  const { data: posts, loading, error } = useApiResource("/admin/cms/posts");
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("");
  const [status, setStatus] = useState("");

  const keyword = search.trim().toLowerCase();
  const visible = posts
    .filter((post) =>
      post.title.toLowerCase().includes(keyword) &&
      (!platform || post.platform === platform) &&
      (!status || post.shownAs === status))
    .sort((a, b) => (b.publishAt || "").localeCompare(a.publishAt || "") || b.updated - a.updated);

  return (
    <section className="admin-insight-page" id="bai-viet-quan-tri" data-section-label="Bài viết">
      <Heading
        eyebrow="Nội dung"
        title="Bài viết của bạn"
        actions={
          <>
            <Link className="button button-outline" to="/admin/reviews">Bài của đội nội dung</Link>
            <Link className="button" to="/admin/posts/new">Viết bài mới</Link>
          </>
        }
      >
        Viết cho blog, hoặc ghi lại kế hoạch bài Facebook, TikTok, YouTube.
      </Heading>
      <div className="content-filters">
        <input type="search" aria-label="Tìm theo tiêu đề" placeholder="Tìm theo tiêu đề" value={search} onChange={(event) => setSearch(event.target.value)} />
        <select aria-label="Nền tảng" value={platform} onChange={(event) => setPlatform(event.target.value)}>
          <option value="">Mọi nền tảng</option>
          <Options from={PLATFORMS} />
        </select>
        <select aria-label="Trạng thái" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Mọi trạng thái</option>
          <Options from={POST_STATUSES} />
        </select>
      </div>
      <ResourceStatus loading={loading} error={error} />
      {!loading && !error && visible.length === 0 && (
        <Empty>{posts.length === 0 ? "Bạn chưa viết bài nào. Bấm “Viết bài mới” để bắt đầu." : "Không có bài nào khớp bộ lọc."}</Empty>
      )}
      <ul className="content-list">
        {visible.map((post) => (
          <li key={post.id}>
            <Link to={`/admin/posts/${post.id}`}>
              {post.mediaUrl ? <img src={post.mediaUrl} alt="" loading="lazy" /> : <span className="content-list-blank" aria-hidden="true">448</span>}
              <span className="content-list-copy">
                <strong>{post.title}</strong>
                <span>{PLATFORMS[post.platform]} · {TOPICS[post.topic] ?? "Khác"} · sửa lúc {formatDateTime(post.updated)}</span>
              </span>
              <span className="content-list-side">
                <Pill tone={POST_TONES[post.shownAs]}>{POST_STATUSES[post.shownAs]}</Pill>
                {post.publishAt && <time dateTime={post.publishAt}>{formatDate(post.publishAt)}</time>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
