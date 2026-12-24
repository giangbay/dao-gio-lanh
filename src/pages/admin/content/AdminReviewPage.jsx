import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchApi, useApiResource } from "../../../api.js";
import ResourceStatus from "../../../components/common/ResourceStatus.jsx";
import { formatDate, formatDateTime } from "../../../utils/format.js";
import { REVIEW_STATES } from "./labels.js";
import { Empty, Pill } from "./parts.jsx";

const KINDS = { comment: "Góp ý", changes: "Yêu cầu sửa", approve: "Duyệt" };
const SENT = { comment: "Đã gửi góp ý cho đội.", changes: "Đã gửi yêu cầu sửa cho đội.", approve: "Đã duyệt bài." };

export default function AdminReviewPage() {
  const { slug } = useParams();
  const { data: posts, loading, error, setData } = useApiResource("/admin/cms/reviews");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ text: "" });
  const post = posts.find((entry) => entry.slug === slug);

  async function send(action) {
    const text = note.trim();
    if (action !== "approve" && !text) return setMessage({ text: "Bạn ghi góp ý trước rồi hãy gửi.", error: true });
    setBusy(true);
    setMessage({ text: "" });
    try {
      const updated = await fetchApi("/admin/cms/reviews/decide", { method: "POST", body: JSON.stringify({ slug, action, text }) });
      setData((current) => current.map((entry) => (entry.slug === slug ? updated : entry)));
      setNote("");
      setMessage({ text: SENT[action] });
    } catch (problem) {
      setMessage({ text: problem.message, error: true });
    } finally {
      setBusy(false);
    }
  }

  const back = <Link className="content-back" to={post?.plan ? `/admin/plan?bai=${post.plan}` : "/admin/plan"}>← Lịch nội dung</Link>;
  if (!post) {
    return (
      <section className="admin-insight-page">
        {back}
        <ResourceStatus loading={loading} error={error} />
        {!loading && !error && <Empty>Không tìm thấy bài này. Có thể đội đã đổi tên bài.</Empty>}
      </section>
    );
  }

  const [label, tone] = REVIEW_STATES[post.state];
  const decided = ["published", "scheduled"].includes(post.state);
  return (
    <section className="admin-insight-page" id="duyet-mot-bai" data-section-label="Duyệt bài">
      <header className="post-form-bar">
        {back}
        <Pill tone={tone}>{label}</Pill>
        {post.live && (
          <div className="content-actions">
            <a className="button button-outline" href={`/blog/${post.slug}`} target="_blank" rel="noopener">Xem trên web</a>
          </div>
        )}
      </header>

      <div className="post-form">
        <article className="content-panel review-article">
          <h2>{post.title}</h2>
          {post.photos?.length > 0 && (
            <div className="review-photos">
              {post.photos.map(({ src, alt }) => <img key={src} src={src} alt={alt} loading="lazy" />)}
            </div>
          )}
          <div className="prose" dangerouslySetInnerHTML={{ __html: post.html }} />
          {post.social && (
            <section className="review-social" aria-labelledby="bai-mang-xa-hoi">
              <h3 id="bai-mang-xa-hoi">Bài đăng kèm trên Google và Facebook</h3>
              {post.social.photo && <img src={post.social.photo} alt="Ảnh đăng kèm" loading="lazy" />}
              {[["Google", post.social.google], ["Facebook", post.social.facebook]].map(([name, words]) => words && (
                <div key={name}><strong>{name}</strong><p>{words}</p></div>
              ))}
            </section>
          )}
        </article>

        <aside className="post-form-side" aria-label="Duyệt bài">
          <fieldset>
            <legend>Ý kiến của bạn</legend>
            <textarea
              aria-label="Góp ý cho đội"
              rows={5}
              maxLength={4000}
              placeholder="Đoạn nào cần sửa, thêm hay bỏ?"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <div className="review-actions">
              {!decided && <button className="button" type="button" disabled={busy} onClick={() => send("approve")}>{post.approval ? "Duyệt bài" : "Cho đăng theo lịch"}</button>}
              <button className="button button-outline" type="button" disabled={busy} onClick={() => send("changes")}>Yêu cầu sửa</button>
              <button className="button button-outline" type="button" disabled={busy} onClick={() => send("comment")}>Chỉ góp ý</button>
            </div>
            {message.text && (
              <p className={`content-message${message.error ? " is-error" : ""}`} role={message.error ? "alert" : "status"}>{message.text}</p>
            )}
            <p className="content-hint">{!post.approval
              ? "Bài tự lên web lúc 7:00 của ngày đăng, không cần duyệt. Bấm Yêu cầu sửa thì bài được giữ lại cho tới khi đội sửa xong."
              : post.plan
                ? "Duyệt xong, bài tự lên web lúc 7:00 của ngày đăng. Chưa duyệt thì bài được giữ lại."
                : "Duyệt kèm góp ý thì đội sửa xong mới lên lịch. Bài lên web sớm nhất 7 ngày sau ngày duyệt."}</p>
          </fieldset>

          <fieldset>
            <legend>Thông tin</legend>
            <dl className="review-facts">
              <div><dt>Ngày đăng</dt><dd>{formatDate(post.publishOn)}</dd></div>
              {post.deadline && <div><dt>Hạn duyệt</dt><dd>{formatDate(post.deadline)}</dd></div>}
              {post.approvedOn && <div><dt>Đã duyệt</dt><dd>{formatDate(post.approvedOn)}</dd></div>}
              <div><dt>Bản</dt><dd>{post.rev}</dd></div>
              <div><dt>Độ dài</dt><dd>{post.minutes} phút đọc</dd></div>
              <div><dt>Chủ đề</dt><dd>{post.tag || "Blog"}</dd></div>
            </dl>
            <p className="content-hint"><strong>Mô tả trên Google:</strong> {post.description}</p>
            {post.keywords && <p className="content-hint"><strong>Từ khoá:</strong> {post.keywords}</p>}
          </fieldset>

          <fieldset>
            <legend>Trao đổi với đội</legend>
            {post.comments.length === 0 && <p className="content-hint">Chưa có góp ý nào.</p>}
            <ol className="review-thread">
              {[...post.comments].reverse().map((comment) => (
                <li key={comment.at}>
                  <strong>{KINDS[comment.kind] ?? comment.kind}</strong>
                  <span>bản {comment.rev} · {formatDateTime(comment.at)}</span>
                  {comment.text && <p>{comment.text}</p>}
                </li>
              ))}
            </ol>
          </fieldset>
        </aside>
      </div>
    </section>
  );
}
