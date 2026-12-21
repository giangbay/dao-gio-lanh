import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchApi, useApiResource } from "../../api.js";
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
          <img src={getCategoryIllustration(product.category)} alt="Hình minh hoạ khi chưa có ảnh thật" />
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

  function startEditing(item) {
    setSearchParams({ edit: String(item.id) }, { replace: true });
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
    setSearchParams({}, { replace: true });
    setEditingProductId(null);
    setIsFormOpen(false);
    setProduct(EMPTY_PRODUCT);
    setFormError("");
    setSuccess("");
  }

  // Báo hết hoặc bán lại ngay trong danh sách, không cần mở biểu mẫu.
  async function changeStatus(item, status) {
    setUpdatingId(item.id);
    setFormError("");
    setSuccess("");
    try {
      const saved = await fetchApi(`/admin/menu/${item.id}`, {
        method: "PUT",
        body: JSON.stringify(toPayload({ ...item, status })),
      });
      setProducts((current) =>
        current.map((entry) => (entry.id === saved.id ? saved : entry)),
      );
      setSuccess(
        status === "soldout"
          ? `Đã báo hết "${saved.name}". Khách không đặt được món này nữa.`
          : `"${saved.name}" đang bán trở lại.`,
      );
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleImageUpload(index, file) {
    if (!file) return;
    setUploadingImageIndex(index);
    setFormError("");
    try {
      const formData = new FormData();
      formData.append("image", file);
      const uploaded = await fetchApi("/admin/menu/upload-image", {
        method: "POST",
        body: formData,
      });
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
    const requestedId = searchParams.get("edit");
    if (loading || error || !requestedId || editingProductId !== null) return;

    const requestedProduct = products.find(
      (item) => String(item.id) === requestedId,
    );
    if (requestedProduct) {
      startEditing(requestedProduct);
    } else {
      setSearchParams({}, { replace: true });
    }
  }, [editingProductId, error, loading, products, searchParams, setSearchParams]);

  useEffect(() => {
    if (isFormOpen && editingProductId !== null) {
      document.getElementById("admin-product-form")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [editingProductId, isFormOpen]);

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
      setSearchParams({}, { replace: true });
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
    <section className="admin-menu-section" id="admin-menu">
      <div className="admin-menu-heading">
        <div>
          <span className="eyebrow">Menu Cafe 448</span>
          <h2>Quản lý sản phẩm</h2>
          <p>
            Sửa giá, báo hết món, thêm ảnh thật. Thay đổi hiện ngay trên web.
          </p>
        </div>
        <div className="admin-menu-heading-actions">
          <span className="admin-menu-total">
            <strong>{products.length}</strong> sản phẩm
          </span>
          {!isFormOpen && (
            <button
              className="button"
              type="button"
              onClick={() => {
                setProduct(EMPTY_PRODUCT);
                setEditingProductId(null);
                setFormError("");
                setSuccess("");
                setIsFormOpen(true);
              }}
            >
              + Thêm sản phẩm
            </button>
          )}
        </div>
      </div>
      {success && (
        <p className="form-message form-message-success" role="status">
          {success}
        </p>
      )}

      {formError && !isFormOpen && (
        <p className="form-message form-message-error" role="alert">
          {formError}
        </p>
      )}
      <div className="admin-menu-layout">
        {isFormOpen && <form
          className="admin-product-form"
          id="admin-product-form"
          onSubmit={handleSubmit}
        >
          <div className="admin-product-form-heading">
            <span className="admin-form-step">01</span>
            <div>
              <h3>{editingProductId ? "Chỉnh sửa sản phẩm" : "Thông tin sản phẩm"}</h3>
              <p>
                {editingProductId
                  ? "Cập nhật thông tin sẽ hiển thị ở danh mục tương ứng trên website."
                  : "Điền nội dung sẽ hiển thị ở danh mục tương ứng trên website."}
              </p>
            </div>
          </div>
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
            <legend>Ảnh thật · tối đa 3 ảnh, chưa có thì web dùng hình vẽ</legend>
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
            {editingProductId && (
              <button
                className="admin-product-cancel"
                type="button"
                onClick={cancelEditing}
                disabled={isSubmitting}
              >
                Hủy chỉnh sửa
              </button>
            )}
            {!editingProductId && (
              <button
                className="admin-product-cancel"
                type="button"
                onClick={cancelEditing}
                disabled={isSubmitting}
              >
                Đóng
              </button>
            )}
          </div>
        </form>}

        <div className="admin-product-list">
          <div className="admin-product-list-heading">
            <div>
              <span className="admin-form-step">02</span>
              <h3>Menu hiện tại</h3>
            </div>
            <span>{products.length} sản phẩm</span>
          </div>
          {loading && <p className="resource-message">Đang tải sản phẩm…</p>}
          {error && (
            <p className="form-message form-message-error" role="alert">
              {error}
            </p>
          )}
          {!loading && !error && products.length === 0 && (
            <p className="resource-message">Chưa có sản phẩm nào.</p>
          )}
          {!loading &&
            !error &&
            <div className="admin-product-category-groups">
              {MENU_CATEGORIES.map((category) => {
                const categoryProducts = products.filter(
                  (item) => item.category === category.value,
                );
                return (
                  <section
                    className="admin-product-category-group"
                    key={category.value}
                    aria-label={`Danh mục ${category.label}`}
                  >
                    <div className="admin-product-category-heading">
                      <h4>{category.label}</h4>
                      <span>{categoryProducts.length} sản phẩm</span>
                    </div>
                    {categoryProducts.length === 0 ? (
                      <p className="admin-product-category-empty">
                        Chưa có sản phẩm trong danh mục này.
                      </p>
                    ) : (
                      categoryProducts.map((item) => (
                        <article className="admin-product-row" key={item.id}>
                          <img src={item.image} alt={item.imageAlt} loading="lazy" />
                          <div>
                            <div className="admin-product-row-title">
                              <strong>{item.name}</strong>
                              {Boolean(item.bestSeller) && (
                                <span className="best-seller-badge">
                                  {isShopCategory(item.category) ? "Nổi bật" : "Bán chạy"}
                                </span>
                              )}
                            </div>
                            <span className="price">
                              {item.price.toLocaleString("vi-VN")}đ
                            </span>
                            {item.status !== "active" && (
                              <span className={`admin-product-status is-${item.status}`}>
                                {item.status === "soldout" ? "Tạm hết" : "Đang ẩn"}
                              </span>
                            )}
                          </div>
                          <div className="admin-product-row-actions">
                            <button
                              className="admin-product-edit"
                              type="button"
                              disabled={updatingId === item.id}
                              onClick={() =>
                                changeStatus(item, item.status === "active" ? "soldout" : "active")
                              }
                              aria-label={`${item.status === "active" ? "Báo hết" : "Bán lại"} ${item.name}`}
                            >
                              {item.status === "active" ? "Báo hết" : "Bán lại"}
                            </button>
                            <button
                              className="admin-product-edit"
                              type="button"
                              onClick={() => startEditing(item)}
                              aria-label={`Chỉnh sửa ${item.name}`}
                            >
                              Sửa
                            </button>
                            <Link
                              className="admin-product-view"
                              to={getMenuItemPath(item)}
                              aria-label={`Xem trang ${item.name}`}
                            >
                              ↗
                            </Link>
                          </div>
                        </article>
                      ))
                    )}
                  </section>
                );
              })}
            </div>
          }
        </div>
      </div>
    </section>
  );
}
