// Soạn một bài. Nội dung đang viết được giữ trên máy này sau mỗi lần gõ, nên lỡ thoát ra cũng không mất.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { fetchApi, uploadMedia } from "../../../api.js";
import PostEditor from "../../../components/blog/PostEditor.jsx";
import { formatDate, formatDateTime } from "../../../utils/format.js";
import { slugifyMenuName } from "../../../menuSlug.js";
import { toWebImage } from "../../../utils/shrinkImage.js";
import { PLATFORMS, POST_STATUSES, POST_TONES, today, TOPICS } from "./labels.js";
import { Field, Options, Pill } from "./parts.jsx";

const NEW_POST = {
  title: "", slug: "", lang: "vi", platform: "web", topic: "drink", status: "draft", publishAt: "",
  seoTitle: "", seoDesc: "", keywords: "", mediaUrl: "", body: "",
};
const backupKey = (id) => `cafe448-bai-dang-soan:${id}`;
const readBackup = (id) => {
  try {
    return JSON.parse(window.localStorage.getItem(backupKey(id)));
  } catch {
    return null;
  }
};
const writeBackup = (id, value) => {
  try {
    if (value) window.localStorage.setItem(backupKey(id), JSON.stringify(value));
    else window.localStorage.removeItem(backupKey(id));
  } catch {
    // Trình duyệt chặn lưu trữ: vẫn soạn và lưu lên máy chủ bình thường.
  }
};
const fieldsOf = (post) =>
  Object.fromEntries(Object.keys(NEW_POST).map((key) => [key, (key === "body" ? post.bodyHtml : post[key]) ?? NEW_POST[key]]));

const Count = ({ value, max }) => <small className={value.length > max * 0.92 ? "is-near-limit" : ""}>{value.length}/{max}</small>;

export default function AdminPostEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState(null);
  const [form, setForm] = useState(null);
  const [plainText, setPlainText] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  const [restored, setRestored] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState({ text: "" });
  const currentId = useRef(null);

  const open = useCallback((saved, fields) => {
    setPost(saved);
    setForm(fields);
    setPlainText(new DOMParser().parseFromString(fields.body, "text/html").body.textContent);
    setEditorKey((key) => key + 1);
  }, []);

  useEffect(() => {
    if (currentId.current === id) return; // vừa lưu bài mới: chỉ đổi địa chỉ, giữ nguyên chỗ đang gõ
    currentId.current = id;
    setForm(null);
    setMessage({ text: "" });
    const show = (saved) => {
      const backup = readBackup(id);
      const useBackup = Boolean(backup && backup.at > (saved?.updated ?? 0));
      setRestored(useBackup);
      setDirty(useBackup);
      open(saved, useBackup ? { ...NEW_POST, ...backup.form } : saved ? fieldsOf(saved) : NEW_POST);
    };
    if (id === "new") {
      show(null);
      return;
    }
    fetchApi("/admin/cms/posts")
      .then((posts) => {
        const saved = posts.find((entry) => entry.id === id);
        if (saved) show(saved);
        else setMessage({ text: "Không tìm thấy bài này. Có thể bài đã bị xoá.", error: true });
      })
      .catch((error) => setMessage({ text: error.message, error: true }));
  }, [id, open]);

  function change(patch) {
    const next = { ...form, ...patch };
    setForm(next);
    setDirty(true);
    writeBackup(id, { at: Date.now(), form: next });
  }

  async function save(status = form.status) {
    if (busy) return;
    const publishAt = form.publishAt || (status === "published" ? today() : "");
    setBusy("save");
    setMessage({ text: "" });
    try {
      const saved = await fetchApi("/admin/cms/posts", {
        method: "POST",
        body: JSON.stringify({ ...form, status, publishAt, format: "html", ...(post ? { id: post.id } : {}) }),
      });
      writeBackup(id, null);
      currentId.current = saved.id;
      setPost(saved);
      setForm((current) => ({ ...current, status: saved.status, publishAt: saved.publishAt, slug: saved.slug }));
      setDirty(false);
      setRestored(false);
      const live = saved.platform === "web" && ["scheduled", "published"].includes(saved.status);
      setMessage({
        text: !live ? "Đã lưu." : saved.publishAt > today() ? `Đã hẹn. Bài tự lên web ngày ${formatDate(saved.publishAt)}.` : "Bài đã lên web.",
      });
      if (id !== saved.id) navigate(`/admin/posts/${saved.id}`, { replace: true });
    } catch (error) {
      setMessage({ text: error.message, error: true });
    } finally {
      setBusy("");
    }
  }

  async function remove() {
    if (!window.confirm(`Xoá bài “${post.title}”? Không lấy lại được.`)) return;
    try {
      await fetchApi(`/admin/cms/posts/${post.id}`, { method: "DELETE" });
      writeBackup(id, null);
      navigate("/admin/posts");
    } catch (error) {
      setMessage({ text: error.message, error: true });
    }
  }

  async function pickCover({ target }) {
    const file = target.files[0];
    target.value = "";
    if (!file) return;
    setBusy("cover");
    try {
      change({ mediaUrl: (await uploadMedia(await toWebImage(file))).url });
    } catch (error) {
      setMessage({ text: error.message, error: true });
    } finally {
      setBusy("");
    }
  }

  function discardBackup() {
    writeBackup(id, null);
    setRestored(false);
    setDirty(false);
    open(post, post ? fieldsOf(post) : NEW_POST);
  }

  const back = <Link className="content-back" to="/admin/posts">← Bài viết</Link>;
  if (!form) {
    return (
      <section className="admin-insight-page">
        {back}
        <p className={message.error ? "form-message form-message-error" : "resource-message"}>{message.text || "Đang mở bài…"}</p>
      </section>
    );
  }

  const onWeb = form.platform === "web";
  const future = form.publishAt > today();
  const released = post && ["scheduled", "published"].includes(post.status);
  const shownAs = !post ? "draft"
    : post.platform !== "web" || !released ? post.status
    : post.publishAt > today() ? "scheduled" : "published";
  const publishLabel = !onWeb ? "Đánh dấu đã đăng" : future ? "Hẹn đăng" : shownAs === "published" ? "Cập nhật trên web" : "Đăng lên web";
  const summary = plainText.replace(/\s+/g, " ").trim();

  return (
    <section
      className="admin-insight-page"
      id="soan-bai"
      data-section-label="Soạn bài"
      onKeyDown={(event) => {
        if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") return;
        event.preventDefault();
        save();
      }}
    >
      <header className="post-form-bar">
        {back}
        <Pill tone={POST_TONES[shownAs]}>{POST_STATUSES[shownAs]}</Pill>
        <span className="post-form-saved">
          {busy === "save" ? "Đang lưu…" : dirty ? "Chưa lưu" : post ? `Đã lưu lúc ${formatDateTime(post.updated)}` : ""}
        </span>
        <div className="content-actions">
          {shownAs === "published" && onWeb && (
            <a className="button button-outline" href={`/blog/${post.slug}`} target="_blank" rel="noopener">Xem trên web</a>
          )}
          <button className="button button-outline" type="button" disabled={Boolean(busy)} onClick={() => save()}>Lưu</button>
          <button className="button" type="button" disabled={Boolean(busy)} onClick={() => save(onWeb && future ? "scheduled" : "published")}>
            {publishLabel}
          </button>
        </div>
      </header>
      {message.text && (
        <p className={`content-message${message.error ? " is-error" : ""}`} role={message.error ? "alert" : "status"}>{message.text}</p>
      )}
      {restored && (
        <p className="content-message" role="status">
          Đây là phần bạn viết dở trên máy này, chưa lưu.{" "}
          <button type="button" onClick={discardBackup}>{post ? "Quay về bản đã lưu" : "Bỏ và viết bài mới"}</button>
        </p>
      )}

      <div className="post-form">
        <div className="post-form-main">
          <textarea
            className="post-form-title"
            aria-label="Tiêu đề bài viết"
            placeholder="Tiêu đề bài viết"
            rows={1}
            maxLength={200}
            value={form.title}
            onChange={(event) => change({ title: event.target.value.replace(/\n/g, " ") })}
          />
          <PostEditor
            key={editorKey}
            initialHtml={form.body}
            onChange={(body, text) => {
              change({ body });
              setPlainText(text);
            }}
          />
        </div>

        <aside className="post-form-side" aria-label="Thiết lập bài viết">
          <fieldset>
            <legend>Đăng bài</legend>
            <Field label="Nền tảng">
              <select value={form.platform} onChange={(event) => change({ platform: event.target.value })}><Options from={PLATFORMS} /></select>
            </Field>
            <Field label="Trạng thái">
              <select value={form.status} onChange={(event) => change({ status: event.target.value })}><Options from={POST_STATUSES} /></select>
            </Field>
            <Field label="Ngày đăng" hint={onWeb ? "Chọn ngày sau hôm nay để hẹn" : ""}>
              <input type="date" value={form.publishAt} onChange={(event) => change({ publishAt: event.target.value })} />
            </Field>
            <Field label="Chủ đề">
              <select value={form.topic} onChange={(event) => change({ topic: event.target.value })}><Options from={TOPICS} /></select>
            </Field>
          </fieldset>

          <fieldset>
            <legend>Ảnh bìa</legend>
            {form.mediaUrl
              ? <img className="post-form-cover" src={form.mediaUrl} alt="Ảnh bìa của bài" />
              : <p className="content-hint">Chưa có ảnh bìa. Blog sẽ dùng hình minh hoạ theo chủ đề.</p>}
            <div className="content-actions">
              <label className={`button button-outline button-small${busy === "cover" ? " is-busy" : ""}`}>
                {busy === "cover" ? "Đang tải…" : form.mediaUrl ? "Đổi ảnh" : "Chọn ảnh"}
                <input className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={Boolean(busy)} onChange={pickCover} />
              </label>
              {form.mediaUrl && (
                <button className="button button-outline button-small" type="button" onClick={() => change({ mediaUrl: "" })}>Bỏ ảnh</button>
              )}
            </div>
          </fieldset>

          {onWeb && (
            <fieldset>
              <legend>Trên Google</legend>
              <div className="post-form-google" aria-label="Bài trông thế này trên Google">
                <span>cafe448.com › blog › {form.slug || slugifyMenuName(form.title) || "…"}</span>
                <strong>{form.seoTitle || form.title || "Tiêu đề bài viết"}</strong>
                <p>{form.seoDesc || (summary.length > 160 ? `${summary.slice(0, 157)}…` : summary) || "Mô tả lấy từ đoạn đầu của bài."}</p>
              </div>
              <Field label="Tiêu đề trên Google" hint={<Count value={form.seoTitle} max={70} />}>
                <input maxLength={70} placeholder="Để trống: dùng tiêu đề bài" value={form.seoTitle} onChange={(event) => change({ seoTitle: event.target.value })} />
              </Field>
              <Field label="Mô tả trên Google" hint={<Count value={form.seoDesc} max={170} />}>
                <textarea rows={3} maxLength={170} placeholder="Để trống: lấy đoạn đầu của bài" value={form.seoDesc} onChange={(event) => change({ seoDesc: event.target.value })} />
              </Field>
              <Field label="Từ khoá">
                <input maxLength={300} placeholder="Cách nhau bằng dấu phẩy" value={form.keywords} onChange={(event) => change({ keywords: event.target.value })} />
              </Field>
              <Field label="Đường dẫn" hint={shownAs === "published" ? "Đổi thì link cũ không mở được nữa" : ""}>
                <input maxLength={120} placeholder="Tự tạo từ tiêu đề" value={form.slug} onChange={(event) => change({ slug: event.target.value })} />
              </Field>
            </fieldset>
          )}
          {post && <button className="content-delete" type="button" onClick={remove}>Xoá bài này</button>}
        </aside>
      </div>
    </section>
  );
}
