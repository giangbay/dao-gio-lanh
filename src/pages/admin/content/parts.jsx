// Vài mảnh giao diện dùng chung cho các trang nội dung trong khu quản trị.
import "./content.css";

export function Heading({ eyebrow, title, children, actions }) {
  return (
    <header className="admin-section-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        {children && <p>{children}</p>}
      </div>
      {actions && <div className="content-actions">{actions}</div>}
    </header>
  );
}

export const Pill = ({ tone = "", children }) => <span className={`admin-status-pill ${tone}`}>{children}</span>;

export const Field = ({ label, hint, children }) => (
  <label className="content-field">
    <span>{label}{hint && <small>{hint}</small>}</span>
    {children}
  </label>
);

export const Options = ({ from }) =>
  Object.entries(from).map(([value, label]) => <option key={value} value={value}>{label}</option>);

export const Empty = ({ children }) => <p className="content-empty">{children}</p>;
