// Năm hình vẽ ly nước của bảng menu ở website cũ (legacy/web/src/components/Illustrations.jsx), nay treo trên bảng phấn.
const Drawing = ({ children }) => <svg className="chalk-drawing" viewBox="0 0 200 160" aria-hidden="true" focusable="false">{children}</svg>;

const Steam = ({ x, y, h = 34 }) => (
  <g className="chalk-steam" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round">
    <path d={`M${x - 12} ${y} c-6 -${h / 3} 6 -${h / 2} 0 -${h}`} />
    <path d={`M${x} ${y - 4} c-6 -${h / 3} 6 -${h / 2} 0 -${h}`} />
    <path d={`M${x + 12} ${y} c-6 -${h / 3} 6 -${h / 2} 0 -${h}`} />
  </g>
);

const Coffee = () => (
  <Drawing>
    <ellipse cx="100" cy="130" rx="58" ry="12" fill="#fff" stroke="#f3dcc0" strokeWidth="3" />
    <path d="M58 66h84l-8 56a12 12 0 0 1-12 10H78a12 12 0 0 1-12-10z" fill="#fff" />
    <path d="M142 78c22 0 22 30 0 30" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
    <ellipse cx="100" cy="68" rx="42" ry="8" fill="#6b3f22" />
    <path d="M86 68c6-4 22-4 28 0" stroke="#f3dcc0" strokeWidth="3" fill="none" strokeLinecap="round" />
    <rect x="70" y="92" width="60" height="6" rx="3" fill="#1d4fa3" />
    <Steam x={100} y={56} />
  </Drawing>
);

const Juice = () => (
  <Drawing>
    <rect x="114" y="10" width="7" height="80" rx="3" transform="rotate(12 117 50)" fill="#c93a25" />
    <path d="M68 36h64l-7 102a8 8 0 0 1-8 7H83a8 8 0 0 1-8-7z" fill="#eaf6f2" opacity=".9" />
    <path d="M72 56h56l-5 80a6 6 0 0 1-6 6H83a6 6 0 0 1-6-6z" fill="#f0773a" />
    <path d="M72 56h56l-1.8 28c-14 9-38-7-52.4 2z" fill="#ffb347" />
    <circle cx="132" cy="40" r="17" fill="#ffcf3a" stroke="#fff" strokeWidth="3" />
    <path d="M132 25v30M117 40h30M121 29l22 22M143 29l-22 22" stroke="#fff" strokeWidth="1.6" opacity=".8" />
    <rect x="72" y="60" width="8" height="70" rx="4" fill="#fff" opacity=".35" />
  </Drawing>
);

const Smoothie = () => (
  <Drawing>
    <rect x="92" y="6" width="8" height="70" rx="4" transform="rotate(-10 96 40)" fill="#1d4fa3" />
    <path d="M66 44h68v88a12 12 0 0 1-12 12H78a12 12 0 0 1-12-12z" fill="#ff8fb1" />
    <path d="M66 44h68v18c-12 6-22-4-34 2s-22-4-34 2z" fill="#ffd1e0" />
    <rect x="62" y="34" width="76" height="14" rx="5" fill="#eaf6f2" />
    <path d="M78 98c10 8 34 8 44 0" stroke="#fff" strokeWidth="3" fill="none" opacity=".5" />
    <path d="M132 44c4-14 16-18 24-14-2 10-12 18-24 14z" fill="#e23b4a" />
    <path d="M146 30c2-4 6-6 10-6" stroke="#7fc79a" strokeWidth="3" fill="none" strokeLinecap="round" />
  </Drawing>
);

const Tea = () => (
  <Drawing>
    <path d="M58 58h84l-10 74a10 10 0 0 1-10 9H78a10 10 0 0 1-10-9z" fill="#eaf6f2" opacity=".9" />
    <path d="M62 74h76l-8 56a8 8 0 0 1-8 7H78a8 8 0 0 1-8-7z" fill="#e7a23a" />
    <path d="M78 96c8-10 22-10 28 0-8 8-20 8-28 0z" fill="#ffb07a" stroke="#fff" strokeWidth="2" />
    <circle cx="112" cy="112" r="11" fill="#ffd25a" stroke="#fff" strokeWidth="2.5" />
    <path d="M122 20c-6 20-4 40 2 60" stroke="#8fb84a" strokeWidth="5" fill="none" strokeLinecap="round" />
    <Steam x={92} y={50} h={28} />
  </Drawing>
);

const Yogurt = () => (
  <Drawing>
    <path d="M46 78h108a54 54 0 0 1-108 0z" fill="#fff" />
    <path d="M50 78c10-26 90-26 100 0z" fill="#fffaf0" />
    <path d="M56 78h88" stroke="#1d4fa3" strokeWidth="5" />
    <g fill="#3b3a36">{[[80, 66], [94, 60], [108, 64], [120, 70], [88, 72], [104, 72]].map(([x, y], index) => <ellipse key={x} cx={x} cy={y} rx="4" ry="2.2" transform={`rotate(${index * 30} ${x} ${y})`} />)}</g>
    <path d="M132 40l10 28" stroke="#b98350" strokeWidth="6" strokeLinecap="round" />
    <ellipse cx="129" cy="36" rx="9" ry="6" fill="#b98350" transform="rotate(20 129 36)" />
  </Drawing>
);

const DRAWINGS = { coffee: Coffee, juice: Juice, smoothie: Smoothie, tea: Tea, yogurt: Yogurt };

export default function ChalkDrawing({ category }) {
  const Shape = DRAWINGS[category];
  return Shape ? <Shape /> : null;
}
