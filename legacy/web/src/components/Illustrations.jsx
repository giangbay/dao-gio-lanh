// Hình minh hoạ tự vẽ (SVG) theo màu của quán: tường vàng, cửa chớp xanh, biển số xanh lam, ghế nhựa đỏ.
// Chỉ là minh hoạ, không phải ảnh thật của quán. Chuyển động bằng CSS (styles.css, mục "minh hoạ"),
// tự tắt khi người xem bật giảm chuyển động.
const C = { green: '#1f4a3f', greenDk: '#163830', wall: '#eec55c', wallDk: '#d9a93a', plate: '#1f4e99', red: '#c93a25', paper: '#faefc8', board: '#213a32', chalk: '#f4f1e6', gold: '#f5d36b', wood: '#9a6a43', woodDk: '#6f4a2c', coffee: '#6b3f22', cream: '#f3dcc0', glass: '#eaf6f2' };

const Svg = ({ vb = '0 0 200 160', label, className = '', children, ...rest }) => (
  <svg {...rest} className={`illo ${className}`} viewBox={vb} role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'} focusable="false">
    {label ? <title>{label}</title> : null}
    {children}
  </svg>
);

const Steam = ({ x, y, h = 34 }) => (
  <g className="i-steam" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".85">
    <path d={`M${x - 12} ${y} c-6 -${h / 3} 6 -${h / 2} 0 -${h}`} />
    <path d={`M${x} ${y - 4} c-6 -${h / 3} 6 -${h / 2} 0 -${h}`} />
    <path d={`M${x + 12} ${y} c-6 -${h / 3} 6 -${h / 2} 0 -${h}`} />
  </g>
);
const Bubbles = ({ x, y, w, color = '#fff' }) => (
  <g className="i-bubbles" fill={color} opacity=".7">
    {[0, 1, 2, 3].map(i => <circle key={i} cx={x + (i * w) / 4 + 4} cy={y} r={2 + (i % 2)} style={{ animationDelay: `${-i * 0.7}s` }} />)}
  </g>
);

export function CoffeeIllo({ label, ...p }) {
  return (
    <Svg label={label} {...p}>
      <ellipse cx="100" cy="138" rx="64" ry="10" fill="rgba(0,0,0,.12)" />
      <ellipse cx="100" cy="130" rx="58" ry="12" fill="#fff" stroke={C.cream} strokeWidth="3" />
      <path d="M58 66h84l-8 56a12 12 0 0 1-12 10H78a12 12 0 0 1-12-10z" fill="#fff" />
      <path d="M142 78c22 0 22 30 0 30" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
      <ellipse cx="100" cy="68" rx="42" ry="8" fill={C.coffee} />
      <path d="M86 68c6-4 22-4 28 0" stroke={C.cream} strokeWidth="3" fill="none" strokeLinecap="round" />
      <rect x="70" y="92" width="60" height="6" rx="3" fill={C.green} opacity=".9" />
      <Steam x={100} y={56} />
    </Svg>
  );
}

export function JuiceIllo({ label, ...p }) {
  return (
    <Svg label={label} {...p}>
      <defs><linearGradient id="juiceG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffb347" /><stop offset="1" stopColor="#e8552f" /></linearGradient></defs>
      <ellipse cx="100" cy="146" rx="40" ry="7" fill="rgba(0,0,0,.12)" />
      <rect x="114" y="10" width="7" height="80" rx="3" transform="rotate(12 117 50)" fill={C.red} />
      <path d="M68 36h64l-7 102a8 8 0 0 1-8 7H83a8 8 0 0 1-8-7z" fill={C.glass} opacity=".9" />
      <path d="M72 56h56l-5 80a6 6 0 0 1-6 6H83a6 6 0 0 1-6-6z" fill="url(#juiceG)" />
      <Bubbles x={80} y={128} w={40} />
      <circle cx="132" cy="40" r="17" fill="#ffcf3a" stroke="#fff" strokeWidth="3" />
      <path d="M132 25v30M117 40h30M121 29l22 22M143 29l-22 22" stroke="#fff" strokeWidth="1.6" opacity=".8" />
      <rect x="72" y="60" width="8" height="70" rx="4" fill="#fff" opacity=".35" />
    </Svg>
  );
}

export function SmoothieIllo({ label, ...p }) {
  return (
    <Svg label={label} {...p}>
      <ellipse cx="100" cy="146" rx="42" ry="7" fill="rgba(0,0,0,.12)" />
      <rect x="92" y="6" width="8" height="70" rx="4" transform="rotate(-10 96 40)" fill={C.green} />
      <path d="M66 44h68v88a12 12 0 0 1-12 12H78a12 12 0 0 1-12-12z" fill="#ff8fb1" />
      <path d="M66 44h68v18c-12 6-22-4-34 2s-22-4-34 2z" fill="#ffd1e0" />
      <rect x="62" y="34" width="76" height="14" rx="5" fill={C.glass} />
      <path d="M78 98c10 8 34 8 44 0" stroke="#fff" strokeWidth="3" fill="none" opacity=".5" />
      <path d="M132 44c4-14 16-18 24-14-2 10-12 18-24 14z" fill="#e23b4a" />
      <path d="M146 30c2-4 6-6 10-6" stroke={C.green} strokeWidth="3" fill="none" strokeLinecap="round" />
      <g fill="#ffe08a">{[0, 1, 2, 3, 4].map(i => <circle key={i} cx={136 + (i % 3) * 5} cy={38 + Math.floor(i / 3) * 4} r=".9" />)}</g>
      <Bubbles x={78} y={128} w={44} />
    </Svg>
  );
}

export function TeaIllo({ label, ...p }) {
  return (
    <Svg label={label} {...p}>
      <ellipse cx="100" cy="144" rx="50" ry="8" fill="rgba(0,0,0,.12)" />
      <path d="M58 58h84l-10 74a10 10 0 0 1-10 9H78a10 10 0 0 1-10-9z" fill={C.glass} opacity=".9" />
      <path d="M62 74h76l-8 56a8 8 0 0 1-8 7H78a8 8 0 0 1-8-7z" fill="#e7a23a" />
      <path d="M78 96c8-10 22-10 28 0-8 8-20 8-28 0z" fill="#ffb07a" stroke="#fff" strokeWidth="2" />
      <circle cx="112" cy="112" r="11" fill="#ffd25a" stroke="#fff" strokeWidth="2.5" />
      <path d="M122 20c-6 20-4 40 2 60" stroke="#8fb84a" strokeWidth="5" fill="none" strokeLinecap="round" />
      <Steam x={92} y={50} h={28} />
    </Svg>
  );
}

export function YogurtIllo({ label, ...p }) {
  return (
    <Svg label={label} {...p}>
      <ellipse cx="100" cy="142" rx="56" ry="8" fill="rgba(0,0,0,.12)" />
      <path d="M46 78h108a54 54 0 0 1-108 0z" fill="#fff" />
      <path d="M50 78c10-26 90-26 100 0z" fill="#fffaf0" />
      <path d="M56 78h88" stroke={C.green} strokeWidth="5" />
      <g fill="#3b3a36">{[[80, 66], [94, 60], [108, 64], [120, 70], [88, 72], [104, 72]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="4" ry="2.2" transform={`rotate(${i * 30} ${x} ${y})`} />)}</g>
      <path d="M132 40l10 28" stroke={C.wood} strokeWidth="6" strokeLinecap="round" />
      <ellipse cx="129" cy="36" rx="9" ry="6" fill={C.wood} transform="rotate(20 129 36)" />
    </Svg>
  );
}

export const MENU_ILLO = { coffee: CoffeeIllo, juice: JuiceIllo, smoothie: SmoothieIllo, tea: TeaIllo, yogurt: YogurtIllo };

// ---------- không gian ----------
const Lamp = ({ x, len = 34, d = 0 }) => (
  <g className="i-lamp" style={{ transformOrigin: `${x}px 0px`, animationDelay: `${d}s` }}>
    <line x1={x} y1="0" x2={x} y2={len} stroke="#2b2b2b" strokeWidth="2" />
    <path d={`M${x - 14} ${len + 14}q14 -22 28 0z`} fill={C.green} />
    <circle className="i-glow" cx={x} cy={len + 16} r="5" fill="#ffe7a1" />
  </g>
);
const Stool = ({ x, y }) => (
  <g>
    <rect x={x - 14} y={y} width="28" height="6" rx="3" fill={C.red} />
    <path d={`M${x - 11} ${y + 6}l-4 26M${x + 11} ${y + 6}l4 26M${x - 8} ${y + 20}h16`} stroke={C.red} strokeWidth="4" strokeLinecap="round" />
  </g>
);

export function BarIllo({ label, ...p }) {
  return (
    <Svg vb="0 0 320 220" label={label} {...p}>
      <rect width="320" height="220" fill="#f6e2a6" />
      <rect y="150" width="320" height="70" fill="#d8b46a" />
      <rect x="20" y="40" width="120" height="70" rx="6" fill={C.board} />
      <g stroke={C.chalk} strokeWidth="3" strokeLinecap="round" opacity=".85"><path d="M34 58h50M34 72h70M34 86h40M34 100h60" /></g>
      <text x="112" y="60" fill={C.gold} fontSize="14" fontFamily="Mali, sans-serif">448</text>
      <Lamp x={190} d={0} /><Lamp x={240} len={28} d={-1.2} /><Lamp x={290} d={-0.6} />
      <rect x="160" y="92" width="52" height="40" rx="6" fill="#c9ced1" /><rect x="168" y="100" width="36" height="12" rx="3" fill="#7d868b" />
      <rect x="176" y="118" width="8" height="10" fill="#555" /><rect x="190" y="118" width="8" height="10" fill="#555" />
      <path d="M10 132h300v22H10z" fill={C.wood} /><path d="M10 132h300v6H10z" fill={C.woodDk} />
      <rect x="10" y="154" width="300" height="20" fill={C.woodDk} opacity=".5" />
      <Stool x={60} y={174} /><Stool x={120} y={174} /><Stool x={180} y={174} /><Stool x={240} y={174} />
      <g transform="translate(232 114)"><rect width="16" height="18" rx="3" fill="#fff" /><Steam x={8} y={-2} h={16} /></g>
    </Svg>
  );
}

export function SofaIllo({ label, ...p }) {
  return (
    <Svg vb="0 0 320 220" label={label} {...p}>
      <rect width="320" height="220" fill="#f3e7c6" />
      <rect y="160" width="320" height="60" fill="#caa56a" />
      <rect x="196" y="26" width="96" height="84" rx="4" fill="#bfe3f0" stroke="#fff" strokeWidth="6" />
      <path d="M244 26v84M196 68h96" stroke="#fff" strokeWidth="4" />
      <circle className="i-sun" cx="272" cy="46" r="9" fill="#ffe38a" />
      <g className="i-leaf" style={{ transformOrigin: '40px 150px' }}>
        <path d="M40 150c-20-30-14-60 0-80 14 20 20 50 0 80z" fill="#4f9a62" />
        <path d="M40 150c-30-14-36-40-30-56 22 6 32 30 30 56zM40 150c30-14 36-40 30-56-22 6-32 30-30 56z" fill="#3f8552" />
      </g>
      <path d="M26 150h28l-4 26H30z" fill={C.red} />
      <rect x="70" y="112" width="150" height="44" rx="14" fill={C.green} />
      <rect x="62" y="100" width="20" height="62" rx="10" fill={C.greenDk} /><rect x="208" y="100" width="20" height="62" rx="10" fill={C.greenDk} />
      <rect x="84" y="88" width="122" height="36" rx="12" fill="#2b6a58" />
      <rect x="92" y="94" width="26" height="22" rx="6" fill={C.wall} /><rect x="172" y="94" width="26" height="22" rx="6" fill="#f08a6c" />
      <rect x="40" y="168" width="240" height="10" rx="4" fill={C.wood} />
      <path d="M60 178v30M260 178v30" stroke={C.woodDk} strokeWidth="6" />
      <g transform="translate(120 152)"><rect width="14" height="16" rx="3" fill="#fff" /><rect x="30" width="14" height="16" rx="3" fill="#ff8fb1" /><rect x="60" y="-2" width="12" height="18" rx="3" fill="#ffb347" /></g>
    </Svg>
  );
}

export function BalconyIllo({ label, ...p }) {
  return (
    <Svg vb="0 0 320 220" label={label} {...p}>
      <rect width="320" height="220" fill="#bfe3f0" />
      <circle className="i-sun" cx="262" cy="40" r="16" fill="#ffe38a" />
      <g className="i-cloud"><ellipse cx="80" cy="40" rx="26" ry="10" fill="#fff" /><ellipse cx="98" cy="34" rx="16" ry="10" fill="#fff" /></g>
      <rect x="0" y="96" width="70" height="80" fill="#e6c36a" /><rect x="250" y="84" width="70" height="92" fill="#d98a6a" />
      <g fill="#f3e7c6">{[0, 1].map(i => <rect key={i} x={12 + i * 28} y="110" width="16" height="20" />)}{[0, 1].map(i => <rect key={i} x={262 + i * 28} y="98" width="16" height="22" />)}</g>
      <rect y="170" width="320" height="50" fill="#7c8a8f" /><path d="M0 194h320" stroke="#fff" strokeWidth="3" strokeDasharray="18 14" opacity=".8" />
      <g className="i-scooter">
        <rect x="0" y="166" width="34" height="10" rx="5" fill={C.red} /><circle cx="6" cy="180" r="6" fill="#2b2b2b" /><circle cx="30" cy="180" r="6" fill="#2b2b2b" />
        <rect x="12" y="150" width="10" height="16" rx="4" fill={C.plate} /><circle cx="17" cy="146" r="6" fill="#f4c542" />
      </g>
      <rect x="0" y="0" width="320" height="220" fill="none" stroke="#fff" strokeWidth="14" />
      <path d="M160 0v150" stroke="#fff" strokeWidth="8" />
      <rect x="10" y="140" width="300" height="12" rx="3" fill={C.wood} />
      <path d="M20 152v58M300 152v58" stroke={C.woodDk} strokeWidth="6" />
      <g transform="translate(96 122)"><rect width="16" height="18" rx="3" fill="#fff" /><Steam x={8} y={-2} h={16} /></g>
      <g transform="translate(200 122)"><rect width="14" height="18" rx="3" fill="#ff8fb1" /></g>
    </Svg>
  );
}

export const FLOOR_ILLO = { 'tang-1': BarIllo, 'tang-2': SofaIllo, 'ban-cong': BalconyIllo };

// ---------- ảnh bìa bài viết (khi bài không có ảnh) ----------
export function HouseIllo({ label, ...p }) {
  return (
    <Svg vb="0 0 320 180" label={label} {...p}>
      <rect width="320" height="180" fill={C.wall} />
      <rect x="110" y="18" width="100" height="44" rx="6" fill={C.plate} stroke="#fff" strokeWidth="4" />
      <text x="160" y="52" textAnchor="middle" fill="#fff" fontSize="30" fontWeight="900" fontFamily="Be Vietnam Pro, sans-serif">448</text>
      {[60, 200].map(x => <rect key={x} x={x} y="78" width="60" height="102" rx="4" fill={C.green} />)}
      {[60, 200].map(x => <path key={x} d={`M${x + 6} ${90}h48M${x + 6} ${104}h48M${x + 6} ${118}h48M${x + 6} ${132}h48M${x + 6} ${146}h48`} stroke={C.greenDk} strokeWidth="4" />)}
      <g className="i-bulbs">{[30, 70, 110, 150, 190, 230, 270, 300].map((x, i) => <circle key={x} cx={x} cy={8 + (i % 2) * 4} r="4" fill="#ffe7a1" style={{ animationDelay: `${-i * 0.4}s` }} />)}</g>
      <g transform="translate(140 130)"><Stool x={20} y={14} /></g>
    </Svg>
  );
}

export function MenuBoardIllo({ label, ...p }) {
  return (
    <Svg vb="0 0 320 180" label={label} {...p}>
      <rect width="320" height="180" fill="#f3e7c6" />
      <rect x="30" y="18" width="170" height="144" rx="10" fill={C.board} stroke={C.wood} strokeWidth="8" />
      <text x="56" y="52" fill={C.chalk} fontSize="22" fontFamily="Mali, sans-serif">Menu</text>
      <g stroke={C.chalk} strokeWidth="3" strokeLinecap="round" opacity=".8"><path d="M56 72h80M56 92h96M56 112h70M56 132h88" /></g>
      <g fill={C.gold} fontSize="13" fontFamily="Mali, sans-serif"><text x="160" y="76">22k</text><text x="160" y="96">35k</text><text x="160" y="116">40k</text></g>
      <g transform="translate(206 40) scale(.6)"><CoffeeInner /></g>
    </Svg>
  );
}
const CoffeeInner = () => (
  <g>
    <path d="M58 66h84l-8 56a12 12 0 0 1-12 10H78a12 12 0 0 1-12-10z" fill="#fff" />
    <path d="M142 78c22 0 22 30 0 30" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
    <ellipse cx="100" cy="68" rx="42" ry="8" fill={C.coffee} />
    <Steam x={100} y={56} />
  </g>
);

export function CupsIllo({ label, ...p }) {
  return (
    <Svg vb="0 0 320 180" label={label} {...p}>
      <rect width="320" height="180" fill="#ffe9b8" />
      <circle cx="270" cy="34" r="60" fill="#ffd77a" opacity=".6" />
      <CoffeeIllo x="0" y="30" width="130" height="104" />
      <JuiceIllo x="100" y="16" width="140" height="112" />
      <TeaIllo x="196" y="34" width="130" height="104" />
    </Svg>
  );
}

export function coverFor(tag) {
  const t = (tag || '').toLowerCase();
  if (t.includes('menu')) return MenuBoardIllo;
  if (t.includes('không gian') || t.includes('quán')) return HouseIllo;
  return CupsIllo;
}
