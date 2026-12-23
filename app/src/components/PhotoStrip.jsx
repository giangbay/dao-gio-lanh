import { useEffect, useRef, useState } from "react";
import { creditOf, stockPhotoOf, stockSrc } from "../stockPhotos.js";
import Icon from "./Icon.jsx";

const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Slide({ photo, isFirst }) {
  const stock = stockPhotoOf(photo.url);
  return (
    <img
      src={photo.url}
      {...(stock && { srcSet: stock.widths.map((width) => `${stockSrc(stock.key, width)} ${width}w`).join(", "), sizes: "(max-width: 860px) 88vw, 600px" })}
      alt={photo.alt}
      width="1200"
      height="1500"
      loading={isFirst ? "eager" : "lazy"}
      fetchPriority={isFirst ? "high" : "low"}
      decoding="async"
      draggable="false"
    />
  );
}

/**
 * Trình chiếu ảnh. Màn hình rộng: các ảnh đứng cạnh nhau như cánh cửa xếp, ảnh đang xem mở rộng ra.
 * Màn hình hẹp: vuốt ngang từng ảnh. Vạch tiến độ vừa là đồng hồ, nên dừng vạch là dừng chuyển ảnh.
 */
export default function PhotoStrip({ photos, label }) {
  const trackRef = useRef(null);
  const [active, setActive] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const count = photos.length;
  const credit = photos[active]?.credit;

  useEffect(() => setIsPlaying(!isCalm()), []);

  function show(index) {
    const next = (index + count) % count;
    const track = trackRef.current;
    setActive(next);
    if (track.scrollWidth > track.clientWidth + 4) {
      const slide = track.children[next];
      track.scrollTo({ left: slide.offsetLeft - (track.clientWidth - slide.offsetWidth) / 2, behavior: isCalm() ? "instant" : "smooth" });
    }
  }
  function pick(index) {
    setIsPlaying(false);
    show(index);
  }
  // Vuốt tay: ảnh nằm giữa khung là ảnh đang xem.
  function onScroll() {
    const track = trackRef.current;
    const middle = track.scrollLeft + track.clientWidth / 2;
    const nearest = [...track.children].findIndex((slide) => middle < slide.offsetLeft + slide.offsetWidth + 8);
    if (nearest >= 0) setActive(nearest);
  }
  function onKeyDown(event) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    pick(active + step);
  }

  return (
    <div className="strip" role="group" aria-roledescription="trình chiếu ảnh" aria-label={label} onKeyDown={onKeyDown}>
      <ul className="strip-track" ref={trackRef} onScroll={onScroll} onPointerDown={() => setIsPlaying(false)}>
        {photos.map((photo, index) => (
          <li key={photo.url} data-active={index === active || undefined}>
            <Slide photo={photo} isFirst={index === 0} />
            {index !== active && <button type="button" aria-label={`Xem ảnh ${index + 1}: ${photo.alt}`} onClick={() => pick(index)} />}
          </li>
        ))}
      </ul>
      <div className="strip-foot">
        <button className="strip-turn" type="button" aria-label="Ảnh trước" onClick={() => pick(active - 1)}><Icon name="chevron" /></button>
        <div className="strip-bars" aria-hidden="true">
          {photos.map((photo, index) => (
            <span key={photo.url} data-state={index < active ? "seen" : index === active ? "now" : undefined}>
              {index === active && isPlaying && <i key={active} onAnimationEnd={() => show(active + 1)} />}
            </span>
          ))}
        </div>
        <span className="visually-hidden" aria-live={isPlaying ? "off" : "polite"}>Ảnh {active + 1} trên {count}</span>
        <button className="strip-turn is-next" type="button" aria-label="Ảnh sau" onClick={() => pick(active + 1)}><Icon name="chevron" /></button>
        <button className="strip-turn is-play" type="button" aria-label={isPlaying ? "Dừng tự chuyển ảnh" : "Tự chuyển ảnh"} onClick={() => setIsPlaying((playing) => !playing)}>
          <Icon name={isPlaying ? "pause" : "play"} />
        </button>
        {credit && <small>Ảnh minh hoạ: <a href={credit.link} target="_blank" rel="noopener noreferrer">{creditOf(credit)}</a></small>}
      </div>
    </div>
  );
}
