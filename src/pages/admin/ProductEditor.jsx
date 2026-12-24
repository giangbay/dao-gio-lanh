import "../../styles/dish.css";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchApi, uploadMedia, useApiResource } from "../../api.js";
import { TOPPING_PRICE } from "../../data/cafe.js";
import Icon from "../../components/common/Icon.jsx";
import RichTextEditor from "../../components/blog/RichTextEditor.jsx";
import { formatPrice } from "../../utils/format.js";
import { getCategoryIllustration, getMenuCategory, isShopCategory, MENU_CATEGORIES } from "../../menuCategories.js";
import { getMenuItemPath } from "../../menuSlug.js";
import { itemIllustration, MAX_PHOTOS, postsAbout, productGuide, productPhotos, productTone, takesTopping } from "../../data/productGuides.js";
import { toWebImage } from "../../utils/shrinkImage.js";
import { displayImage } from "../../data/stockPhotos.js";

const STATUSES = [
  { value: "active", label: "Đang bán" },
  { value: "soldout", label: "Báo hết" },
  { value: "hidden", label: "Ẩn khỏi web" },
];
const STATUS_NOTES = {
  active: "Khách đặt được ngay trên web.",
  soldout: "Món vẫn hiện trên web, ghi “Tạm hết”, khách không đặt được.",
  hidden: "Khách không thấy món này. Đơn cũ không bị ảnh hưởng.",
};
// Gợi ý viết theo từng nhóm, để người sửa biết nên kể gì về đúng loại món đó.
const HINTS = {
  coffee: "Đậm hay dịu, có sữa không, uống nóng hay đá, hợp buổi nào.",
  juice: "Chua hay ngọt, ép từ quả gì, có thêm đường không, hợp lúc nào.",
  smoothie: "Đặc hay loãng, chua hay ngọt, có sữa không, uống có no không.",
  tea: "Trà nền là gì, chua hay béo, uống nóng hay đá, có miếng trái cây không.",
  yogurt: "Ăn kèm gì, chua hay ngọt, một phần cho mấy người.",
};
const SHOP_HINT = "Dùng để làm gì, nặng bao nhiêu, bảo quản thế nào.";
const STEP = 1000;

const blank = { name: "", englishName: "", category: "coffee", description: "", introduction: "", price: "", galleryImages: [], bestSeller: false, status: "active" };
const draftOf = (item) => (item ? { ...Object.fromEntries(Object.keys(blank).map((key) => [key, item[key]])), price: String(item.price), bestSeller: Boolean(item.bestSeller) } : blank);
const guideText = (guide) => guide.about.map(([title, text]) => `## ${title}\n\n${text}`).join("\n\n");

/** Ảnh thật của món. Ô đầu là ảnh chính; chưa có ảnh thật thì cho xem ảnh minh hoạ web đang dùng. */
function Photos({ draft, stock, onChange }) {
  const [uploading, setUploading] = useState(0);
  const [problem, setProblem] = useState("");
  const photos = draft.galleryImages;
  const room = MAX_PHOTOS - photos.length;

  async function upload(files) {
    const chosen = [...files].slice(0, room);
    setProblem(files.length > room ? `Mỗi món có tối đa ${MAX_PHOTOS} ảnh, web chỉ nhận ${room} ảnh đầu.` : "");
    setUploading(chosen.length);
    const added = [];
    for (const file of chosen) {
      try {
        const { url } = await uploadMedia(await toWebImage(file));
        added.push({ url, alt: draft.name || "Ảnh món" });
      } catch (error) {
        setProblem(`${file.name}: ${error.message}`);
      }
      setUploading((left) => left - 1);
    }
    if (added.length) onChange((current) => [...current, ...added]);
  }
  const rename = (index, alt) => onChange((current) => current.map((photo, at) => (at === index ? { ...photo, alt } : photo)));

  return (
    <fieldset className="dish-photos">
      <legend>Ảnh món</legend>
      <p className="dish-hint">
        {photos.length
          ? `Khách xem được ${photos.length} ảnh, theo thứ tự này. Ảnh đầu là ảnh chính trên menu.`
          : `Web đang dùng ${stock.length} ảnh minh hoạ. Bạn tải ảnh thật lên thì web dùng ảnh thật thay cho tất cả.`}
      </p>
      <ul>
        {photos.map((photo, index) => (
          <li key={photo.url}>
            <img src={photo.url} alt="" />
            {index === 0 ? <b>Ảnh chính</b> : <button type="button" className="dish-photo-first" onClick={() => onChange((current) => [current[index], ...current.filter((_, at) => at !== index)])}>Đặt làm ảnh chính</button>}
            <button type="button" className="dish-photo-drop" aria-label={`Bỏ ảnh ${index + 1}`} onClick={() => onChange((current) => current.filter((_, at) => at !== index))}><Icon name="close" /></button>
            <input value={photo.alt} minLength={2} maxLength={250} required aria-label={`Mô tả ảnh ${index + 1}`} placeholder="Mô tả ảnh" onChange={(event) => rename(index, event.target.value)} />
          </li>
        ))}
        {photos.length === 0 && stock.map((photo) => <li key={photo.url} className="is-stock"><img src={photo.url} alt="" /><small>Minh hoạ</small></li>)}
        {room > 0 && (
          <li className="dish-photo-add">
            <label>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple disabled={uploading > 0} onChange={(event) => { upload(event.target.files); event.target.value = ""; }} />
              <Icon name="plus" />
              {uploading > 0 ? `Đang tải ${uploading} ảnh…` : "Tải ảnh thật"}
              <small>còn {room} chỗ</small>
            </label>
          </li>
        )}
      </ul>
      {problem && <p className="form-message form-message-error" role="alert">{problem}</p>}
    </fieldset>
  );
}

/** Món này trông thế nào với khách, đổi theo từng chữ đang gõ. */
function Preview({ draft, photos, lead, posts }) {
  return (
    <aside className="dish-preview" aria-label="Khách thấy thế này">
      <p>Khách thấy thế này</p>
      <div className="dish-phone">
        <div className="dish-phone-photos">
          <img src={photos[0].url} alt="" />
          <span>{photos.slice(1).map((photo) => <img key={photo.url} src={photo.url} alt="" />)}</span>
        </div>
        <div className="dish-phone-name">
          <strong>{draft.name || "Tên món"}</strong>
          <b>{formatPrice(Number(draft.price) || 0)}</b>
        </div>
        {draft.englishName && <small>{draft.englishName}</small>}
        {lead && <p>{lead}</p>}
        {takesTopping(draft) && <i>Thêm topping <b>+{formatPrice(TOPPING_PRICE)}</b></i>}
        <em className={draft.status === "active" ? undefined : "is-off"}>{{ active: "Thêm vào giỏ", soldout: "Tạm hết", hidden: "Đang ẩn khỏi web" }[draft.status]}</em>
        {posts.length > 0 && (
          <ul>
            <li>Đọc về món này</li>
            {posts.map((post) => <li key={post.slug}><img src={post.cover} alt="" loading="lazy" />{post.title}</li>)}
          </ul>
        )}
      </div>
    </aside>
  );
}

/** Trang sửa một món (/admin/menu?edit=21) hoặc thêm món mới. */
export default function ProductEditor({ item, onSaved, onClose }) {
  const [draft, setDraft] = useState(() => draftOf(item));
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const { data: allPosts } = useApiResource("/blog");
  const set = (change) => setDraft((current) => ({ ...current, ...change }));
  const field = (name) => ({ value: draft[name], onChange: (event) => set({ [name]: event.target.value }) });

  const category = getMenuCategory(draft.category);
  const isShopItem = isShopCategory(draft.category);
  const guide = productGuide(draft);
  const stock = useMemo(
    () => productPhotos({ galleryImages: [], image: item && !item.galleryImages.length && item.category === draft.category ? item.image : displayImage(itemIllustration(draft)), imageAlt: "" }),
    [item, draft.name, draft.category],
  );
  const photos = draft.galleryImages.length ? draft.galleryImages : stock;
  const posts = isShopItem ? [] : postsAbout(draft, allPosts);
  const isChanged = JSON.stringify(draft) !== JSON.stringify(draftOf(item));
  const price = Number(draft.price) || 0;

  async function save(event) {
    event.preventDefault();
    setError("");
    setIsSaving(true);
    try {
      const saved = await fetchApi(item ? `/admin/menu/${item.id}` : "/admin/menu", {
        method: item ? "PUT" : "POST",
        body: JSON.stringify({ ...draft, name: draft.name.trim(), introduction: draft.introduction.trim(), price }),
      });
      onSaved(saved, !item);
    } catch (requestError) {
      setError(requestError.message);
      setIsSaving(false);
    }
  }
  function close() {
    if (!isChanged || window.confirm("Bạn có thay đổi chưa lưu. Bỏ các thay đổi này?")) onClose();
  }

  return (
    <form className="dish" onSubmit={save} style={{ "--tone": productTone({ image: photos[0].url }) }}>
      <header className="dish-head">
        <button className="icon-button" type="button" aria-label="Về danh sách sản phẩm" onClick={close}><Icon name="chevron" /></button>
        <img src={photos[0].url} alt="" />
        <div>
          <h1>{draft.name || (isShopItem ? "Sản phẩm mới" : "Món mới")}</h1>
          <p>{category?.label}{item && <>, <Link className="text-link" to={getMenuItemPath(item)}>xem trên web</Link></>}</p>
        </div>
        <div className="dish-actions">
          <button className="button button-outline" type="button" onClick={close} disabled={isSaving}>{isChanged ? "Bỏ thay đổi" : "Đóng"}</button>
          <button className="button" type="submit" disabled={isSaving || (item && !isChanged)}>{isSaving ? "Đang lưu…" : item ? "Lưu thay đổi" : "Đăng món"}</button>
        </div>
      </header>
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}

      <div className="dish-body">
        <div className="dish-form">
          <fieldset className="panel dish-basics">
            <legend>Tên và giá</legend>
            <label>Tên món<input {...field("name")} minLength={2} maxLength={120} required placeholder="Ví dụ: Cà phê muối" /></label>
            <label>Tên tiếng Anh<input {...field("englishName")} maxLength={120} placeholder="Không bắt buộc" /></label>
            <div className="dish-price">
              <label htmlFor="gia-mon">Giá bán</label>
              <span>
                <button type="button" aria-label="Giảm 1.000đ" disabled={price < STEP} onClick={() => set({ price: String(price - STEP) })}><Icon name="minus" /></button>
                <input id="gia-mon" type="number" {...field("price")} min="0" max="100000000" step="1000" required placeholder="35000" />
                <button type="button" aria-label="Tăng 1.000đ" onClick={() => set({ price: String(price + STEP) })}><Icon name="plus" /></button>
              </span>
            </div>
            <div className="dish-groups" role="group" aria-label="Nhóm món">
              {MENU_CATEGORIES.map(({ value, label }) => (
                <button key={value} type="button" aria-pressed={draft.category === value} onClick={() => set({ category: value })}>
                  {isShopCategory(value) ? <Icon name="shop" /> : <img src={displayImage(getCategoryIllustration(value), 480)} alt="" loading="lazy" />}{label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="panel"><Photos draft={draft} stock={stock} onChange={(change) => setDraft((current) => ({ ...current, galleryImages: change(current.galleryImages) }))} /></div>

          <fieldset className="panel dish-words">
            <legend>Chữ trên trang món</legend>
            <p className="dish-hint">Nên kể: {HINTS[draft.category] ?? SHOP_HINT}</p>
            <label htmlFor="mo-ta-mon">Câu giới thiệu ngắn</label>
            <textarea id="mo-ta-mon" {...field("description")} maxLength={500} rows={2} placeholder={guide?.lead ?? "Một, hai câu về hương vị"} />
            {guide && !draft.description && (
              <p className="dish-using">Web đang hiện câu có sẵn này. <button className="text-link" type="button" onClick={() => set({ description: guide.lead })}>Sửa từ câu này</button></p>
            )}
            <RichTextEditor
              id="gioi-thieu-mon"
              label={`Phần “Về ${draft.name ? draft.name.toLowerCase() : "món này"}”`}
              value={draft.introduction}
              onChange={(introduction) => set({ introduction })}
              maxLength={5000}
              rows={draft.introduction ? 10 : 5}
              placeholder={guide ? guide.about.map(([title, text]) => `${title}: ${text}`).join("\n") : "Kể thêm về món này. Có phần này thì trang của món mới hiện trên Google."}
            />
            {guide && !draft.introduction && (
              <p className="dish-using">Web đang hiện phần viết sẵn này. <button className="text-link" type="button" onClick={() => set({ introduction: guideText(guide) })}>Sửa từ phần này</button></p>
            )}
          </fieldset>

          <fieldset className="panel dish-state">
            <legend>Bán hàng</legend>
            <div className="segmented" role="group" aria-label="Trạng thái">
              {STATUSES.map(({ value, label }) => <button key={value} type="button" aria-pressed={draft.status === value} onClick={() => set({ status: value })}>{label}</button>)}
            </div>
            <p className="dish-hint">{STATUS_NOTES[draft.status]}</p>
            <label className="dish-check">
              <input type="checkbox" checked={draft.bestSeller} onChange={(event) => set({ bestSeller: event.target.checked })} />
              <span><strong>{isShopItem ? "Sản phẩm nổi bật" : "Món bán chạy"}</strong>Thẻ món có nhãn “{isShopItem ? "Nổi bật" : "Bán chạy"}”.</span>
            </label>
          </fieldset>

          {!isShopItem && item && (
            <section className="panel dish-posts" aria-labelledby="bai-ve-mon">
              <h2 id="bai-ve-mon">Bài viết hiện cạnh món</h2>
              {posts.length > 0
                ? <ul>{posts.map((post) => <li key={post.slug}><img src={post.cover} alt="" loading="lazy" /><Link to={`/blog/${post.slug}`}>{post.title}</Link></li>)}</ul>
                : <p className="dish-hint">Chưa có bài nào nói về món này.</p>}
              <Link className="text-link" to="/admin/posts/new">Viết bài mới</Link>
            </section>
          )}
        </div>
        <Preview draft={draft} photos={photos} lead={draft.description || guide?.lead} posts={posts} />
      </div>
    </form>
  );
}
