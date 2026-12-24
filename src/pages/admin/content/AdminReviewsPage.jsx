import { Link } from "react-router-dom";
import { useApiResource } from "../../../api.js";
import ResourceStatus from "../../../components/common/ResourceStatus.jsx";
import { formatDate } from "../../../utils/format.js";
import { REVIEW_STATES, today } from "./labels.js";
import { Empty, Heading, Pill } from "./parts.jsx";

const GROUPS = [
  { title: "Chờ bạn duyệt", states: ["pending"], empty: "Không có bài nào chờ duyệt.", soonest: true },
  { title: "Đội đang làm", states: ["changes", "approved", "writing"] },
  { title: "Sắp đăng", states: ["scheduled"] },
  { title: "Đã đăng", states: ["published", "auto"] },
];

export default function AdminReviewsPage() {
  const { data: posts, loading, error } = useApiResource("/admin/cms/reviews");

  return (
    <section className="admin-insight-page" id="duyet-bai" data-section-label="Duyệt bài">
      <Heading eyebrow="Nội dung" title="Bài của đội nội dung">
        Bài có trong Lịch nội dung lên web theo ngày trong lịch. <Link to="/admin/plan">Về Lịch nội dung</Link>
      </Heading>
      <ResourceStatus loading={loading} error={error} />
      {!loading && !error && GROUPS.map(({ title, states, empty, soonest }) => {
        const group = posts
          .filter((post) => states.includes(post.state))
          .sort((a, b) => (soonest ? a.publishOn.localeCompare(b.publishOn) : b.publishOn.localeCompare(a.publishOn)));
        if (group.length === 0 && !empty) return null;
        return (
          <section className="content-group" key={title}>
            <h3>{title} <span>{group.length}</span></h3>
            {group.length === 0 && <Empty>{empty}</Empty>}
            <ul className="content-list">
              {group.map((post) => {
                const [label, tone] = REVIEW_STATES[post.state];
                const late = post.state === "pending" && post.deadline && post.deadline < today();
                return (
                  <li key={post.slug}>
                    <Link to={`/admin/reviews/${post.slug}`}>
                      <span className="content-list-copy">
                        <strong>{post.title}</strong>
                        <span>
                          {post.tag || "Blog"} · đăng {formatDate(post.publishOn)}
                          {post.comments.length > 0 && ` · ${post.comments.length} góp ý`}
                        </span>
                      </span>
                      <span className="content-list-side">
                        <Pill tone={late ? "is-error" : tone}>{label}</Pill>
                        {post.state === "pending" && post.deadline && <span>{late ? "Quá hạn duyệt" : "Hạn duyệt"} {formatDate(post.deadline)}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </section>
  );
}
