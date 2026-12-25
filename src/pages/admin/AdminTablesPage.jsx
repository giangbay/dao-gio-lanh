import "../../styles/tables.css";
import "../../styles/table-menu.css";
import { useEffect, useState } from "react";
import { fetchApi, useApiResource } from "../../api.js";
import { SITE_URL, TOPPING_NOTE } from "../../data/cafe.js";
import { BEVERAGE_CATEGORIES } from "../../menuCategories.js";
import Icon from "../../components/common/Icon.jsx";
import QrCode from "../../components/order/QrCode.jsx";
import { tableLabel, tableTitle } from "../../utils/tableLabel.js";

const MAX_TABLES = 80;

function FirstTables({ isSaving, onCreate }) {
  const [count, setCount] = useState("");
  return (
    <form
      className="panel first-tables"
      onSubmit={(event) => {
        event.preventDefault();
        onCreate(Array.from({ length: Number(count) }, (_, index) => String(index + 1)));
      }}
    >
      <Icon name="qr" />
      <div>
        <h2>Quán có bao nhiêu bàn?</h2>
        <p>Mỗi bàn có một mã QR riêng. Khách quét mã, chọn món, quán biết ngay đơn của bàn nào.</p>
      </div>
      <label>
        <span className="visually-hidden">Số bàn</span>
        <input type="number" inputMode="numeric" min="1" max={MAX_TABLES} required value={count} placeholder="Số bàn" onChange={(event) => setCount(event.target.value)} />
      </label>
      <button className="button" type="submit" disabled={isSaving}>{isSaving ? "Đang tạo…" : "Tạo mã QR"}</button>
    </form>
  );
}

function TableCard({ table, isSaving, onRemove, onRenew }) {
  return (
    <li className="table-card">
      <p className="table-card-brand" aria-hidden="true">Cafe <span className="plate">448</span></p>
      <h2>{tableTitle(table.name)}</h2>
      <QrCode text={`${SITE_URL}/ban/${table.code}`} label={`Mã QR gọi món cho ${tableLabel(table.name)}`} />
      <p><strong>Quét mã để gọi món</strong>Quán mang ra bàn, bạn trả tiền ở quầy.</p>
      <div className="table-card-actions">
        <button className="slot-cancel is-quiet" type="button" disabled={isSaving} onClick={onRenew}>Đổi mã</button>
        <button className="slot-cancel" type="button" disabled={isSaving} onClick={onRemove}>Xoá bàn</button>
      </div>
    </li>
  );
}

/** Chia các nhóm món vào ba cột sao cho cột nào cũng dài gần bằng nhau. */
function inColumns(groups) {
  const columns = [1, 2, 3].map(() => ({ rows: 0, groups: [] }));
  for (const group of groups) {
    const shortest = columns.reduce((least, column) => (column.rows < least.rows ? column : least));
    shortest.groups.push(group);
    shortest.rows += group.items.length + 2;
  }
  return columns.map((column) => column.groups);
}

/** Thẻ gập để bàn: một tờ A4 gập đôi, mặt trước là mã QR, mặt sau là cả thực đơn theo giá đang bán. */
function TableTent({ table, groups }) {
  return (
    <li className="tent">
      <div className="tent-face tent-back">
        <div className="tent-list">
          {inColumns(groups).map((column) => (
            <div key={column[0]?.slug ?? "trong"}>
              {column.map(({ slug, label, items }) => (
                <section key={slug}>
                  <h3>{label}</h3>
                  {items.map((item) => <p key={item.id}><span>{item.name}</span><b>{item.price / 1000}k</b></p>)}
                </section>
              ))}
            </div>
          ))}
        </div>
        <p className="tent-note">{TOPPING_NOTE}. Trả tiền ở quầy.</p>
      </div>
      <div className="tent-face tent-front">
        <QrCode text={`${SITE_URL}/ban/${table.code}`} label={`Mã QR mở thực đơn cho ${tableLabel(table.name)}`} />
        <div>
          <p className="tent-brand">Cafe 448</p>
          <h2>{tableTitle(table.name)}</h2>
          <strong>Quét để xem thực đơn và gọi món</strong>
          <span>Mở máy ảnh, đưa vào mã. Quán mang ra bàn, bạn trả tiền ở quầy.</span>
        </div>
      </div>
    </li>
  );
}

export default function AdminTablesPage() {
  const { data: menu } = useApiResource("/menu");
  const [isTent, setIsTent] = useState(false);
  const [tables, setTables] = useState(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetchApi("/admin/tables").then(setTables).catch((requestError) => setError(requestError.message));
  }, []);

  async function run(work) {
    setError("");
    setIsSaving(true);
    try {
      setTables(await work());
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    } finally {
      setIsSaving(false);
    }
  }
  const save = (names) => run(() => fetchApi("/admin/tables", { method: "PUT", body: JSON.stringify({ names }) }));
  const names = tables?.map((table) => table.name) ?? [];
  const groups = BEVERAGE_CATEGORIES
    .map((category) => ({ ...category, items: menu.filter((item) => item.category === category.value) }))
    .filter((group) => group.items.length > 0);

  async function add(event) {
    event.preventDefault();
    if (await save([...names, name])) setName("");
  }
  function remove(table) {
    if (window.confirm(`Xoá ${tableLabel(table.name)}? Mã đã dán trên bàn này sẽ hết dùng được.`)) save(names.filter((entry) => entry !== table.name));
  }
  function renew(table) {
    if (!window.confirm(`Đổi mã của ${tableLabel(table.name)}? Mã đang dán trên bàn sẽ hết dùng được, bạn cần in lại.`)) return;
    run(() => fetchApi("/admin/tables/renew", { method: "POST", body: JSON.stringify({ name: table.name }) }));
  }

  return (
    <section className="tables">
      <header className="page-head">
        <div>
          <h1>Bàn và mã QR</h1>
          <p>In mã, dán lên bàn. Khách quét là gọi món được, không cần nhập số điện thoại hay số bàn.</p>
        </div>
        {names.length > 0 && <button className="button" type="button" onClick={() => window.print()}><Icon name="print" />In {names.length} {isTent ? "thẻ gập" : "mã"}</button>}
      </header>
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      {!tables && !error && <div className="skeleton-rows" aria-hidden="true"><i /><i /></div>}
      {tables && names.length === 0 && <FirstTables isSaving={isSaving} onCreate={save} />}
      {names.length > 0 && (
        <>
          <form className="table-add" onSubmit={add}>
            <label>
              <span className="visually-hidden">Tên bàn mới</span>
              <input value={name} maxLength={20} required placeholder="Tên bàn mới, ví dụ 12 hoặc Ban công 1" onChange={(event) => setName(event.target.value)} />
            </label>
            <button className="button button-outline" type="submit" disabled={isSaving || names.length >= MAX_TABLES}><Icon name="plus" />Thêm bàn</button>
          </form>
          <div className="segmented" role="group" aria-label="Kiểu in">
            <button type="button" aria-pressed={!isTent} onClick={() => setIsTent(false)}>Mã nhỏ, 6 bàn một tờ</button>
            <button type="button" aria-pressed={isTent} onClick={() => setIsTent(true)}>Thẻ gập kèm thực đơn</button>
          </div>
          {isTent ? (
            <ul className="tents">{tables.map((table) => <TableTent key={table.name} table={table} groups={groups} />)}</ul>
          ) : (
            <ul className="table-cards">
              {tables.map((table) => (
                <TableCard key={table.name} table={table} isSaving={isSaving} onRemove={() => remove(table)} onRenew={() => renew(table)} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
