// Bài được ưa chuộng: bài nào ngoài thị trường và ở quán được thích, từ đó định dạng bài cho đội làm mỗi tuần.
import { useEffect, useRef, useState } from "react";
import { fetchApi } from "../../../api.js";
import Icon from "../../../components/common/Icon.jsx";
import FormSticker from "./FormSticker.jsx";
import { Empty, Field, Heading } from "./parts.jsx";
import { dayName, shortDay } from "./planDays.js";
import "./trends.css";

const PARTS = [["sang", "Sáng"], ["trua", "Trưa"], ["chieu", "Chiều"]];
const CHOICES = [["nhieu", "Nhiều hơn"], ["vua", "Vừa"], ["it", "Ít"], ["nghi", "Nghỉ"]];
const times = (value) => `${value.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} lần`;
const number = (value) => value.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
const send = (path, method, body) => fetchApi(`/admin/cms/trends${path}`, { method, body: JSON.stringify(body ?? {}) });

/** Bảng tuần: ba buổi, bảy ngày. Bài đã đăng thì hiện số người thấy. */
function Week({ board }) {
  const names = Object.fromEntries(board.dang.map(({ ma, ten }) => [ma, ten]));
  const frame = useRef(null);
  // Màn hình hẹp không đủ bảy cột: mở sẵn ở cột hôm nay.
  useEffect(() => {
    const today = frame.current?.querySelector("thead .is-today");
    if (today) frame.current.scrollLeft = today.offsetLeft - 76;
  }, []);
  const sent = (day, part) => board.baiCuaQuan.find((post) => post.kenh === "facebook" && post.ngay === day && post.buoi === part);
  return (
    <section className="content-group" aria-labelledby="tuan-nay">
      <h3 id="tuan-nay">Tuần này đội làm gì</h3>
      <div className="trend-week-scroll" ref={frame} tabIndex={0} role="region" aria-label="Lịch dạng bài trong tuần">
        <table className="trend-week">
          <thead><tr><td />{board.tuan.map(({ ngay }) => <th scope="col" className={ngay === board.today ? "is-today" : ""} key={ngay}>{dayName(ngay)}<small>{shortDay(ngay)}</small></th>)}</tr></thead>
          <tbody>
            {PARTS.map(([part, label], row) => (
              <tr key={part}>
                <th scope="row">{label}</th>
                {board.tuan.map(({ ngay, dang }) => {
                  const post = sent(ngay, part);
                  const form = post?.dang || dang[row];
                  return (
                    <td className={`${ngay === board.today ? "is-today" : ""} ${ngay < board.today ? "is-past" : ""}`} key={ngay}>
                      <FormSticker form={form} />
                      <b>{names[form]}</b>
                      {post && <small>{post.thay} người thấy</small>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="trend-note">Đội đọc bảng này mỗi sáng 7:37. Bạn đổi lựa chọn bên dưới thì bảng xếp lại ngay.</p>
    </section>
  );
}

/** Từng dạng bài: nên làm thế nào, thị trường nói gì, quán đang ra sao, và chủ quán muốn nhiều hay ít. */
function Forms({ board, busy, onChoose }) {
  return (
    <section className="content-group" aria-labelledby="dang-bai">
      <h3 id="dang-bai">Dạng bài nào đáng làm</h3>
      <ul className="trend-forms">
        {board.dang.map((form) => (
          <li className={form.chon === "nghi" ? "is-off" : ""} key={form.ma}>
            <FormSticker form={form.ma} />
            <div className="trend-form-copy">
              <h4>{form.ten} <small>{form.bai} bài mỗi tuần</small></h4>
              <p>{form.cach}</p>
              <p className="trend-why">{form.ghi} <a href={board.nguon[form.nguon].link} target="_blank" rel="noopener noreferrer">Nguồn</a></p>
              <p className="trend-own">
                {form.quan ? <>Ở quán: {form.quan.bai} bài, thường {number(form.quan.thay)} người thấy{form.quan.lan !== null ? `, bằng ${times(form.quan.lan)} mức thường` : ". Cần đủ 3 bài mới so được"}.</> : "Ở quán: chưa đăng bài nào dạng này."}
              </p>
            </div>
            <div className="segmented" role="group" aria-label={`Đội làm ${form.ten} nhiều hay ít`}>
              {CHOICES.map(([value, label]) => <button type="button" aria-pressed={form.chon === value} disabled={busy} onClick={() => onChoose(form.ma, value)} key={value}>{label}</button>)}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Mốc 1 là mức thường của chính fanpage đó. Thanh sang phải là được chú ý hơn, sang trái là kém hơn. */
function Evidence({ board }) {
  const reach = 0.75;
  return (
    <section className="content-group" aria-labelledby="so-lieu">
      <h3 id="so-lieu">Điều gì làm bài được chú ý hơn</h3>
      <div className="content-panel">
        <p className="trend-lead">So với bài ảnh đơn hoặc mức thường của cùng một fanpage. Vạch giữa là bằng nhau.</p>
        <ul className="trend-bars">
          {board.bangChung.map(({ ten, lan, nguon }) => {
            const gap = Math.min(1, Math.abs(lan - 1) / reach);
            return (
              <li key={ten}>
                <a href={board.nguon[nguon].link} target="_blank" rel="noopener noreferrer" title={board.nguon[nguon].ten}>{ten}</a>
                <span className="trend-bar" aria-hidden="true"><i className={lan < 1 ? "is-less" : ""} style={{ width: `${gap * 50}%` }} /></span>
                <b>{lan === 1 ? "như nhau" : times(lan)}</b>
              </li>
            );
          })}
        </ul>
        <p className="trend-note">Trang cà phê và trà trên thế giới chỉ được khoảng 8 tương tác mỗi bài Facebook (<a href={board.nguon.emplifi.link} target="_blank" rel="noopener noreferrer">Emplifi, tháng 9/2026</a>). Quán mới có trang thì vài lượt thích là bình thường.</p>
      </div>
    </section>
  );
}

function SampleForm({ board, busy, onSave, onClose }) {
  const [values, setValues] = useState({ link: "", trang: "", dang: "meme", chu: "", so: "", viSao: "" });
  const bind = (name) => ({ value: values[name], onChange: (event) => setValues({ ...values, [name]: event.target.value }) });
  return (
    <form className="content-panel trend-add" onSubmit={async (event) => { event.preventDefault(); if (await onSave(values)) onClose(); }}>
      <Field label="Đường dẫn bài đăng"><input type="url" required placeholder="https://www.facebook.com/…" {...bind("link")} /></Field>
      <Field label="Trang nào đăng"><input placeholder="Ví dụ: Phê La" {...bind("trang")} /></Field>
      <Field label="Dạng bài"><select {...bind("dang")}>{board.dang.map(({ ma, ten }) => <option value={ma} key={ma}>{ten}</option>)}</select></Field>
      <Field label="Số thích, bình luận, chia sẻ"><input placeholder="Ví dụ: 2 nghìn thích, 300 bình luận" {...bind("so")} /></Field>
      <Field label="Bài nói gì"><textarea rows="3" required maxLength={1000} {...bind("chu")} /></Field>
      <Field label="Bạn thích ở điểm nào"><textarea rows="3" maxLength={500} {...bind("viSao")} /></Field>
      <div className="plan-save">
        <button className="button" disabled={busy}>Gửi cho đội học</button>
        <button className="button button-outline" type="button" onClick={onClose}>Bỏ</button>
      </div>
    </form>
  );
}

function Samples({ board, busy, onAdd, onRemove }) {
  const [form, setForm] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const shown = board.mau.filter(({ dang }) => !form || dang === form);
  const used = board.dang.filter(({ ma }) => board.mau.some(({ dang }) => dang === ma));
  return (
    <section className="content-group" aria-labelledby="bai-mau">
      <header className="trend-head">
        <h3 id="bai-mau">Bài mẫu để học</h3>
        {!isAdding && <button className="button button-small" type="button" onClick={() => setIsAdding(true)}><Icon name="plus" />Thêm bài tôi thích</button>}
      </header>
      {isAdding && <SampleForm board={board} busy={busy} onSave={onAdd} onClose={() => setIsAdding(false)} />}
      <div className="trend-filter" role="group" aria-label="Lọc theo dạng bài">
        <button type="button" aria-pressed={!form} onClick={() => setForm("")}>Tất cả</button>
        {used.map(({ ma, ten }) => <button type="button" aria-pressed={form === ma} onClick={() => setForm(ma)} key={ma}>{ten}</button>)}
      </div>
      <ul className="trend-samples">
        {shown.map((sample) => (
          <li className={sample.nenTranh ? "is-warning" : ""} key={sample.id}>
            <header><b>{sample.trang}</b><small>{sample.nenTranh ? "Nên tránh" : board.dang.find(({ ma }) => ma === sample.dang)?.ten}</small></header>
            <blockquote>{sample.chu}</blockquote>
            {sample.so && <p className="trend-count">{sample.so}</p>}
            {sample.viSao && <p><strong>{sample.cuaQuan ? "Bạn thích vì" : sample.nenTranh ? "Vì sao chìm" : "Vì sao được thích"}</strong> {sample.viSao}</p>}
            {sample.apDung && <p><strong>Quán mình làm</strong> {sample.apDung}</p>}
            <footer>
              <a href={sample.link} target="_blank" rel="noopener noreferrer">{sample.cuaQuan ? "Mở bài" : "Xem nguồn"}</a>
              {sample.cuaQuan && <button type="button" className="text-link" disabled={busy} onClick={() => onRemove(sample)}>Bỏ bài này</button>}
            </footer>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OwnPosts({ board }) {
  const names = Object.fromEntries(board.dang.map(({ ma, ten }) => [ma, ten]));
  const posts = board.baiCuaQuan.filter(({ kenh }) => kenh === "facebook").sort((a, b) => b.thay - a.thay).slice(0, 12);
  const most = Math.max(1, ...posts.map(({ thay }) => thay));
  return (
    <section className="content-group" aria-labelledby="bai-quan">
      <h3 id="bai-quan">Bài của quán, nhiều người thấy nhất trước</h3>
      {posts.length === 0 ? <Empty>Chưa có số liệu. Đội gửi số vào đây mỗi sáng, sau lượt đăng bài.</Empty> : (
        <div className="content-panel">
          <p className="trend-lead">
            {PARTS.map(([part, label]) => board.buoi[part] && <span key={part}>{label}: thường <b>{number(board.buoi[part].thay)}</b> người thấy</span>)}
          </p>
          <ol className="trend-own-posts">
            {posts.map((post) => (
              <li key={post.id}>
                <span className="trend-when">{shortDay(post.ngay)}{post.gio && `, ${post.gio}`}</span>
                <p>{post.chu}</p>
                <small>{names[post.dang] ?? "Chưa xếp dạng"}</small>
                <span className="trend-seen"><i style={{ width: `${(post.thay / most) * 100}%` }} aria-hidden="true" /><b>{post.thay}</b> người thấy</span>
                <small>{post.camXuc} thích, {post.binhLuan} bình luận, {post.bam} bấm</small>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

export default function AdminTrendsPage() {
  const [board, setBoard] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { fetchApi("/admin/cms/trends").then(setBoard).catch((problem) => setError(problem.message)); }, []);

  async function write(action) {
    setBusy(true);
    setError("");
    try {
      setBoard(await action());
      return true;
    } catch (problem) {
      setError(problem.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="content-page trend-page">
      <Heading eyebrow="Nội dung" title="Bài được ưa chuộng">Bài nào ngoài kia và ở quán được nhiều người thích, và tuần này đội nên làm dạng nào.</Heading>
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      {!board ? !error && <Empty>Đang tải…</Empty> : (
        <>
          <Week board={board} />
          <Forms board={board} busy={busy} onChoose={(dang, chon) => write(() => send("/form", "PUT", { dang, chon }))} />
          <Samples board={board} busy={busy} onAdd={(values) => write(() => send("/samples", "POST", values))} onRemove={({ id }) => write(() => send(`/samples/${id}`, "DELETE"))} />
          <Evidence board={board} />
          <OwnPosts board={board} />
        </>
      )}
    </div>
  );
}
