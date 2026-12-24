import { ThingArt } from "./Toon.jsx";

// Năm chiếc ly trên kệ, mỗi nhóm món một kiểu, vẽ trong khung 200 × 230, đáy đặt ở y = 226. "body" là lòng ly, "level" là mặt nước.
// Nét trắng như chữ men trên biển số nhà. Nước bên trong theo món gợi ý của ngày: màu, lớp kem và loại quả lấy từ DRINKS ở Toon.jsx.
const Ice = ({ x, y, turn = 0, wait = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`}><rect className="ice float" style={{ "--wait": wait }} x="-12" y="-12" width="24" height="24" rx="6" /></g>
);
const Fruit = ({ name, x, y, size = 1.6, turn = 0, wait = 0, still = false }) => (
  <g transform={`translate(${x} ${y})`}><g className={still ? "fruit" : "fruit float"} style={{ "--wait": wait }}><ThingArt name={name} transform={`rotate(${turn}) scale(${size})`} /></g></g>
);

const SHAPES = {
  coffee: {
    body: "M50 122H150L142 216Q141 226 131 226H69Q59 226 58 216Z",
    level: 154,
    inside: () => <><Ice x={82} y={166} turn={-12} /><Ice x={117} y={171} turn={16} wait={1.6} /></>,
    front: () => (
      <>
        <path className="drip" d="M100 118Q106 127 100 131Q94 127 100 118Z" />
        <path className="metal" d="M66 58H134L130 104H70Z" />
        <path className="metal" d="M58 58Q58 48 68 48H132Q142 48 142 58Z" />
        <circle className="metal" cx="100" cy="39" r="8" />
        <rect className="metal" x="38" y="104" width="124" height="13" rx="6.5" />
        <path className="glint" d="M78 68L80 94M66 136L71 204" />
      </>
    ),
  },
  juice: {
    body: "M56 62H144L134 214Q133 226 121 226H79Q67 226 66 214Z",
    level: 92,
    back: () => <path className="straw" d="M104 150L132 14L158 8" />,
    inside: () => (
      <>
        <Ice x={84} y={108} turn={-14} /><Ice x={116} y={114} turn={12} wait={1.4} />
        <circle className="bubble" cx="88" cy="204" r="4" /><circle className="bubble" style={{ "--wait": 1.7 }} cx="113" cy="198" r="5" /><circle className="bubble" style={{ "--wait": 3.1 }} cx="100" cy="210" r="3" />
      </>
    ),
    front: ({ fruit }) => <><path className="glint" d="M127 84L120 196" /><Fruit name={fruit} x={58} y={64} size={2} still /></>,
  },
  smoothie: {
    body: "M52 84H148C148 134 132 152 122 184H78C68 152 52 134 52 84Z",
    level: 90,
    back: () => <path className="straw" d="M112 120L124 14" />,
    inside: ({ fruit }) => <><path className="ribbon" d="M44 112Q70 98 100 112T156 112M58 166Q80 156 100 166T142 166" /><Fruit name={fruit} x={100} y={138} size={1.55} /></>,
    front: () => (
      <>
        <path className="cream" d="M50 86Q42 66 62 62Q58 42 80 44Q86 24 106 30Q126 26 128 46Q148 44 146 64Q160 70 150 86Z" />
        <circle className="cherry" cx="98" cy="24" r="9" />
        <path className="metal" d="M92 184H108V206H92ZM66 216Q66 206 78 206H122Q134 206 134 216V222Q134 226 130 226H70Q66 226 66 222Z" />
        <path className="glint" d="M68 102Q72 128 84 152" />
      </>
    ),
  },
  tea: {
    body: "M96 98C136 98 158 126 158 164C158 194 140 214 122 226H70C52 214 34 194 34 164C34 126 56 98 96 98Z",
    level: 134,
    back: () => <path className="pipe" d="M150 178C176 170 164 128 188 116M40 134C2 122 4 194 46 196" />,
    inside: ({ fruit, kind }) => (
      <>
        <Fruit name={fruit} x={82} y={178} size={1.7} turn={-10} />
        {kind === "mug" ? <Fruit name="leaf" x={124} y={162} size={0.95} turn={24} wait={1.8} /> : <Ice x={122} y={152} turn={14} wait={1.8} />}
      </>
    ),
    front: ({ kind }) => (
      <>
        <path className="metal" d="M62 100Q66 80 96 80Q126 80 130 100Q113 106 96 106Q79 106 62 100Z" />
        <circle className="metal" cx="96" cy="71" r="9" />
        {kind === "mug" && <><path className="steam" d="M84 50Q76 40 84 30T84 10" /><path className="steam" style={{ "--wait": 1.4 }} d="M110 50Q102 40 110 30T110 10" /></>}
        <path className="glint" d="M54 146Q46 172 62 196" />
      </>
    ),
  },
  yogurt: {
    body: "M24 128H176C176 180 148 214 122 218H78C52 214 24 180 24 128Z",
    level: 146,
    back: () => <path className="spoon" d="M118 160L158 38M158 38Q148 14 166 10Q182 12 174 40Q170 52 162 50Q156 48 158 38Z" />,
    inside: () => <path className="ribbon" d="M30 178Q58 166 84 178T138 178T184 178M58 202Q80 193 100 202T146 202" />,
    front: ({ fruit, bare }) => (
      <>
        {!bare && <><Fruit name={fruit} x={58} y={106} size={1.35} turn={-22} still /><Fruit name={fruit} x={96} y={98} size={1.75} still /></>}
        <path className="metal" d="M18 120H182Q188 120 188 126T182 132H18Q12 132 12 126T18 120Z" />
        <path className="metal" d="M70 218H130V222Q130 226 126 226H74Q70 226 70 222Z" />
        <path className="glint" d="M42 150Q50 184 74 202" />
      </>
    ),
  },
};

// Hạt hướng dương là đồ nhâm nhi, không phải nước: cùng cái bát sữa chua, nhưng đựng một vun hạt và không có muỗng.
const SEEDS = [[62, 108, -58], [86, 98, -18], [110, 96, 24], [134, 106, 62], [48, 146, 40], [74, 138, -30], [100, 134, 12], [126, 138, -44], [152, 146, 28], [62, 172, -12], [88, 168, 48], [114, 170, -26], [140, 172, 20], [82, 198, 30], [106, 200, -50], [128, 198, 8]];
const seeds = ([x, y, turn]) => <Fruit key={`${x}-${y}`} name="seed" x={x} y={y} size={1.25} turn={turn} still />;
SHAPES.snack = {
  ...SHAPES.yogurt,
  dry: true,
  back: () => SEEDS.slice(0, 4).map(seeds),
  inside: () => SEEDS.slice(4).map(seeds),
  front: ({ fruit }) => <><Fruit name={fruit} x={98} y={92} size={1.6} still />{SHAPES.yogurt.front({ bare: true })}</>,
};

/** Mặt nước gợn: một nhịp sóng dài 100, vẽ thừa hai bên để trôi ngang mà không lộ mép. */
const wave = (y, height) => `M-100 ${y}${`q25 ${-height} 50 0t50 0`.repeat(4)}V250H-100Z`;

/** Ly vẽ tay đựng món gợi ý hôm nay. Nước dâng lên khi kệ vào màn hình, rê chuột thì mặt nước nghiêng nhẹ (styles/home.css). */
export default function Vessel({ kind, drink }) {
  const shape = drink.kind === "bowl" ? SHAPES.snack : SHAPES[kind] ?? SHAPES.juice;
  const { level } = shape;
  const id = `ly-${kind}`;
  return (
    <svg className={`vessel is-${kind}`} style={{ "--drink": drink.c }} viewBox="0 0 200 230" width="200" height="230" aria-hidden="true" focusable="false">
      <defs><clipPath id={id}><path d={shape.body} /></clipPath></defs>
      {shape.back?.(drink)}
      <path className="glass" d={shape.body} />
      <g clipPath={`url(#${id})`}>
        <g className="pour">
          <g className="tilt">
            {!shape.dry && <><path className="wave is-back" d={wave(level - 4, 7)} /><path className="wave" d={wave(level, 6)} /></>}
            {drink.c2 && <path className="layer" style={{ fill: drink.c2 }} d={wave(level + 38, 5)} />}
            {drink.foam && <path className="layer" style={{ fill: drink.foam }} d={`M-100 ${level - 8}H300V${level + 14}q-25 8 -50 0t-50 0t-50 0t-50 0t-50 0t-50 0t-50 0t-50 0Z`} />}
            {shape.inside(drink)}
          </g>
        </g>
      </g>
      <path className="rim" d={shape.body} />
      {shape.front(drink)}
    </svg>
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
