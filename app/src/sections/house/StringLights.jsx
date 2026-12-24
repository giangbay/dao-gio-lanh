const SWAGS = 4;
const PER_SWAG = 6;
const SAG = 26;

const BULBS = Array.from({ length: SWAGS * PER_SWAG }, (_, index) => {
  const along = ((index % PER_SWAG) + 0.5) / PER_SWAG;
  return { left: ((Math.floor(index / PER_SWAG) + along) * 100) / SWAGS, top: 4 + 2 * SAG * along * (1 - along) };
});

/** Dây đèn vàng treo ngang một phòng, sáng theo buổi (--lit trong house.css). Bóng nằm đúng trên dây ở mọi bề rộng. */
export default function StringLights() {
  return (
    <div className="string-lights" aria-hidden="true">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" focusable="false">
        <path d={`M0 4${Array.from({ length: SWAGS }, (_, index) => `Q${(index + 0.5) * (100 / SWAGS)} ${4 + SAG} ${(index + 1) * (100 / SWAGS)} 4`).join("")}`} />
      </svg>
      {BULBS.map(({ left, top }, index) => <i key={left} style={{ left: `${left}%`, top, "--i": index % PER_SWAG }} />)}
    </div>
  );
}
