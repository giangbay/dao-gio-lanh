const SWAGS = 4;
const BULBS_PER_SWAG = 6;
const SAG = 34;
const TOP = 6;

// Dây võng theo đường parabol; bóng đèn treo đúng trên dây ở mọi bề rộng màn hình.
const WIRE = Array.from({ length: SWAGS }, (_, index) => {
  const step = 100 / SWAGS;
  return `${index === 0 ? `M0 ${TOP}` : ""}Q${(index + 0.5) * step} ${TOP + SAG * 2} ${(index + 1) * step} ${TOP}`;
}).join("");
const BULBS = Array.from({ length: SWAGS * BULBS_PER_SWAG }, (_, index) => {
  const along = ((index % BULBS_PER_SWAG) + 0.5) / BULBS_PER_SWAG;
  return { left: ((Math.floor(index / BULBS_PER_SWAG) + along) * 100) / SWAGS, top: TOP + 4 * SAG * along * (1 - along) };
});

/** Dây đèn vàng như trước cửa quán, bật sáng lần lượt khi cửa sổ gọi món mở ra. */
export default function Garland() {
  return (
    <div className="garland" aria-hidden="true">
      <svg viewBox="0 0 100 60" preserveAspectRatio="none"><path d={WIRE} /></svg>
      {BULBS.map(({ left, top }, index) => <i key={left} style={{ left: `${left}%`, top, "--i": index }} />)}
    </div>
  );
}
