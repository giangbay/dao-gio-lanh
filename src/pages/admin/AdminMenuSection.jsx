import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchApi, useApiResource } from "../../api.js";
import Icon from "../../components/common/Icon.jsx";
import { formatPrice } from "../../utils/format.js";
import { plain } from "../../utils/plainText.js";
import { isShopCategory, MENU_CATEGORIES } from "../../menuCategories.js";
import { getMenuItemPath } from "../../menuSlug.js";
import ProductEditor from "./ProductEditor.jsx";

const FILTERS = [
  { value: "", label: "Mọi trạng thái" },
  { value: "active", label: "Đang bán" },
  { value: "soldout", label: "Báo hết" },
  { value: "hidden", label: "Đang ẩn" },
];

/** Giá sửa ngay trong danh sách: bấm vào giá, gõ số mới rồi Enter. */
function PriceCell({ item, disabled, onSave }) {
  const [draft, setDraft] = useState(null);
  if (draft === null) {
    return (
      <button className="price-edit" type="button" disabled={disabled} onClick={() => setDraft(String(item.price))} aria-label={`Sửa giá ${item.name}, đang là ${formatPrice(item.price)}`}>
        {formatPrice(item.price)} <Icon name="posts" />
      </button>
    );
  }
  const save = () => {
    const price = Number(draft);
    setDraft(null);
    if (draft.trim() && Number.isInteger(price) && price >= 0 && price !== item.price) onSave(price);
  };
  return (
    <input
      className="price-input"
      type="number"
      min="0"
      step="1000"
      autoFocus
      value={draft}
      aria-label={`Giá mới của ${item.name}`}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") setDraft(null);
      }}
    />
  );
}

export default function AdminMenuSection() {
  const {
    data: products,
    setData: setProducts,
    loading,
    error,
  } = useApiResource("/admin/menu");
  const [updatingId, setUpdatingId] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const statusFilter = searchParams.get("loc") ?? "";
  const words = plain(search).split(/\s+/).filter(Boolean);
  const visible = products.filter((item) =>
    (!category || item.category === category) &&
    (!statusFilter || item.status === statusFilter) &&
    words.every((word) => plain(`${item.name} ${item.englishName}`).includes(word)));
  const categories = MENU_CATEGORIES.filter(({ value }) => products.some((item) => item.category === value));
  // Địa chỉ trang ghi món đang sửa, nên gửi liên kết hay bấm nút lùi đều đúng chỗ; bộ lọc đang chọn giữ nguyên.
  const editing = products.find((item) => String(item.id) === searchParams.get("edit"));
  const isAdding = Boolean(searchParams.get("them"));

  function goTo(name, value) {
    setFormError("");
    setSuccess("");
    setSearchParams((current) => {
      current.delete("edit");
      current.delete("them");
      if (name) current.set(name, String(value));
      return current;
    });
  }

  function handleSaved(saved, isNew) {
    setProducts((current) => (isNew ? [...current, saved] : current.map((item) => (item.id === saved.id ? saved : item))));
    goTo();
    setSuccess(isNew ? `Đã đăng "${saved.name}" lên ${isShopCategory(saved.category) ? "cửa hàng" : "menu"}.` : `Đã cập nhật "${saved.name}".`);
  }

  // Báo hết, bán lại hoặc sửa giá ngay trong danh sách, không cần mở biểu mẫu.
  async function quickSave(item, change, message) {
    setUpdatingId(item.id);
    setFormError("");
    setSuccess("");
    try {
      const saved = await fetchApi(`/admin/menu/${item.id}`, {
        method: "PUT",
        body: JSON.stringify({ ...item, ...change }),
      });
      setProducts((current) => current.map((entry) => (entry.id === saved.id ? saved : entry)));
      setSuccess(message(saved));
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setUpdatingId(null);
    }
  }

  if (editing || isAdding) {
    return <ProductEditor key={editing?.id ?? "moi"} item={editing} onSaved={handleSaved} onClose={() => goTo()} />;
  }

  return (
    <section className="products" id="admin-menu">
      <header className="page-head">
        <div>
          <h1>Sản phẩm</h1>
          <p>{products.length} món. Sửa giá, báo hết hay đổi ảnh, web đổi theo ngay.</p>
        </div>
        <button className="button" type="button" onClick={() => goTo("them", 1)}><Icon name="plus" /> Thêm món</button>
      </header>

      <div className="products-tools">
        <label className="search-box">
          <Icon name="search" />
          <span className="visually-hidden">Tìm món</span>
          <input type="search" placeholder="Tìm món" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <div className="segmented" role="group" aria-label="Nhóm món">
          {[{ value: "", label: "Tất cả" }, ...categories].map((entry) => (
            <button key={entry.value || "tat-ca"} type="button" aria-pressed={category === entry.value} onClick={() => setCategory(entry.value)}>{entry.label}</button>
          ))}
        </div>
        <select aria-label="Trạng thái" value={statusFilter} onChange={(event) => {
          const { value } = event.target;
          setSearchParams((current) => {
            if (value) current.set("loc", value);
            else current.delete("loc");
            return current;
          }, { replace: true });
        }}>
          {FILTERS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {success && <p className="form-message form-message-success" role="status">{success}</p>}
      {(error || formError) && <p className="form-message form-message-error" role="alert">{error || formError}</p>}

      <div className="panel products-list">
        {loading && <div className="skeleton-rows" aria-hidden="true"><i /><i /><i /><i /><i /></div>}
        {!loading && !error && visible.length === 0 && (
          <div className="panel-empty"><Icon name="search" /><p><strong>Không có món nào khớp</strong>Bạn thử bỏ bớt điều kiện lọc.</p></div>
        )}
        <ul>
          {visible.map((item) => {
            const isSelling = item.status === "active";
            return (
              <li key={item.id} className={`is-${item.status}`}>
                <img src={item.image.replace(/-800\.webp$/, "-480.webp")} alt="" loading="lazy" />
                <div className="products-name">
                  <button type="button" onClick={() => goTo("edit", item.id)}>{item.name}</button>
                  <span>
                    {MENU_CATEGORIES.find(({ value }) => value === item.category)?.label}
                    {Boolean(item.bestSeller) && <em>{isShopCategory(item.category) ? "Nổi bật" : "Bán chạy"}</em>}
                  </span>
                </div>
                <PriceCell
                  item={item}
                  disabled={updatingId === item.id}
                  onSave={(price) => quickSave(item, { price }, (saved) => `Giá "${saved.name}" nay là ${formatPrice(saved.price)}.`)}
                />
                <span className="products-switch">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isSelling}
                    aria-label={`${isSelling ? "Báo hết" : "Bán lại"} ${item.name}`}
                    disabled={updatingId === item.id}
                    onClick={() => quickSave(item, { status: isSelling ? "soldout" : "active" }, (saved) =>
                      saved.status === "soldout"
                        ? `Đã báo hết "${saved.name}". Khách không đặt được món này nữa.`
                        : `"${saved.name}" đang bán trở lại.`)}
                  ><span /></button>
                  <small>{{ active: "Đang bán", soldout: "Báo hết", hidden: "Đang ẩn" }[item.status]}</small>
                </span>
                <div className="products-actions">
                  <button className="icon-button" type="button" onClick={() => goTo("edit", item.id)} aria-label={`Sửa ${item.name}`} title="Sửa"><Icon name="posts" /></button>
                  <Link className="icon-button" to={getMenuItemPath(item)} aria-label={`Xem trang ${item.name}`} title="Xem trên web"><Icon name="external" /></Link>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
