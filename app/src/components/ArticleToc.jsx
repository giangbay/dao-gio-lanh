import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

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

/** Màn hình hẹp: mục lục gập lại, chạm mới mở. */
export function ArticleTocFold({ sections }) {
  return (
    <details className="mag-toc-fold">
      <summary>Bài có {sections.length} phần, xem mục lục</summary>
      <Links sections={sections} />
    </details>
  );
}
