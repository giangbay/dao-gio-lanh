import { useState } from "react";
import { fetchApi, useApiResource } from "../../../api.js";
import ResourceStatus from "../../../components/common/ResourceStatus.jsx";
import { formatDateTime } from "../../../utils/format.js";
import { Empty, Heading, Pill } from "./parts.jsx";

const spacedPhone = (phone) => phone.replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3");

export default function AdminFeedbackPage() {
  const { data, loading, error, setData } = useApiResource("/admin/cms/feedback");
  const [problem, setProblem] = useState("");
  const items = data.items ?? [];

  async function markRead(id) {
    setProblem("");
    try {
      await fetchApi(`/admin/cms/feedback/${id}/read`, { method: "POST" });
      setData((current) => ({ ...current, items: current.items.map((item) => (item.id === id ? { ...item, read: true } : item)) }));
    } catch (requestError) {
      setProblem(requestError.message);
    }
  }

  return (
    <section className="admin-insight-page" id="gop-y-cua-khach" data-section-label="Góp ý của khách">
      <Heading eyebrow="Nội dung" title="Góp ý của khách">
        {loading ? "Khách gửi từ trang Góp ý trên website."
          : data.mailReady ? `Mỗi góp ý mới cũng được gửi tới ${data.to}.`
          : "Máy chủ chưa gửi được mail. Góp ý vẫn được lưu đầy đủ ở đây."}
      </Heading>
      <ResourceStatus loading={loading} error={error || problem} />
      {!loading && !error && items.length === 0 && <Empty>Chưa có góp ý nào.</Empty>}
      <ul className="feedback-list">
        {items.map((item) => (
          <li className={`content-panel${item.read ? "" : " is-unread"}`} key={item.id}>
            <header>
              <strong>{item.name}</strong>
              <a href={`tel:${item.phone}`}>{spacedPhone(item.phone)}</a>
              <time dateTime={new Date(item.at).toISOString()}>{formatDateTime(item.at)}</time>
              {!item.read && <Pill tone="is-warning">Chưa đọc</Pill>}
            </header>
            <p>{item.message}</p>
            {item.images?.length > 0 && (
              <div className="feedback-images">
                {item.images.map((name) => (
                  <a key={name} href={`/api/admin/cms/feedback/${item.id}/${name}`} target="_blank" rel="noopener">
                    <img src={`/api/admin/cms/feedback/${item.id}/${name}`} alt={`Ảnh ${item.name} gửi kèm`} loading="lazy" />
                  </a>
                ))}
              </div>
            )}
            {!item.mailed && item.mailError && <p className="content-hint">Chưa gửi được mail: {item.mailError}</p>}
            {!item.read && (
              <button className="button button-outline button-small" type="button" onClick={() => markRead(item.id)}>Đánh dấu đã đọc</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
