import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AddButton } from "../../components/menu/DrinkCard.jsx";
import Icon from "../../components/common/Icon.jsx";
import { MeasuredGlass } from "../../components/menu/Recipe.jsx";
import Toon, { CupMark, Thing } from "../../components/menu/Toon.jsx";
import { formatPrice } from "../../utils/format.js";
import { getMenuItemPath, slugifyMenuName } from "../../menuSlug.js";
import { focusStyle } from "../../utils/photoFocus.js";
import { productGuide, productPhotos, productTone } from "../../data/productGuides.js";
import { amountText, recipeOf, tally } from "../../data/recipes.js";
import { stockPhotoOf, stockSrc } from "../../data/stockPhotos.js";

const small = (url) => (stockPhotoOf(url) ? stockSrc(stockPhotoOf(url).key, 480) : url);
const photosOf = (item) => productPhotos(item).slice(0, 4);

/** Bộ ảnh của món: một ảnh lớn, ba ảnh nhỏ. Bấm ảnh nhỏ thì hai ảnh đổi chỗ. */
function PhotoSet({ item }) {
  const [front, setFront] = useState(0);
  const photos = photosOf(item);
  return (
    <div className="tray-photos" data-count={photos.length}>
      <img key={front} className="tray-photo" style={focusStyle(photos[front].url)} src={photos[front].url} srcSet={stockPhotoOf(photos[front].url) && `${small(photos[front].url)} 480w, ${photos[front].url} 800w`} sizes="(max-width: 700px) 70vw, 300px" alt={photos[front].alt} width="800" height="1000" loading="lazy" decoding="async" />
      {photos.length > 1 && (
        <ul>
          {photos.map((photo, index) => index !== front && (
            <li key={photo.url}>
              <button type="button" aria-label={`Xem ảnh lớn: ${photo.alt}`} onClick={() => setFront(index)}>
                <img style={focusStyle(photo.url)} src={small(photo.url)} alt="" width="480" height="600" loading="lazy" decoding="async" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Khay của một món: ảnh, tên và giá, rồi từng thẻ con về lượng nguyên liệu, năng lượng, vị và cách gọi. */
function Tray({ item }) {
  const slug = slugifyMenuName(item.name);
  const guide = productGuide(item);
  const recipe = recipeOf(item);
  const sum = recipe && tally(recipe);
  const cards = [
    <section className="tray-card is-photos" key="anh"><PhotoSet item={item} /></section>,
    <section className="tray-card is-head" key="ten">
      <h3>{item.name}</h3>
      <p>{item.description || guide?.lead || item.englishName}</p>
      <strong>{formatPrice(item.price)}</strong>
      <div><AddButton item={item}>Thêm vào giỏ</AddButton><Link className="text-link" to={getMenuItemPath(item)}>Mở trang món</Link></div>
    </section>,
    sum && (
      <section className="tray-card is-glass" key="ly">
        <h4>{recipe.serve === "1 phần" ? "Trong một phần" : "Trong một ly"}</h4>
        {recipe.serve !== "1 phần" && <MeasuredGlass rows={sum.rows} />}
        <ul>{sum.rows.map((row) => <li key={row.key}><Thing name={row.icon} /><span>{row.name}</span><b>{amountText(row)}</b></li>)}</ul>
      </section>
    ),
    sum && (
      <section className="tray-card is-energy" key="calo">
        <h4>Năng lượng</h4>
        <dl>
          <div><dt>kcal</dt><dd>{sum.kcal}</dd></div>
          <div><dt>g đường</dt><dd>{sum.sugar}</dd></div>
          <div><dt>ml cả đá</dt><dd>{sum.ml}</dd></div>
        </dl>
      </section>
    ),
    guide && (
      <div className="tray-about" key="ke">
        {guide.about.map(([title, text, scene]) => (
          <section className="tray-card is-about" key={title}><Toon scene={scene} slug={slug} category={item.category} /><h4>{title}</h4><p>{text}</p></section>
        ))}
      </div>
    ),
  ].filter(Boolean);
  return <div className="tray" id="khay-mon" style={{ "--tone": productTone(item) }} aria-label={item.name} role="group">{cards}</div>;
}

/** "Chọn nhanh vài món": bảng tên món một bên, khay của món đang chọn một bên. Điện thoại thì bảng thành hàng thẻ vuốt ngang. */
export default function PickTray({ items }) {
  const [chosenId, setChosenId] = useState(items[0].id);
  const listRef = useRef(null);
  const at = Math.max(0, items.findIndex(({ id }) => id === chosenId));
  const next = items[(at + 1) % items.length];

  function choose(item) {
    setChosenId(item.id);
    const list = listRef.current;
    const row = list.querySelector(`[data-item="${item.id}"]`);
    if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: row.offsetLeft - (list.clientWidth - row.clientWidth) / 2, behavior: "smooth" });
  }
  function goNext() {
    choose(next);
    listRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  // Ảnh lớn tải trước lúc rê chuột vào tên món, nên bấm là hiện ngay.
  const warm = (item) => { new Image().src = photosOf(item)[0].url; };

  return (
    <div className="picks">
      <ul className="picks-list" ref={listRef} aria-label="Chọn món để xem">
        {items.map((item) => (
          <li key={item.id} data-item={item.id} data-chosen={item === items[at] || undefined}>
            <button type="button" aria-pressed={item === items[at]} aria-controls="khay-mon" onPointerEnter={() => warm(item)} onClick={() => choose(item)}>
              <CupMark slug={slugifyMenuName(item.name)} category={item.category} />
              <span>{item.name}</span>
              <b>{formatPrice(item.price)}</b>
            </button>
            <AddButton item={item} />
          </li>
        ))}
      </ul>
      <div>
        <Tray item={items[at]} key={items[at].id} />
        <button type="button" className="button button-outline picks-next" onClick={goNext}>
          <CupMark slug={slugifyMenuName(next.name)} category={next.category} />
          <span><small>Món tiếp theo</small> {next.name}</span>
          <Icon name="chevron" />
        </button>
      </div>
    </div>
  );
}
