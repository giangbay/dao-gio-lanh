import CardPhotos from "../../components/CardPhotos.jsx";
import Icon from "../../components/Icon.jsx";
import { formatPrice } from "../../format.js";

/** Thẻ món ở trang Tạo đơn: vuốt hoặc bấm ảnh để xem ảnh khác, bấm tên để xem thông tin món, bấm + để thêm vào đơn. */
export default function PickCard({ item, quantity, onAdd, onLess, onOpen }) {
  const isSoldOut = item.status === "soldout";
  return (
    <article className="pick-card" data-picked={quantity > 0 || undefined} data-soldout={isSoldOut || undefined}>
      <div className="pick-photos">
        <CardPhotos item={item} alt="" sizes="(max-width: 640px) 46vw, 210px" />
        <div className="pick-count">
          {quantity > 0 && (
            <>
              <button type="button" aria-label={`Bớt một ${item.name}`} onClick={onLess}><Icon name="minus" /></button>
              <b key={quantity} aria-live="polite" aria-label={`${quantity} ${item.name} trong đơn`}>{quantity}</b>
            </>
          )}
          <button type="button" className="pick-add" disabled={isSoldOut} aria-label={isSoldOut ? `${item.name} tạm hết` : `Thêm ${item.name} vào đơn`} onClick={onAdd}><Icon name="plus" /></button>
        </div>
      </div>
      <button type="button" className="pick-name" aria-haspopup="dialog" onClick={onOpen}>
        <strong>{item.name}</strong>
        <span>{isSoldOut ? "Tạm hết" : formatPrice(item.price)}</span>
      </button>
    </article>
  );
}
