import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchApi } from "../../api.js";
import "../../styles/insight.css";
import Icon from "../../components/common/Icon.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { DEPARTMENTS, GRANTABLE_ROLES, ROLES } from "../../data/departments.js";
import { formatDate, formatDateTime } from "../../utils/format.js";
import { toneOf } from "../staff/WeekBoard.jsx";

const FILTERS = { all: "Tất cả", customer: "Khách hàng", staff: "Nhân viên", admin: "Quản trị viên" };

function AccountRow({ account, isMe, isSaving, error, onChange }) {
  const isAdmin = account.role === "admin";
  return (
    <li className="account-row" aria-busy={isSaving}>
      <span className="avatar" aria-hidden="true" style={{ "--tone": toneOf(account.name) }}>{account.name.trim().slice(0, 1).toUpperCase()}</span>
      <div className="account-who">
        <strong>{account.name}{isMe && <em>Bạn</em>}</strong>
        <small>{account.email}</small>
      </div>
      <div className="account-role">
        {isAdmin ? (
          <span className="account-fixed"><Icon name="lock" />{ROLES.admin.label}</span>
        ) : (
          <div className="segmented" role="group" aria-label={`Vai trò của ${account.name}`}>
            {GRANTABLE_ROLES.map((role) => (
              <button key={role} type="button" aria-pressed={account.role === role} disabled={isSaving} title={ROLES[role].note} onClick={() => account.role !== role && onChange(account, { role })}>{ROLES[role].label}</button>
            ))}
          </div>
        )}
      </div>
      <label className="account-team">
        <span className="visually-hidden">Phòng ban của {account.name}</span>
        {account.role === "customer" ? <span className="account-none">Không thuộc phòng ban</span> : (
          <select value={account.department ?? ""} disabled={isSaving} onChange={(event) => onChange(account, { department: event.target.value })}>
            <option value="">Chưa xếp phòng ban</option>
            {Object.entries(DEPARTMENTS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        )}
      </label>
      <small className="account-since">Tạo {formatDate(account.createdAt)}</small>
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
    </li>
  );
}

export default function AdminAccountsPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [changes, setChanges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rowError, setRowError] = useState({ id: null, message: "" });
  const [savingId, setSavingId] = useState(null);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");

  const loadChanges = () => fetchApi("/admin/account-changes").then(setChanges).catch(() => {});
  useEffect(() => {
    const controller = new AbortController();
    fetchApi("/admin/users", { signal: controller.signal })
      .then(setUsers)
      .catch((requestError) => requestError.name !== "AbortError" && setError(requestError.message))
      .finally(() => !controller.signal.aborted && setLoading(false));
    loadChanges();
    return () => controller.abort();
  }, []);

  const count = (key) => (key === "all" ? users.length : users.filter((account) => account.role === key).length);
  const visibleUsers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("vi");
    return users.filter((account) =>
      (role === "all" || account.role === role) &&
      (!query || `${account.name} ${account.email} ${DEPARTMENTS[account.department] ?? ""}`.toLocaleLowerCase("vi").includes(query)));
  }, [role, search, users]);

  async function change(account, body) {
    if (body.role) {
      const question = body.role === "staff"
        ? `Cấp vai trò Nhân viên cho ${account.name}? Người này sẽ xem được đơn hàng, số điện thoại khách và đăng ký ca.`
        : `Chuyển ${account.name} về Khách hàng? Người này sẽ không xem được đơn hàng và lịch ca nữa.`;
      if (!window.confirm(question)) return;
    }
    setRowError({ id: null, message: "" });
    setSavingId(account.id);
    try {
      const saved = await fetchApi(`/admin/users/${account.id}`, { method: "PATCH", body: JSON.stringify(body) });
      setUsers((current) => current.map((item) => (item.id === saved.id ? saved : item)));
      loadChanges();
    } catch (requestError) {
      setRowError({ id: account.id, message: requestError.message });
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="accounts" id="danh-sach-tai-khoan">
      <header className="page-head">
        <div>
          <h1>Tài khoản</h1>
          <p>Cấp vai trò Nhân viên hay Khách hàng, có tác dụng ngay. Phòng ban là nhãn để sắp xếp nhân sự.</p>
        </div>
        <div className="page-head-actions"><Link className="button" to="/admin/staff"><Icon name="plus" />Thêm nhân viên</Link></div>
      </header>

      <div className="accounts-tools">
        <div className="segmented" role="group" aria-label="Lọc theo vai trò">
          {Object.entries(FILTERS).map(([key, label]) => <button key={key} type="button" aria-pressed={role === key} onClick={() => setRole(key)}>{label} <b>{count(key)}</b></button>)}
        </div>
        <label className="obj-search">
          <Icon name="search" /><span className="visually-hidden">Tìm tài khoản</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tên, email, phòng ban" />
        </label>
      </div>

      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      <section className="panel" aria-label="Danh sách tài khoản">
        {loading && <div className="skeleton-rows" aria-hidden="true"><i /><i /><i /></div>}
        {!loading && !error && visibleUsers.length === 0 && <div className="panel-empty"><Icon name="user" /><p><strong>Không thấy tài khoản nào</strong>Thử tên khác hoặc chọn “Tất cả”.</p></div>}
        <ul className="account-list">
          {visibleUsers.map((account) => (
            <AccountRow key={account.id} account={account} isMe={String(account.id) === String(user.id)} isSaving={savingId === account.id} error={rowError.id === account.id ? rowError.message : ""} onChange={change} />
          ))}
        </ul>
      </section>

      {changes.length > 0 && (
        <section className="panel" aria-labelledby="thay-doi-vai-tro">
          <header><h2 id="thay-doi-vai-tro">Thay đổi gần đây</h2></header>
          <ul className="account-changes">
            {changes.map((item) => <li key={item.id}><span><b>{item.name}</b> {item.summary}</span><small>{item.actorName}, {formatDateTime(item.createdAt)}</small></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
