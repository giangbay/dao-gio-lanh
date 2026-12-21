import { useState } from 'react';
import { CAFE, PHONE, PHONE_TEL } from '../data.js';

// Trang góp ý (/gop-y): tên, số điện thoại, nội dung, tối đa 2 ảnh. Gửi về máy chủ (feedback.js), máy chủ lưu và gửi mail cho quán.
// Ảnh được thu nhỏ ngay trên máy khách (cạnh dài 1600px, JPEG) để gửi nhanh và nhẹ.
const MAX_IMAGES = 2;

function shrink(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\//.test(file.type)) return reject(new Error('type'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('read')); };
    img.src = url;
  });
}

const CameraIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /><path d="M19 4v4M17 6h4" />
  </svg>
);

export default function Feedback() {
  const [f, setF] = useState({ name: '', phone: '', message: '', website: '' });
  const [images, setImages] = useState([]);
  const [errors, setErrors] = useState({});
  const [state, setState] = useState('idle'); // idle | sending | done | error
  const [note, setNote] = useState('');

  const set = k => e => { setF({ ...f, [k]: e.target.value }); if (errors[k]) setErrors({ ...errors, [k]: '' }); if (note && state !== 'error') setNote(''); };

  async function addImages(e) {
    const files = [...e.target.files].slice(0, MAX_IMAGES - images.length);
    e.target.value = '';
    try {
      const out = [];
      for (const file of files) out.push(await shrink(file));
      setImages([...images, ...out].slice(0, MAX_IMAGES));
      setErrors({ ...errors, images: '' });
    } catch { setErrors({ ...errors, images: 'Không đọc được ảnh này. Hãy chọn ảnh JPG hoặc PNG.' }); }
  }

  function check() {
    const e = {};
    if (!f.name.trim()) e.name = 'Hãy cho quán biết tên của bạn.';
    if (!/^(?:\+?84|0)\d{9}$/.test(f.phone.replace(/[\s.\-()]/g, ''))) e.phone = 'Số điện thoại chưa đúng (10 số, ví dụ 0912 345 678).';
    if (f.message.trim().length < 5) e.message = 'Hãy viết góp ý của bạn (ít nhất vài chữ).';
    return e;
  }

  async function submit(ev) {
    ev.preventDefault();
    const e = check();
    setErrors(e);
    if (Object.keys(e).length) { setNote('Bạn kiểm tra lại các ô được đánh dấu nhé.'); return; }
    setState('sending'); setNote('');
    try {
      const r = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Feedback': '1' }, body: JSON.stringify({ ...f, images }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErrors(j.errors || {}); setState('error'); setNote(j.error || 'Chưa gửi được, bạn thử lại sau ít phút nhé.'); return; }
      setState('done');
    } catch { setState('error'); setNote('Mạng đang chập chờn, bạn thử gửi lại nhé.'); }
  }

  if (state === 'done') {
    return (
      <section className="page-head fb-wrap">
        <div className="wrap fb-done" role="status">
          <div className="fb-tick" aria-hidden="true">✓</div>
          <h1>Cảm ơn bạn đã góp ý!</h1>
          <p>{`${CAFE.name} đã nhận được. Nếu cần, quán sẽ gọi lại cho bạn qua số điện thoại bạn để lại.`}</p>
          <div className="hero-actions"><a className="btn btn-main" href="/">Về trang chủ</a><a className="btn btn-ghost" href="/#menu">Xem menu</a></div>
        </div>
      </section>
    );
  }

  const err = k => (errors[k] ? <span className="fb-err" id={`e-${k}`}>{errors[k]}</span> : null);
  return (
    <section className="page-head fb-wrap">
      <div className="wrap">
        <h1>{`Góp ý cho ${CAFE.name}`}</h1>
        <p className="fb-lead">Quán đọc từng góp ý. Để lại số điện thoại nếu bạn muốn quán gọi lại.</p>
        <form className="fb" onSubmit={submit} noValidate>
          <div className="fb-row">
            <label>Tên của bạn *
              <input value={f.name} onChange={set('name')} maxLength={80} autoComplete="name" placeholder="Ví dụ: Lan" aria-invalid={!!errors.name} aria-describedby={errors.name ? 'e-name' : undefined} />
              {err('name')}
            </label>
            <label>Số điện thoại *
              <input value={f.phone} onChange={set('phone')} type="tel" inputMode="tel" maxLength={16} autoComplete="tel" placeholder="09xx xxx xxx" aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'e-phone' : undefined} />
              {err('phone')}
            </label>
          </div>
          <label>Góp ý của bạn *
            <textarea value={f.message} onChange={set('message')} rows={5} maxLength={3000} placeholder="Đồ uống, phục vụ, không gian... bạn muốn quán thay đổi điều gì?" aria-invalid={!!errors.message} aria-describedby={errors.message ? 'e-message' : undefined} />
            {err('message')}
          </label>
          <label className="fb-trap" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label>
          <div className="fb-label">Ảnh kèm theo <span>(tối đa 2 ảnh, không bắt buộc)</span></div>
          <div className="fb-imgs">
            {images.map((src, i) => (
              <div key={i} className="fb-img">
                <img src={src} alt={`Ảnh ${i + 1} bạn chọn`} />
                <button type="button" aria-label={`Bỏ ảnh ${i + 1}`} onClick={() => setImages(images.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
            {images.length < MAX_IMAGES ? (
              <label className="fb-add"><CameraIcon /><span>Thêm ảnh</span>
                <input type="file" accept="image/*" multiple={images.length === 0} onChange={addImages} />
              </label>
            ) : null}
          </div>
          {err('images')}
          <div className="fb-send">
            <button className="btn btn-main" type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Đang gửi…' : 'Gửi góp ý'}</button>
            <span className="fb-small">Chỉ quán đọc góp ý này, không đăng công khai.</span>
          </div>
          <p className="fb-note" aria-live="polite">{note}</p>
          <p className="fb-small">Cần gặp quán ngay? Gọi <a href={`tel:${PHONE_TEL}`}>{PHONE}</a>.</p>
        </form>
      </div>
    </section>
  );
}
