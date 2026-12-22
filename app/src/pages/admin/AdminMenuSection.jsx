import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchApi, uploadMedia, useApiResource } from "../../api.js";
import Drawer from "../../components/Drawer.jsx";
import Icon from "../../components/Icon.jsx";
import { formatPrice } from "../../format.js";
import { toWebImage } from "../../shrinkImage.js";
import { displayImage } from "../../stockPhotos.js";
import RichTextEditor, {
  RichTextContent,
} from "../../components/RichTextEditor.jsx";
import {
  getCategoryIllustration,
  isShopCategory,
  MENU_CATEGORIES,
} from "../../menuCategories.js";
import { getMenuItemPath } from "../../menuSlug.js";

const EMPTY_PRODUCT = {
  name: "",
  englishName: "",
  category: "coffee",
  description: "",
  introduction: "",
  price: "",
  galleryImages: [
    { url: "", alt: "" },
    { url: "", alt: "" },
    { url: "", alt: "" },
  ],
  bestSeller: false,
  status: "active",
};

const STATUS_OPTIONS = [
  { value: "active", label: "Đang bán" },
  { value: "soldout", label: "Tạm hết, vẫn hiện trên web" },
  { value: "hidden", label: "Ẩn khỏi web" },
];

const FILTERS = [
  { value: "", label: "Mọi trạng thái" },
  { value: "active", label: "Đang bán" },
  { value: "soldout", label: "Báo hết" },
  { value: "hidden", label: "Đang ẩn" },
];
const plain = (value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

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

function toPayload(product) {
  return {
    ...product,
    introduction: product.introduction.trim(),
    price: Number(product.price),
    galleryImages: product.galleryImages.filter((image) => image.url),
  };
}

function ProductPreview({ product }) {
  const firstImage = product.galleryImages[0];
  return (
    <article className="admin-product-preview">
      {firstImage.url ? (
        <img src={firstImage.url} alt={firstImage.alt || "Ảnh xem trước sản phẩm"} />
      ) : (
        <div className="admin-product-placeholder">
          <img src={displayImage(getCategoryIllustration(product.category))} alt="Ảnh minh hoạ khi chưa có ảnh thật" />
        </div>
      )}
      <div className="admin-product-preview-gallery">
        {product.galleryImages.map((image, index) =>
          image.url ? (
            <img key={index} src={image.url} alt={image.alt || `Ảnh sản phẩm ${index + 1}`} />
          ) : (
            <div className="admin-product-preview-gallery-empty" key={index}>
              Ảnh {index + 1}
            </div>
          ),
        )}
      </div>
      <div className="admin-product-preview-copy">
        <div className="admin-product-preview-heading">
          <strong>{product.name || "Tên sản phẩm mới"}</strong>
          {product.bestSeller && (
            <span className="best-seller-badge">
              {isShopCategory(product.category) ? "Nổi bật" : "Bán chạy"}
            </span>
          )}
        </div>
        <p>{product.description || product.englishName}</p>
        {product.introduction && (
          <RichTextContent
            className="admin-product-introduction-preview"
            content={product.introduction}
          />
        )}
        <span className="price">
          {Number(product.price || 0).toLocaleString("vi-VN")}đ
        </span>
      </div>
    </article>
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
  const [product, setProduct] = useState(EMPTY_PRODUCT);
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const [uploadingImageIndex, setUploadingImageIndex] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const openedFor = useRef(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const statusFilter = searchParams.get("loc") ?? "";
  const words = plain(search).split(/\s+/).filter(Boolean);
  const visible = products.filter((item) =>
    (!category || item.category === category) &&
    (!statusFilter || item.status === statusFilter) &&
    words.every((word) => plain(`${item.name} ${item.englishName}`).includes(word)));
  const categories = MENU_CATEGORIES.filter(({ value }) => products.some((item) => item.category === value));
  const productKind = isShopCategory(product.category) ? "vật phẩm" : "món";

  function updateField(event) {
    const { name, value, checked, type } = event.target;
    const galleryMatch = name.match(/^galleryImages\.(\d+)\.(url|alt)$/);
    if (galleryMatch) {
      const [, index, field] = galleryMatch;
      setProduct((current) => ({
        ...current,
        galleryImages: current.galleryImages.map((image, imageIndex) =>
          imageIndex === Number(index) ? { ...image, [field]: value } : image,
        ),
      }));
      return;
    }
    setProduct((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  // Địa chỉ trang ghi món đang sửa để gửi liên kết được; bộ lọc đang chọn giữ nguyên.
  function writeEditParam(id) {
    setSearchParams((current) => {
      current.delete("them");
      if (id) current.set("edit", String(id));
      else current.delete("edit");
      return current;
    }, { replace: true });
  }

  function startEditing(item) {
    openedFor.current = String(item.id);
    writeEditParam(item.id);
    setEditingProductId(item.id);
    setIsFormOpen(true);
    setProduct({
      name: item.name,
      englishName: item.englishName,
      category: item.category,
      description: item.description,
      introduction: item.introduction,
      price: String(item.price),
      galleryImages: EMPTY_PRODUCT.galleryImages.map((empty, index) => ({
        ...empty,
        ...item.galleryImages[index],
      })),
      bestSeller: Boolean(item.bestSeller),
      status: item.status,
    });
    setFormError("");
    setSuccess("");
  }

  function cancelEditing() {
    writeEditParam(null);
    setEditingProductId(null);
    setIsFormOpen(false);
    setProduct(EMPTY_PRODUCT);
    setFormError("");
    setSuccess("");
  }

  // Báo hết, bán lại hoặc sửa giá ngay trong danh sách, không cần mở biểu mẫu.
  async function quickSave(item, change, message) {
    setUpdatingId(item.id);
    setFormError("");
    setSuccess("");
    try {
      const saved = await fetchApi(`/admin/menu/${item.id}`, {
        method: "PUT",
        body: JSON.stringify(toPayload({ ...item, ...change })),
      });
      setProducts((current) => current.map((entry) => (entry.id === saved.id ? saved : entry)));
      setSuccess(message(saved));
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setUpdatingId(null);
    }
  }

  function openNew() {
    setProduct(EMPTY_PRODUCT);
    setEditingProductId(null);
    setFormError("");
    setSuccess("");
    setIsFormOpen(true);
  }

  async function handleImageUpload(index, file) {
    if (!file) return;
    setUploadingImageIndex(index);
    setFormError("");
    try {
      const uploaded = await uploadMedia(await toWebImage(file));
      setProduct((current) => ({
        ...current,
        galleryImages: current.galleryImages.map((image, imageIndex) =>
          imageIndex === index
            ? { ...image, url: uploaded.url, alt: image.alt || current.name || "Ảnh sản phẩm" }
            : image,
        ),
      }));
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setUploadingImageIndex(null);
    }
  }

  useEffect(() => {
    if (searchParams.get("them")) openNew();
  }, [searchParams]);

  // Mỗi địa chỉ ?edit=… chỉ mở biểu mẫu một lần. Địa chỉ đổi chậm hơn trạng thái trang một nhịp,
  // nên nếu chỉ nhìn địa chỉ thì vừa đóng xong biểu mẫu sẽ mở lại.
  useEffect(() => {
    const requestedId = searchParams.get("edit");
    if (!requestedId) {
      openedFor.current = null;
      return;
    }
    if (loading || error || openedFor.current === requestedId) return;
    const requested = products.find((item) => String(item.id) === requestedId);
    if (requested) startEditing(requested);
    else writeEditParam(null);
  }, [error, loading, products, searchParams]);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setSuccess("");
    setIsSubmitting(true);

    try {
      const savedProduct = await fetchApi(
        editingProductId ? `/admin/menu/${editingProductId}` : "/admin/menu",
        {
        method: editingProductId ? "PUT" : "POST",
        body: JSON.stringify(toPayload(product)),
      });
      if (editingProductId) {
        setProducts((current) =>
          current.map((item) =>
            item.id === savedProduct.id ? savedProduct : item,
          ),
        );
      } else {
        setProducts((current) => [...current, savedProduct]);
      }
      setEditingProductId(null);
      setIsFormOpen(false);
      writeEditParam(null);
      setProduct(EMPTY_PRODUCT);
      setSuccess(
        editingProductId
          ? `Đã cập nhật "${savedProduct.name}".`
          : `Đã đăng "${savedProduct.name}" lên ${
              isShopCategory(savedProduct.category) ? "cửa hàng" : "menu"
            }.`,
      );
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="products" id="admin-menu">
      <header className="page-head">
        <div>
          <h1>Sản phẩm</h1>
          <p>{products.length} món. Sửa giá, báo hết hay đổi ảnh, web đổi theo ngay.</p>
        </div>
        <button className="button" type="button" onClick={openNew}><Icon name="plus" /> Thêm món</button>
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
      {(error || (formError && !isFormOpen)) && <p className="form-message form-message-error" role="alert">{error || formError}</p>}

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
                  <button type="button" onClick={() => startEditing(item)}>{item.name}</button>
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
                  <button className="icon-button" type="button" onClick={() => startEditing(item)} aria-label={`Sửa ${item.name}`} title="Sửa"><Icon name="posts" /></button>
                  <Link className="icon-button" to={getMenuItemPath(item)} aria-label={`Xem trang ${item.name}`} title="Xem trên web"><Icon name="external" /></Link>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {isFormOpen && (
        <Drawer wide title={editingProductId ? `Sửa ${product.name || "món"}` : "Thêm món mới"} onClose={cancelEditing}>
          <form className="admin-product-form" id="admin-product-form" onSubmit={handleSubmit}>
          <label htmlFor="product-name">Tên sản phẩm</label>
          <input
            id="product-name"
            name="name"
            value={product.name}
            onChange={updateField}
            minLength={2}
            maxLength={120}
            placeholder="Ví dụ: Cà phê muối"
            required
          />

          <label htmlFor="product-english-name">Tên tiếng Anh (không bắt buộc)</label>
          <input
            id="product-english-name"
            name="englishName"
            value={product.englishName}
            onChange={updateField}
            maxLength={120}
            placeholder="Ví dụ: Salt coffee"
          />

          <label htmlFor="product-status">Trạng thái</label>
          <select
            id="product-status"
            name="status"
            value={product.status}
            onChange={updateField}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>

          <label htmlFor="product-category">Danh mục</label>
          <select
            id="product-category"
            name="category"
            value={product.category}
            onChange={updateField}
            required
          >
            {MENU_CATEGORIES.map((category) => (
              <option key={category.value} value={category.value}>
                {category.label}
              </option>
            ))}
          </select>

          <label htmlFor="product-description">Mô tả ngắn (không bắt buộc)</label>
          <textarea
            id="product-description"
            name="description"
            value={product.description}
            onChange={updateField}
            maxLength={500}
            rows={3}
            placeholder="Một câu về hương vị hoặc nguyên liệu"
          />

          <RichTextEditor
            id="product-introduction"
            label="Giới thiệu chi tiết (không bắt buộc)"
            value={product.introduction}
            onChange={(introduction) =>
              setProduct((current) => ({ ...current, introduction }))
            }
            maxLength={5000}
            rows={9}
            placeholder={`Kể thêm về ${productKind} này. Có phần giới thiệu, trang riêng của ${productKind} mới hiện trên Google.`}
          />

          <label htmlFor="product-price">Giá bán (đ)</label>
          <input
            id="product-price"
            name="price"
            type="number"
            value={product.price}
            onChange={updateField}
            min="0"
            max="100000000"
            step="1000"
            placeholder="45000"
            required
          />

          <fieldset className="admin-gallery-fields">
            <legend>Ảnh thật, tối đa 3 ảnh. Chưa có thì web dùng ảnh minh hoạ</legend>
            {product.galleryImages.map((image, index) => (
              <div className="admin-gallery-image-fields" key={index}>
                <span className="admin-gallery-image-number">
                  Ảnh {index + 1}{index === 0 ? " · ảnh đại diện" : ""}
                </span>
                <input
                  className="admin-gallery-file"
                  id={`product-image-${index}`}
                  name={`galleryImages.${index}.url`}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(event) => handleImageUpload(index, event.target.files?.[0])}
                />
                {uploadingImageIndex === index && (
                  <span className="admin-upload-status">Đang tải ảnh lên…</span>
                )}
                {image.url && (
                  <span className="admin-upload-status">
                    Đã có ảnh{" "}
                    <button
                      type="button"
                      className="text-link"
                      onClick={() =>
                        setProduct((current) => ({
                          ...current,
                          galleryImages: current.galleryImages.map((entry, entryIndex) =>
                            entryIndex === index ? { url: "", alt: "" } : entry,
                          ),
                        }))
                      }
                    >
                      Bỏ ảnh này
                    </button>
                  </span>
                )}
                <label className="visually-hidden" htmlFor={`product-image-alt-${index}`}>
                  Mô tả hình ảnh {index + 1}
                </label>
                <input
                  id={`product-image-alt-${index}`}
                  name={`galleryImages.${index}.alt`}
                  value={image.alt}
                  onChange={updateField}
                  minLength={2}
                  maxLength={250}
                  placeholder="Mô tả ảnh, ví dụ: Ly cà phê muối trên quầy bar"
                  required={Boolean(image.url)}
                />
              </div>
            ))}
          </fieldset>

          <label className="admin-best-seller-option">
            <input
              name="bestSeller"
              type="checkbox"
              checked={product.bestSeller}
              onChange={updateField}
            />
            <span>
              <strong>Đánh dấu sản phẩm nổi bật</strong>
              <small>Món sẽ được gợi ý trên trang chi tiết sản phẩm khác.</small>
            </span>
          </label>

          <ProductPreview product={product} />
          {formError && (
            <p className="form-message form-message-error" role="alert">
              {formError}
            </p>
          )}
          <div className="admin-product-form-actions">
            <button className="button admin-product-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? editingProductId
                  ? "Đang lưu…"
                  : "Đang lưu sản phẩm…"
                : editingProductId
                  ? "Lưu thay đổi"
                  : "Đăng sản phẩm"}
            </button>
            <button className="button button-outline" type="button" onClick={cancelEditing} disabled={isSubmitting}>
              {editingProductId ? "Bỏ thay đổi" : "Đóng"}
            </button>
          </div>
          </form>
        </Drawer>
      )}
    </section>
  );
}
