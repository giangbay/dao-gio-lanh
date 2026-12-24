import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "./Icon.jsx";

/** Phần đang đọc: phần cuối cùng có đề mục đã lên tới nửa trên màn hình. Bài cuộn trong khung hay cuộn cả trang đều đúng. */
function useCurrentSection(sections) {
  const [current, setCurrent] = useState("");
  useEffect(() => {
    const update = () => {
      const line = window.innerHeight * 0.4;
      const passed = sections.filter(({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line);
      setCurrent(passed.at(-1)?.id ?? "");
    };
    document.addEventListener("scroll", update, { passive: true, capture: true });
    update();
    return () => document.removeEventListener("scroll", update, { capture: true });
  }, [sections]);
  return current;
}

const Links = ({ sections, current }) => (
  <ol>
    {sections.map(({ id, title }) => (
      <li key={id}><Link to={`#${id}`} aria-current={current === id ? "true" : undefined}>{title}</Link></li>
    ))}
  </ol>
);

/** Mục lục đứng yên bên trái khi đọc trên màn hình rộng. */
export function ArticleToc({ sections }) {
  const current = useCurrentSection(sections);
  return (
    <nav className="mag-toc" aria-label="Trong bài này">
      <strong>Trong bài này</strong>
      <Links sections={sections} current={current} />
    </nav>
  );
}

/**
 * Màn hình hẹp: cuộn qua khung mục lục đầu bài thì mục lục thu thành nút ba gạch chạy theo bài,
 * cạnh nút là tên phần đang đọc. Bấm vào thì mục lục mở ra ngay tại chỗ.
 */
export function ArticleTocMenu({ sections }) {
  const ref = useRef(null);
  const current = useCurrentSection(sections);
  const [isShown, setIsShown] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const at = sections.findIndex(({ id }) => id === current);

  useEffect(() => {
    const fold = ref.current.parentElement.querySelector(".mag-toc-fold");
    // Chỉ hiện khi khung mục lục đã trôi lên phía trên, không hiện lúc còn ở đầu bài.
    const update = () => {
      const { bottom, height } = fold.getBoundingClientRect();
      const isPast = height > 0 && bottom < 90;
      setIsShown(isPast);
      if (!isPast) setIsOpen(false);
    };
    document.addEventListener("scroll", update, { passive: true, capture: true });
    update();
    return () => document.removeEventListener("scroll", update, { capture: true });
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const close = (event) => {
      if (event.type === "keydown" ? event.key === "Escape" : !ref.current?.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [isOpen]);

  return (
    <div className="toc-menu" ref={ref} data-shown={isShown || undefined} inert={!isShown} data-no-swipe="">
      <button type="button" aria-expanded={isOpen} aria-controls="toc-menu-list" aria-label={isOpen ? "Đóng mục lục" : `Mở mục lục, đang ở phần ${Math.max(1, at + 1)} trên ${sections.length}`} onClick={() => setIsOpen(!isOpen)}>
        <Icon name={isOpen ? "close" : "more"} />
        <span key={current}>{isOpen ? "Trong bài này" : (sections[at]?.title ?? "Mở đầu")}</span>
        <small>{Math.max(1, at + 1)}/{sections.length}</small>
      </button>
      {isOpen && (
        <nav id="toc-menu-list" aria-label="Mục lục" onClick={(event) => event.target.closest("a") && setIsOpen(false)}>
          <Links sections={sections} current={current} />
        </nav>
      )}
    </div>
  );
}

/** Màn hình hẹp: mục lục gập lại, chạm mới mở. */
export function ArticleTocFold({ sections }) {
  return (
    <details className="mag-toc-fold">
      <summary><Icon name="more" />Bài có {sections.length} phần, xem mục lục</summary>
      <Links sections={sections} />
    </details>
  );
}
