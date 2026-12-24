import { useEffect, useRef } from "react";
import Icon from "../common/Icon.jsx";

/** Ngăn kéo bên phải. Dùng thẻ dialog nên phím Esc, bẫy tiêu điểm và nền mờ do trình duyệt lo. */
export default function Drawer({ title, onClose, wide = false, className = "", children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      className={`drawer${wide ? " is-wide" : ""} ${className}`.trim()}
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="drawer-head">
        <h2>{title}</h2>
        <button className="icon-button" type="button" aria-label="Đóng" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <div className="drawer-body">{children}</div>
    </dialog>
  );
}
