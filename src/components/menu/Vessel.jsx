import { useState } from "react";
import { StockPhoto } from "../common/StockPhoto.jsx";

// Năm chiếc ly trên kệ, mỗi nhóm món một kiểu. "body" là phần chứa ảnh, "box" là khung bao quanh phần đó (x, y, rộng, cao), vẽ trong khung 200 × 230, đáy đặt ở y = 226.
// "back" nằm sau ly, "front" nằm trước. Nét trắng như chữ men trên biển số nhà.
const SHAPES = {
  coffee: {
    box: [50, 122, 100, 104],
    body: "M50 122H150L142 216Q141 226 131 226H69Q59 226 58 216Z",
    front: (
      <>
        <path className="metal" d="M66 58H134L130 104H70Z" />
        <path className="metal" d="M58 58Q58 48 68 48H132Q142 48 142 58Z" />
        <circle className="metal" cx="100" cy="39" r="8" />
        <rect className="metal" x="38" y="104" width="124" height="13" rx="6.5" />
        <path className="glint" d="M78 68L80 94M66 136L71 204" />
      </>
    ),
  },
  juice: {
    box: [56, 62, 88, 164],
    body: "M56 62H144L134 214Q133 226 121 226H79Q67 226 66 214Z",
    back: <path className="straw" d="M104 150L132 14L158 8" />,
    front: (
      <>
        <g className="slice"><circle cx="58" cy="60" r="27" /><circle className="slice-flesh" cx="58" cy="60" r="20" /><path d="M58 40V80M38 60H78M44 46L72 74M72 46L44 74" /></g>
        <path className="glint" d="M127 84L120 196" />
      </>
    ),
  },
  smoothie: {
    box: [52, 84, 96, 100],
    body: "M52 84H148C148 134 132 152 122 184H78C68 152 52 134 52 84Z",
    back: <path className="straw" d="M112 120L124 14" />,
    front: (
      <>
        <path className="cream" d="M50 86Q42 66 62 62Q58 42 80 44Q86 24 106 30Q126 26 128 46Q148 44 146 64Q160 70 150 86Z" />
        <circle className="cherry" cx="98" cy="24" r="9" />
        <path className="metal" d="M92 184H108V206H92ZM66 216Q66 206 78 206H122Q134 206 134 216V222Q134 226 130 226H70Q66 226 66 222Z" />
        <path className="glint" d="M68 102Q72 128 84 152" />
      </>
    ),
  },
  tea: {
    box: [34, 98, 124, 128],
    body: "M96 98C136 98 158 126 158 164C158 194 140 214 122 226H70C52 214 34 194 34 164C34 126 56 98 96 98Z",
    back: <path className="pipe" d="M150 178C176 170 164 128 188 116M40 134C2 122 4 194 46 196" />,
    front: (
      <>
        <path className="metal" d="M62 100Q66 80 96 80Q126 80 130 100Q113 106 96 106Q79 106 62 100Z" />
        <circle className="metal" cx="96" cy="71" r="9" />
        <path className="steam" d="M84 50Q76 40 84 30T84 10M110 50Q102 40 110 30T110 10" />
        <path className="glint" d="M54 146Q46 172 62 196" />
      </>
    ),
  },
  yogurt: {
    box: [24, 128, 152, 90],
    body: "M24 128H176C176 180 148 214 122 218H78C52 214 24 180 24 128Z",
    back: <path className="spoon" d="M118 160L158 38M158 38Q148 14 166 10Q182 12 174 40Q170 52 162 50Q156 48 158 38Z" />,
    front: (
      <>
        <path className="metal" d="M18 120H182Q188 120 188 126T182 132H18Q12 132 12 126T18 120Z" />
        <path className="metal" d="M70 218H130V222Q130 226 126 226H74Q70 226 70 222Z" />
        <path className="glint" d="M42 150Q50 184 74 202" />
      </>
    ),
  },
};

/** Ly vẽ tay có ảnh thật nằm bên trong. Rê chuột vào thì rót sang ảnh kế trong bộ. */
export default function Vessel({ kind, photos, start = 0, turn = 0 }) {
  const shape = SHAPES[kind] ?? SHAPES.juice;
  const id = `ly-${kind}`;
  const [poured, setPoured] = useState(0); // lượt rót gần nhất đã xong
  const [x, y, width, height] = shape.box;
  const place = { left: `${x / 2}%`, top: `${y / 2.3}%`, width: `${width / 2}%`, height: `${height / 2.3}%` };
  const at = (step) => photos[(start + step) % photos.length];
  return (
    <span className={`vessel is-${kind}`} aria-hidden="true">
      <svg className="vessel-back" viewBox="0 0 200 230" width="200" height="230" focusable="false">
        <defs><clipPath id={id} clipPathUnits="objectBoundingBox"><path transform={`scale(${1 / 200} ${1 / 230})`} d={shape.body} /></clipPath></defs>
        {shape.back}
      </svg>
      <span className="vessel-fill" style={{ clipPath: `url(#${id})` }}>
        <StockPhoto name={at(poured)} sizes="220px" alt="" style={place} />
        {turn !== poured && <StockPhoto key={turn} className="is-pouring" name={at(turn)} sizes="220px" alt="" loading="eager" style={place} onAnimationEnd={() => setPoured(turn)} />}
      </span>
      <svg className="vessel-front" viewBox="0 0 200 230" width="200" height="230" focusable="false">
        <path className="rim" d={shape.body} />
        {shape.front}
      </svg>
    </span>
  );
}

/** Con lật đật đỏ ở kệ quầy bar tầng 1. */
export function Doll() {
  return (
    <svg className="doll" viewBox="0 0 200 230" width="200" height="230" aria-hidden="true" focusable="false">
      <g>
        <circle className="doll-red" cx="100" cy="162" r="64" />
        <path className="doll-shine" d="M54 144Q62 116 86 108" />
        <circle className="doll-white" cx="42" cy="116" r="15" /><circle className="doll-white" cx="158" cy="116" r="15" />
        <circle className="doll-white" cx="100" cy="74" r="47" />
        <circle className="doll-skin" cx="100" cy="78" r="35" />
        <path className="doll-hair" d="M66 72Q70 44 100 44Q130 44 134 72Q120 58 104 60Q98 52 92 60Q78 58 66 72Z" />
        <circle className="doll-ink" cx="87" cy="80" r="4.6" /><circle className="doll-ink" cx="113" cy="80" r="4.6" />
        <circle className="doll-cheek" cx="78" cy="91" r="5.5" /><circle className="doll-cheek" cx="122" cy="91" r="5.5" />
        <path className="doll-mouth" d="M93 95Q100 102 107 95" />
        <g className="doll-plate"><rect x="66" y="146" width="68" height="36" rx="8" /><rect className="doll-line" x="70.5" y="150.5" width="59" height="27" rx="5" /><text x="100" y="172.5">448</text></g>
      </g>
    </svg>
  );
}

/** Con lật đật nhỏ, chỉ có thân và mặt, dùng làm dấu chỉ chỗ. */
export function DollMark() {
  return (
    <svg className="doll-mark" viewBox="30 22 140 208" width="30" height="44" aria-hidden="true" focusable="false">
      <circle className="doll-red" cx="100" cy="162" r="64" />
      <circle className="doll-white" cx="100" cy="74" r="49" />
      <circle className="doll-skin" cx="100" cy="78" r="35" />
      <path className="doll-hair" d="M66 72Q70 44 100 44Q130 44 134 72Q120 58 104 60Q98 52 92 60Q78 58 66 72Z" />
      <circle className="doll-ink" cx="87" cy="81" r="6" /><circle className="doll-ink" cx="113" cy="81" r="6" />
    </svg>
  );
}
