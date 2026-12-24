import { useState } from "react";
import { Link } from "react-router-dom";
import { fetchApi } from "../api.js";
import { PHONE, PHONE_TEL } from "../data/cafe.js";
import { shrinkImage } from "../utils/shrinkImage.js";

const MAX_IMAGES = 2;
const EMPTY = { name: "", phone: "", message: "", website: "" };

function validate({ name, phone, message }) {
  const errors = {};
  if (!name.trim()) errors.name = "Bạn cho quán biết tên nhé.";
  if (!/^(?:\+?84|0)\d{9}$/.test(phone.replace(/[\s.\-()]/g, ""))) {
    errors.phone = "Số điện thoại chưa đúng (10 số, ví dụ 0912 345 678).";
  }
  if (message.trim().length < 5) errors.message = "Bạn viết góp ý vào đây nhé (ít nhất vài chữ).";
  return errors;
}

function Field({ name, label, error, children }) {
  return (
    <div className="feedback-field">
      <label htmlFor={`feedback-${name}`}>{label}</label>
      {children({
        id: `feedback-${name}`,
        name,
        "aria-invalid": Boolean(error),
        "aria-describedby": error ? `feedback-${name}-error` : undefined,
      })}
      {error && <p className="feedback-error" id={`feedback-${name}-error`}>{error}</p>}
    </div>
  );
}

export default function FeedbackPage() {
  const [form, setForm] = useState(EMPTY);
  const [images, setImages] = useState([]);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("editing"); // editing | sending | sent

  function update(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
  }

  async function addImages(event) {
    const files = [...event.target.files].slice(0, MAX_IMAGES - images.length);
    event.target.value = "";
    try {
      const added = [];
      for (const file of files) added.push((await shrinkImage(file)).toDataURL("image/jpeg", 0.82));
      setImages((current) => [...current, ...added].slice(0, MAX_IMAGES));
      setErrors((current) => ({ ...current, images: "" }));
    } catch {
      setErrors((current) => ({ ...current, images: "Không đọc được ảnh này. Bạn chọn ảnh JPG hoặc PNG nhé." }));
    }
  }

  async function submit(event) {
    event.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setMessage("Bạn xem lại các ô được đánh dấu nhé.");
      document.getElementById(`feedback-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    setStatus("sending");
    setMessage("");
    try {
      await fetchApi("/feedback", { method: "POST", body: JSON.stringify({ ...form, images }) });
      setStatus("sent");
    } catch (error) {
      setErrors(error.details ?? {});
      setMessage(error.status ? error.message : "Mạng đang chập chờn, bạn thử gửi lại nhé.");
      setStatus("editing");
    }
  }

  return (
    <section className="feedback-page" id="gop-y" data-section-label="Góp ý">
      <div className="feedback-inner">
        {status === "sent" ? (
          <div role="status">
            <h1>Cảm ơn bạn đã góp ý!</h1>
            <p>Quán đã nhận được. Nếu cần hỏi thêm, quán gọi theo số bạn để lại.</p>
            <div className="feedback-actions">
              <Link className="button" to="/menu">Xem menu</Link>
              <Link className="text-link" to="/">Về trang chủ</Link>
            </div>
          </div>
        ) : (
          <>
            <h1>Góp ý cho Cafe 448</h1>
            <p>
              Quán đọc từng góp ý. Cần gặp quán ngay, bạn gọi <a href={`tel:${PHONE_TEL}`}>{PHONE}</a>.
            </p>
            <form className="feedback-form" onSubmit={submit} noValidate>
              <Field name="name" label="Tên của bạn" error={errors.name}>
                {(props) => <input {...props} value={form.name} onChange={update} maxLength={80} autoComplete="name" />}
              </Field>
              <Field name="phone" label="Số điện thoại" error={errors.phone}>
                {(props) => (
                  <input {...props} value={form.phone} onChange={update} type="tel" maxLength={16} autoComplete="tel" placeholder="0912 345 678" />
                )}
              </Field>
              <Field name="message" label="Góp ý của bạn" error={errors.message}>
                {(props) => (
                  <textarea {...props} value={form.message} onChange={update} rows={6} maxLength={3000} placeholder="Đồ uống, phục vụ, chỗ ngồi… bạn muốn quán thay đổi điều gì?" />
                )}
              </Field>
              <div className="feedback-trap" aria-hidden="true">
                <label>Website<input name="website" value={form.website} onChange={update} tabIndex={-1} autoComplete="off" /></label>
              </div>
              <div className="feedback-field">
                <span className="feedback-label" id="feedback-images-label">Ảnh kèm theo (tối đa {MAX_IMAGES}, không bắt buộc)</span>
                <div className="feedback-images">
                  {images.map((source, index) => (
                    <div className="feedback-image" key={source.slice(-40)}>
                      <img src={source} alt={`Ảnh ${index + 1} bạn chọn`} />
                      <button type="button" aria-label={`Bỏ ảnh ${index + 1}`} onClick={() => setImages(images.filter((_, at) => at !== index))}>×</button>
                    </div>
                  ))}
                  {images.length < MAX_IMAGES && (
                    <label className="feedback-add">
                      Thêm ảnh
                      <input type="file" accept="image/*" multiple aria-describedby="feedback-images-label" onChange={addImages} />
                    </label>
                  )}
                </div>
                {errors.images && <p className="feedback-error" role="alert">{errors.images}</p>}
              </div>
              <div className="feedback-actions">
                <button className="button" type="submit" disabled={status === "sending"}>
                  {status === "sending" ? "Đang gửi…" : "Gửi góp ý"}
                </button>
                <span>Chỉ quán đọc, không đăng công khai.</span>
              </div>
              <p className="feedback-error" role="alert">{message}</p>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
