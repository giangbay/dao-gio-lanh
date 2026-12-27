// Ô nối file Google Sheets "Số quán": web ghi số tổng mỗi ngày vào đó để app Văn phòng 448 đọc lại.
import { useCallback, useEffect, useState } from "react";
import { fetchApi } from "../../../api.js";
import { formatPrice } from "../../../utils/format.js";
import { ago, Copy } from "./PlanConnection.jsx";
import { Field } from "./parts.jsx";
import { dayLabel } from "./planDays.js";

const REFRESH_MS = 30_000;

/** Những con số web đang ghi, để nhìn là đối chiếu được với file. */
function Numbers({ days, top }) {
  return (
    <div className="shop-sheet-numbers">
      <div className="content-table">
        <table>
          <caption>Tab Số ngày, 7 ngày gần nhất</caption>
          <thead><tr><th scope="col">Ngày</th><th scope="col">Đơn</th><th scope="col">Doanh thu</th><th scope="col">Trung bình</th><th scope="col">Huỷ</th><th scope="col">Khách vào web</th></tr></thead>
          <tbody>
            {[...days].reverse().map((day) => (
              <tr key={day.date}>
                <th scope="row">{dayLabel(day.date)}</th>
                <td>{day.orders}</td><td>{formatPrice(day.revenue)}</td><td>{formatPrice(day.average)}</td><td>{day.cancelled}</td><td>{day.visitors}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h4>Tab Món bán chạy, 30 ngày</h4>
        {top.length === 0 ? <p>Chưa có món nào được giao trong 30 ngày.</p> : (
          <ol>{top.map(({ name, quantity }) => <li key={name}><span>{name}</span> <b>{quantity} phần</b></li>)}</ol>
        )}
      </div>
    </div>
  );
}

export default function ShopSheet() {
  const [sheet, setSheet] = useState(null);
  const [url, setUrl] = useState("");
  const [isChanging, setIsChanging] = useState(false);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const show = useCallback((next) => setSheet({ ...next, receivedAt: Date.now() }), []);

  useEffect(() => {
    const load = () => document.visibilityState === "visible" && fetchApi("/admin/shop-sheet").then(show).catch((error) => setProblem(error.message));
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [show]);

  async function run(name, path, options) {
    setBusy(name);
    setProblem("");
    try {
      show(await fetchApi(`/admin/shop-sheet${path}`, options));
      return true;
    } catch (error) {
      setProblem(error.message);
      return false;
    } finally {
      setBusy("");
    }
  }
  async function connect(next) {
    if (await run("noi", "", { method: "PUT", body: JSON.stringify({ url: next }) })) {
      setUrl("");
      setIsChanging(false);
    }
  }

  if (!sheet) return problem ? <p className="form-message form-message-error" role="alert">{problem}</p> : null;
  const { connected, email, error, syncedAt, days, top } = sheet;
  const isLinked = Boolean(sheet.url);
  const written = syncedAt > 0 && ago((sheet.now - syncedAt + (Date.now() - sheet.receivedAt)) / 1000).replace("cập nhật", "ghi");

  return (
    <section className="content-group shop-sheet" id="so-quan" aria-labelledby="so-quan-ten">
      <h3 id="so-quan-ten">Số quán trong Google Sheets</h3>
      <div className="content-panel">
        <p className="shop-sheet-state" role="status">
          <b className={connected ? "is-on" : error ? "is-off" : ""}>
            {connected ? "Đang ghi số vào file" : isLinked ? error || "Đang chờ lượt ghi đầu tiên" : "Chưa nối file"}
          </b>
          {written && <span>{connected ? written : `lần gần nhất ${written}`}</span>}
        </p>
        <p>Cứ 5 phút, web ghi số tổng của 7 ngày gần nhất và 5 món bán chạy vào file. Không ghi tên, số điện thoại hay mã đơn của khách.</p>
        {problem && <p className="form-message form-message-error" role="alert">{problem}</p>}

        {isLinked && !isChanging && (
          <div className="shop-sheet-actions">
            <a className="button button-outline" href={sheet.url} target="_blank" rel="noopener">Mở file</a>
            <button className="button button-outline" type="button" disabled={Boolean(busy)} onClick={() => run("ghi", "/sync", { method: "POST", body: "{}" })}>{busy === "ghi" ? "Đang ghi…" : "Ghi ngay"}</button>
            <button className="text-link" type="button" onClick={() => setIsChanging(true)}>Đổi file hoặc ngắt</button>
          </div>
        )}

        {(!isLinked || isChanging) && (email ? (
          <form className="shop-sheet-form" onSubmit={(event) => { event.preventDefault(); connect(url); }}>
            <Field label="Đường dẫn file Google Sheets “Số quán Cafe 448”">
              <input type="url" required value={url} placeholder="https://docs.google.com/spreadsheets/d/…" autoFocus={isChanging} onChange={(event) => setUrl(event.target.value)} />
            </Field>
            <div className="shop-sheet-actions">
              <button className="button" disabled={Boolean(busy)}>{busy === "noi" ? "Đang nối…" : "Nối file"}</button>
              {isChanging && <button className="button button-outline" type="button" onClick={() => setIsChanging(false)}>Bỏ</button>}
              {isChanging && <button className="text-link" type="button" disabled={Boolean(busy)} onClick={() => connect("")}>Ngắt, không ghi nữa</button>}
            </div>
            <details>
              <summary>File phải chia sẻ cho ai?</summary>
              <p>Mở file, bấm Chia sẻ, thêm địa chỉ này với quyền Người chỉnh sửa. Đừng mở file cho “bất kỳ ai có đường dẫn” vì trong đó có doanh thu.</p>
              <code>{email}</code>
              <Copy text={email} label="Chép địa chỉ" />
            </details>
          </form>
        ) : <p>Máy chủ chưa có địa chỉ robot để mở Google Sheets. Bạn nối Google ở trang Bài viết trước.</p>)}

        <details className="shop-sheet-preview" open={!isLinked}>
          <summary>{isLinked ? "Xem số đang ghi" : "Số web sẽ ghi"}</summary>
          <Numbers days={days} top={top} />
        </details>
      </div>
    </section>
  );
}
