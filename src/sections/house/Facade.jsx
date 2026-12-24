import Icon from "../../components/common/Icon.jsx";
import { Photo } from "../../components/common/Photo.jsx";
import { HOURS_LABEL } from "../../data/cafe.js";
import { PHOTOS } from "../../photos.js";

// Mặt tiền 448 Tây Sơn vẽ theo ảnh chụp thật: biển gỗ, biển số nhà xanh, dây đèn, hai tấm quảng cáo vàng, cửa kính, bậc gạch hoa.
// Khung vẽ 720 × 760. Ô cửa ở x 190 đến 530, y 432 đến 694 là phần HTML: ảnh tầng 1 thật nằm sau hai cánh kính.
const range = (count) => Array.from({ length: count }, (_, index) => index);
// Dây đèn võng hai nhịp; bóng nào cũng nằm đúng trên dây.
const SWAG = 268;
const SAG = 32;
const BULBS = range(12).map((index) => {
  const along = ((index % 6) + 0.5) / 6;
  return { x: 92 + (Math.floor(index / 6) + along) * SWAG, y: 418 + 2 * SAG * along * (1 - along) };
});
const BLOSSOM = [[318, 92, 22], [344, 78, 26], [374, 74, 24], [402, 88, 25], [426, 104, 19], [296, 112, 16], [360, 100, 22], [388, 112, 18], [334, 116, 15], [444, 122, 12]];
const LEFT_POSTER = ["Café", "Nước", "ép", "Sinh", "tố"];
const RIGHT_POSTER = ["Café", "Đá", "xay", "Fruits", "Trà"];

const Poster = ({ x, lines }) => (
  <g className="poster">
    <rect x={x} y="430" width="60" height="264" rx="3" />
    {lines.map((line, index) => <text key={line} x={x + 30} y={474 + index * 34} className={index === 0 ? "is-red" : undefined}>{line}</text>)}
    <path d={`M${x + 18} 636H${x + 42}L${x + 38} 676H${x + 22}Z`} className="poster-glass" />
    <path d={`M${x + 32} 636L${x + 40} 618`} className="poster-straw" />
  </g>
);

const Plant = ({ x, y = 700, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} className="plant">
    <path d="M0 -34C-34 -40 -44 -70 -40 -92C-20 -84 -4 -62 0 -34ZM0 -34C34 -40 44 -70 40 -92C20 -84 4 -62 0 -34ZM0 -34C-16 -62 -12 -98 0 -116C12 -98 16 -62 0 -34ZM0 -34C-40 -32 -56 -48 -62 -62C-38 -66 -14 -54 0 -34ZM0 -34C40 -32 56 -48 62 -62C38 -66 14 -54 0 -34Z" />
    <path className="pot" d="M-24 -36H24L18 0H-18Z" />
  </g>
);

export default function Facade({ isOpenNow, isKnown, onEnter }) {
  return (
    <div className="facade">
      <svg viewBox="0 0 720 760" width="720" height="760" aria-hidden="true" focusable="false">
        <path className="wall" d="M84 0H636V700H84Z" />
        <path className="wall-shade" d="M84 0H112V700H84ZM608 0H636V700H608Z" />
        <g className="tank"><path d="M452 0V-14M508 0V-14" /><rect x="440" y="-56" width="80" height="42" rx="20" /></g>
        <rect className="slab" x="70" y="0" width="580" height="14" />
        {/* Tầng 2 sáng đèn, thấy cây hoa đào sau cửa kính */}
        <rect className="room" x="168" y="36" width="384" height="190" rx="4" />
        <path className="room-brick" d={range(9).map((row) => `M168 ${56 + row * 20}H552`).join("") + range(9).map((row) => range(10).map((step) => `M${188 + step * 40 - (row % 2) * 20} ${36 + row * 20}V${56 + row * 20}`).join("")).join("")} />
        <path className="trunk" d="M366 226C360 190 372 160 362 118M364 160C376 140 392 128 400 108M362 150C348 132 336 126 326 106" />
        <g className="blossoms">{BLOSSOM.map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} />)}</g>
        <path className="window-frame" d="M168 36H552V226H168ZM296 36V226M424 36V226" />
        <path className="iron" d={`M140 168H580M140 238H580${range(23).map((step) => `M${140 + step * 20} 168V238`).join("")}`} />
        <rect className="slab" x="70" y="236" width="580" height="16" />
        {/* Biển gỗ */}
        <g className="signboard">
          <rect x="52" y="252" width="616" height="140" rx="5" />
          <path className="planks" d="M52 280H668M52 308H668M52 336H668M52 364H668M190 252V280M420 280V308M128 308V336M560 336V364M300 364V392" />
          <text className="sign-cafe" x="92" y="364">Café</text>
          <text className="sign-number" x="424" y="374">448</text>
          <text className="sign-street" x="548" y="374">Tây Sơn</text>
          <g className="sign-cup" transform="translate(150 28) scale(0.86)"><path d="M468 282H532Q532 316 512 322H488Q468 316 468 282Z" /><path className="sign-cup-line" d="M532 290Q552 288 548 302Q544 312 528 310M456 328H546M484 274Q478 268 484 260M502 274Q496 268 502 260M520 274Q514 268 520 260" /></g>
        </g>
        <rect className="canopy" x="78" y="392" width="564" height="26" />
        {/* Biển số nhà */}
        <g className="house-number"><rect x="12" y="400" width="82" height="62" rx="5" /><rect className="line" x="17" y="405" width="72" height="52" rx="3" /><text x="53" y="434">448</text><text className="small" x="53" y="450">TÂY SƠN</text></g>
        <Poster x={122} lines={LEFT_POSTER} />
        <Poster x={538} lines={RIGHT_POSTER} />
        <rect className="door-back" x="184" y="426" width="352" height="274" />
        {/* Bậc gạch hoa và bậc gỗ */}
        <rect className="step" x="104" y="694" width="512" height="26" />
        <path className="step-tiles" d={range(16).map((step) => `M${104 + step * 32} 720L${120 + step * 32} 694L${136 + step * 32} 720`).join("")} />
        <rect className="step-wood" x="276" y="718" width="168" height="18" rx="2" />
        <Plant x={76} y={726} s={0.95} />
        <Plant x={640} y={722} s={1.15} />
        <Plant x={690} y={734} s={0.8} />
      </svg>
      {/* Bấm cửa cũng như bấm nút "Đẩy cửa vào quán", nên bàn phím và trình đọc màn hình chỉ cần nút kia. */}
      <button type="button" className="door" onClick={onEnter} tabIndex={-1} aria-hidden="true">
        <Photo photo={PHOTOS.floorOne} sizes="(max-width: 960px) 48vw, 320px" width={800} loading="eager" fetchPriority="high" alt="" />
        <span className="glass-panel is-left">{isKnown && <em><Icon name={isOpenNow ? "cup" : "moon"} />{isOpenNow ? "Đang mở cửa" : "Đang nghỉ"}<small>{HOURS_LABEL}</small></em>}</span>
        <span className="glass-panel is-right" />
      </button>
      {/* Dây đèn treo trước cửa kính nên nằm trên cùng. */}
      <svg className="facade-lights" viewBox="0 0 720 760" width="720" height="760" aria-hidden="true" focusable="false">
        <path className="wire" d={`M92 418Q${92 + SWAG / 2} ${418 + SAG} ${92 + SWAG} 418Q${92 + SWAG * 1.5} ${418 + SAG} ${92 + SWAG * 2} 418`} />
        <g className="bulbs">{BULBS.map(({ x, y }, index) => <g key={x} style={{ "--i": index }}><circle className="halo" cx={x} cy={y + 12} r="17" /><circle className="bulb" cx={x} cy={y + 11} r="6" /></g>)}</g>
      </svg>
    </div>
  );
}
