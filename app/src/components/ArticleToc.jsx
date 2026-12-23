import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

/** Phần đang đọc: phần cuối cùng có đề mục đã lên tới nửa trên màn hình. */
function useCurrentSection(sections) {
  const [current, setCurrent] = useState("");
  useEffect(() => {
    const main = document.querySelector(".app-main");
    if (!main) return undefined;
    const update = () => {
      const line = main.getBoundingClientRect().top + main.clientHeight * 0.34;
      const passed = sections.filter(({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line);
      setCurrent(passed.at(-1)?.id ?? "");
    };
    main.addEventListener("scroll", update, { passive: true });
    update();
    return () => main.removeEventListener("scroll", update);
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
