import Icon from "./Icon.jsx";

/** Các câu hỏi đi cùng một nhóm: mở câu này thì câu đang mở tự đóng lại. name phải khác nhau giữa các nhóm trên một trang. */
export default function Faq({ name, items }) {
  // Trình duyệt mới tự làm việc này nhờ thuộc tính name; phần dưới dành cho máy cũ.
  function closeOthers({ currentTarget: opened }) {
    if (!opened.open) return;
    for (const other of opened.parentElement.children) if (other !== opened) other.open = false;
  }

  return (
    <div className="faq">
      {items.map(([question, answer], index) => (
        <details key={question} name={name} open={index === 0} onToggle={closeOthers}>
          <summary>{question}<Icon name="chevron" /></summary>
          <p>{answer}</p>
        </details>
      ))}
    </div>
  );
}
