import { useRef } from "react";
import { glideToElement } from "../../hooks/scroll.js";
import { useScrollSpy } from "../../hooks/useScrollSpy.js";
import { useSlidingMark } from "../../hooks/useSlidingMark.js";
import { DollMark } from "../menu/Vessel.jsx";

function Stop({ id, name, count, current, className }) {
  return (
    <a className={className} href={`#${id}`} aria-current={current === id ? "true" : undefined}>
      {name}{count > 0 && <small>{count}</small>}
    </a>
  );
}

/**
 * Mục lục của một trang dài: mỗi mục là một id trong trang, mục đang xem sáng lên và con lật đật chạy theo.
 * Màn hình rộng thì đứng yên bên trái, màn hình hẹp (hoặc isBar) thì là thanh ngang dính ở đầu trang.
 * groups: [{ id, name, count, items: [{ id, name, count }] }]
 */
export default function SectionIndex({ label, groups, isBar = false }) {
  const listRef = useRef(null);
  const stops = groups.flatMap((group) => (group.items?.length ? group.items : [group]));
  const current = useScrollSpy(stops.map(({ id }) => id), { hasHash: true });
  useSlidingMark(listRef, current);

  function follow(event) {
    const link = event.target.closest("a");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    glideToElement(document.getElementById(link.hash.slice(1)));
  }

  return (
    <nav className={`section-index${isBar ? " is-bar" : ""}`} aria-label={label} onClick={follow}>
      <div className="index-list" ref={listRef} data-no-swipe="">
        <i className="index-doll" aria-hidden="true"><DollMark /></i>
        {groups.map((group) => (
          <div className="index-group" key={group.id}>
            <Stop {...group} current={current} className={group.items?.length ? "index-head is-parent" : "index-head"} />
            {group.items?.map((item) => <Stop {...item} current={current} className="index-item" key={item.id} />)}
          </div>
        ))}
      </div>
    </nav>
  );
}
