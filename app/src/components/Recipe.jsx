import { useMemo, useState } from "react";
import { amountText, recipeOf, SIZES, sourcesOf, SWEETNESS, tally } from "../recipes.js";
import { Thing } from "./Toon.jsx";

const TOP = 14;
const TALL = 118; // chiều cao phần chứa nước trong ly, theo đơn vị của khung vẽ

/** Ly vẽ theo đúng tỉ lệ: mỗi nguyên liệu lỏng hay đặc là một tầng, cao theo số ml; đá là những viên nổi. */
function MeasuredGlass({ rows }) {
  const layers = rows.filter(({ key, ml }) => key !== "da" && ml >= 3);
  const ice = rows.find(({ key }) => key === "da");
  const total = layers.reduce((sum, { ml }) => sum + ml, 0);
  const full = ice ? 0.92 : 0.8;
  let base = TOP + TALL;
  return (
    <svg className="glass" viewBox="0 0 150 150" width="150" height="150" aria-hidden="true" focusable="false">
      <defs><clipPath id="ly-dinh-luong"><path d="M22 8H92L83 134Q57 141 31 134Z" /></clipPath></defs>
      <path d="M22 8H92L83 134Q57 141 31 134Z" fill="#fff" />
      <g clipPath="url(#ly-dinh-luong)">
        {layers.map(({ key, color, ml }) => {
          const height = Math.max(5, (ml / total) * TALL * full);
          base -= height;
          return <rect key={key} x="14" width="90" y={base} height={height + (base + height >= TOP + TALL - 1 ? 14 : 0.6)} fill={color} />;
        })}
        {ice && [[34, 30, 12], [56, 24, -14], [44, 52, 24], [66, 46, 8]].slice(0, Math.max(1, Math.round(ice.amount / 60))).map(([x, y, turn]) => (
          <rect key={x} className="glass-ice" x={x} y={y} width="17" height="17" rx="4.5" transform={`rotate(${turn} ${x + 8} ${y + 8})`} />
        ))}
      </g>
      <path d="M22 8H92L83 134Q57 141 31 134Z" fill="none" stroke="#1a2f5c" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M31 20L37 118" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" opacity="0.75" />
      <g className="glass-scale">
        {layers.map(({ key, ml }, index) => {
          const below = layers.slice(0, index).reduce((sum, layer) => sum + layer.ml, 0);
          const middle = TOP + TALL - ((below + ml / 2) / total) * TALL * full;
          return ml / total > 0.09 && (
            <g key={key}><path d={`M${91 - (middle - 8) * 0.07} ${middle}H103`} /><text x="107" y={middle + 3.6}>{Math.round(ml)} ml</text></g>
          );
        })}
      </g>
    </svg>
  );
}

function Choice({ label, options, value, onChange }) {
  return (
    <div className="recipe-choice" role="group" aria-label={label}>
      <span>{label}</span>
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>{option.label}</button>
      ))}
    </div>
  );
}

/** Công thức định lượng: chọn cỡ ly và độ ngọt thì lượng nguyên liệu, tầng nước trong ly và số calo đổi theo. */
export default function Recipe({ item }) {
  const recipe = recipeOf(item);
  const [size, setSize] = useState(SIZES[1]);
  const [sweet, setSweet] = useState(SWEETNESS[0]);
  const result = useMemo(() => recipe && tally(recipe, { size: size.scale, sweet: sweet.scale }), [recipe, size, sweet]);
  if (!recipe) return null;
  const isSweet = tally(recipe).rows.some((row) => row.sweet);
  const serve = recipe.serve ?? "1 ly";
  return (
    <article className="recipe">
      <header>
        <h2>Công thức {serve}{serve === "1 phần" ? "" : ` ${result.ml} ml`}</h2>
        <p className="recipe-kcal" aria-live="polite"><strong key={result.kcal}>{result.kcal}</strong> kcal <span>{result.sugar} g đường</span></p>
      </header>
      <div className="recipe-choices">
        <Choice label={serve === "1 phần" ? "Phần" : "Cỡ"} options={SIZES} value={size} onChange={setSize} />
        {isSweet && <Choice label="Độ ngọt" options={SWEETNESS} value={sweet} onChange={setSweet} />}
      </div>
      <div className="recipe-body">
        {serve !== "1 phần" && <MeasuredGlass rows={result.rows} />}
        <ul className="recipe-parts">
          {result.rows.map((row) => <li key={row.key}><Thing name={row.icon} /><span>{row.name}</span><b key={row.amount}>{amountText(row)}</b></li>)}
        </ul>
        <ol className="recipe-steps">{recipe.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      </div>
      <details className="recipe-sum">
        <summary>Cách tính {result.kcal} kcal</summary>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Nguyên liệu</th><th>Khối lượng</th><th>Calo trong 100 g</th><th>Thành calo</th></tr></thead>
            <tbody>
              {result.rows.map((row) => (
                <tr key={row.key}><td>{row.name}</td><td>{row.unit === "ml" && row.density ? `${row.amount} ml × ${String(row.density).replace(".", ",")} = ` : ""}{Math.round(row.grams * 10) / 10} g</td><td>{row.kcal}</td><td>{Math.round(row.kcalTotal)}</td></tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan="3">Cộng lại, đã làm tròn</td><td>{result.kcal}</td></tr></tfoot>
          </table>
        </div>
        <p>Calo mỗi 100 g theo bảng dinh dưỡng của Bộ Nông nghiệp Mỹ (<a href="https://fdc.nal.usda.gov/" target="_blank" rel="noreferrer">USDA FoodData Central</a>). Số thật chênh đôi chút tuỳ quả và hãng sữa.</p>
      </details>
      <p className="recipe-note">
        Các bước viết cho cỡ vừa.
        {recipe.sources.length > 0 && <> Dựa theo {sourcesOf(recipe).map(({ label, url }, index) => <span key={url}>{index > 0 && "; "}<a href={url} target="_blank" rel="noreferrer">{label}</a></span>)}.</>}
      </p>
    </article>
  );
}
