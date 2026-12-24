import { useEffect, useRef, useState } from "react";
import { creditOf, stockPhotoOf, stockSrc } from "../../data/stockPhotos.js";
import Icon from "../common/Icon.jsx";
import { focusStyle } from "../../utils/photoFocus.js";

const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const srcSetOf = (photo) => photo && photo.widths.map((width) => `${stockSrc(photo.key, width)} ${width}w`).join(", ");

/**
 * Ảnh của món: cột ảnh nhỏ xếp dọc, bên cạnh là ảnh đang xem, mờ dần sang ảnh sau.
 * Điện thoại: vuốt ngang từng ảnh. Vạch mảnh dưới ảnh nhỏ là đồng hồ, dừng vạch là dừng chuyển ảnh.
 */
export default function ProductGallery({ photos, label }) {
  const trackRef = useRef(null);
  const [active, setActive] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const count = photos.length;
  const credit = photos[active]?.credit;

  useEffect(() => setIsPlaying(count > 1 && !isCalm()), [count]);

  function show(index) {
    const next = (index + count) % count;
    const track = trackRef.current;
    setActive(next);
    if (track.scrollWidth > track.clientWidth + 4) {
      track.scrollTo({ left: next * track.clientWidth, behavior: isCalm() ? "instant" : "smooth" });
    }
  }
  function pick(index) {
    setIsPlaying(false);
    show(index);
  }
  function onScroll() {
    const track = trackRef.current;
    setActive(Math.round(track.scrollLeft / track.clientWidth));
  }
  function onKeyDown(event) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step || count < 2) return;
    event.preventDefault();
    pick(active + step);
  }

  return (
    <div className="gallery" role="group" aria-roledescription="trình chiếu ảnh" aria-label={label} onKeyDown={onKeyDown}>
      {count > 1 && (
        <ul className="gallery-thumbs">
          {photos.map((photo, index) => (
            <li key={photo.url}>
              <button type="button" aria-label={`Xem ảnh ${index + 1}: ${photo.alt}`} aria-current={index === active || undefined} onClick={() => pick(index)}>
                <img style={focusStyle(photo.url)} src={photo.credit ? stockSrc(photo.credit.key, 480) : photo.url} alt="" width="120" height="150" loading="lazy" decoding="async" />
                {index === active && isPlaying && <i key={active} onAnimationEnd={() => show(active + 1)} />}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="gallery-stage hero-photo">
        <ul className="gallery-track" ref={trackRef} onScroll={onScroll} onPointerDown={() => setIsPlaying(false)}>
          {photos.map((photo, index) => (
            <li key={photo.url} data-active={index === active || undefined} aria-hidden={index !== active || undefined}>
              <img
                style={focusStyle(photo.url)}
                src={photo.url}
                srcSet={srcSetOf(stockPhotoOf(photo.url))}
                sizes="(max-width: 700px) 92vw, 400px"
                alt={photo.alt}
                width="800"
                height="1000"
                loading={index === 0 ? "eager" : "lazy"}
                fetchPriority={index === 0 ? "high" : "low"}
                decoding="async"
                draggable="false"
              />
            </li>
          ))}
        </ul>
        {count > 1 && (
          <div className="gallery-turn">
            <button type="button" aria-label="Ảnh trước" onClick={() => pick(active - 1)}><Icon name="chevron" /></button>
            <button type="button" className="is-play" aria-label={isPlaying ? "Dừng tự chuyển ảnh" : "Tự chuyển ảnh"} onClick={() => setIsPlaying((playing) => !playing)}>
              <Icon name={isPlaying ? "pause" : "play"} />
            </button>
            <button type="button" className="is-next" aria-label="Ảnh sau" onClick={() => pick(active + 1)}><Icon name="chevron" /></button>
          </div>
        )}
      </div>
      <p className="gallery-foot">
        {count > 1 && <span aria-live={isPlaying ? "off" : "polite"}>Ảnh {active + 1}/{count}</span>}
        {credit && <small>Minh hoạ: <a href={credit.link} target="_blank" rel="noopener noreferrer">{creditOf(credit)}</a></small>}
      </p>
    </div>
  );
}
