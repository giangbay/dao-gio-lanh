// Dòng trạng thái nối với Google Sheets, và chỗ nối file khi chưa nối.
import { useEffect, useState } from "react";

const COMMAND = 'cd "$(mktemp -d)" && git clone -q --depth 1 https://github.com/giangbay/dao-gio-lanh.git . && bash deploy/noi-google-sheets.sh';

export function ago(seconds) {
  if (seconds < 60) return `cập nhật ${Math.max(1, Math.round(seconds))} giây trước`;
  const minutes = Math.round(seconds / 60);
  return minutes < 90 ? `cập nhật ${minutes} phút trước` : `cập nhật ${Math.round(minutes / 60)} giờ trước`;
}

export function Copy({ text, label }) {
  const [isDone, setIsDone] = useState(false);
  return (
    <button type="button" className="button button-outline" onClick={() => navigator.clipboard.writeText(text).then(() => setIsDone(true), () => {})}>
      {isDone ? "Đã chép" : label}
    </button>
  );
}

export default function PlanConnection({ connection, board, onWrite, post }) {
  const [, setTick] = useState(0);
  const [url, setUrl] = useState("");
  const [isSetting, setIsSetting] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 5000);
    return () => clearInterval(timer);
  }, []);

  if (connection.connected) {
    const seconds = (board.now - connection.syncedAt + (Date.now() - board.receivedAt)) / 1000;
    return (
      <>
        <p className="plan-link"><b className="is-on">Đang nối với file Google Sheets</b> · {ago(seconds)}</p>
        {connection.problems.length > 0 && (
          <ul className="plan-problems">{connection.problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
        )}
      </>
    );
  }
  return (
    <>
      <p className="plan-link">
        <b>{connection.error || "Chưa nối với file Google Sheets"}</b> · lịch trên web vẫn dùng được{" "}
        <button type="button" aria-expanded={isSetting} onClick={() => setIsSetting(!isSetting)}>{isSetting ? "Ẩn cách nối" : "Cách nối"}</button>
      </p>
      {isSetting && (
        <div className="plan-setup">
          {!connection.email ? (
            <>
              <p><b>Bước 1.</b> Mở <a href="https://shell.cloud.google.com" target="_blank" rel="noopener">Google Cloud Shell</a>, dán lệnh này rồi làm theo lời nhắc. Website tạm nghỉ khoảng 3 phút để khởi động lại.</p>
              <code>{COMMAND}</code>
              <Copy text={COMMAND} label="Chép lệnh" />
            </>
          ) : (
            <>
              <p><b>Bước 2.</b> Mở file Google Sheets, bấm Chia sẻ, thêm địa chỉ này với quyền Người chỉnh sửa.</p>
              <code>{connection.email}</code>
              <Copy text={connection.email} label="Chép địa chỉ" />
              <form onSubmit={(event) => { event.preventDefault(); onWrite(() => post("/sheet", { url }), ({ connection: now }) => now.connected ? "Đã nối với file Google Sheets." : { text: now.error || "Chưa nối được file.", error: true }); }}>
                <label htmlFor="dia-chi-file"><b>Bước 3.</b> Dán đường dẫn của file vào đây.</label>
                <input id="dia-chi-file" type="url" required value={url} placeholder={connection.url || "https://docs.google.com/spreadsheets/d/…"} onChange={(event) => setUrl(event.target.value)} />
                <button className="button">Nối file</button>
              </form>
            </>
          )}
        </div>
      )}
    </>
  );
}
