const PATHS = {
  home: <><path d="m3 10.5 9-7 9 7" /><path d="M5 9v11h14V9M9.5 20v-6h5v6" /></>,
  stairs: <path d="M3.5 20h4.5v-4.5h4.5V11H17V6.5h3.5" />,
  door: <><path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3.5 21h17" /><path d="M14.5 12v1.5" /></>,
  cup: <><path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z" /><path d="M17 9.5h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2m4-2v2" /></>,
  shop: <><path d="M4 8h16l-1 12H5L4 8Z" /><path d="M9 8a3 3 0 0 1 6 0" /></>,
  bag: <><path d="M5 8h14l1 12H4L5 8Z" /><path d="M9 10V7a3 3 0 0 1 6 0v3" /></>,
  pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  signal: <path d="M3 9.5a13 13 0 0 1 18 0M6.2 13a8.4 8.4 0 0 1 11.6 0M9.3 16.3a4 4 0 0 1 5.4 0M12 19.6v.01" />,
  plug: <path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4" />,
  bike: <><circle cx="6" cy="16.5" r="3" /><circle cx="18" cy="16.5" r="3" /><path d="M9 16.5h6l2-7h-3M6 13.5l3-3h5M16.5 9.5H19" /></>,
  car: <path d="M4 16v-3.5L6 7h12l2 5.5V16zM4 12.5h16M6 16v2.5M18 16v2.5M7.5 14.3v.01M16.5 14.3v.01" />,
  user: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20.5c.7-3.6 3.2-5.5 7-5.5s6.3 1.9 7 5.5" /></>,
  chat: <><path d="M4 5h16v11H10l-5 4v-4H4z" /><path d="M8 9h8M8 12h5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2.5" /><path d="M7.5 3v4m9-4v4M3 10h18" /></>,
  orders: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9.5 8h5M9.5 12h5" /></>,
  payroll: <><rect x="3" y="5" width="18" height="15" rx="2.5" /><path d="M3 10h18m-14 5h4" /></>,
  revenue: <><path d="M4 19V5m0 14h17" /><path d="m7.5 14.5 4-4 3 2.5 6-7" /></>,
  staff: <><circle cx="9" cy="8" r="3" /><path d="M3 20c.5-3.5 2.5-5 6-5s5.5 1.5 6 5M16 5a3 3 0 0 1 0 6m2 3.4c1.9.8 2.8 2.6 3 5" /></>,
  analytics: <path d="M4 20V11h4v9M10 20V5h4v15M16 20v-8h4v8" />,
  health: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  feedback: <><path d="M12 20s-7.5-4.3-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10c0 5.7-7.5 10-7.5 10Z" /></>,
  like: <path d="M7 11v9H4v-9zM7 11l4-8c1.8 0 2.6 1.2 2.3 3l-.6 3H19a2 2 0 0 1 2 2.3l-1.2 7a2 2 0 0 1-2 1.7H7" />,
  posts: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13 7 4 4" /></>,
  review: <><path d="M5 3h14v18H5z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.2 2" /></>,
  metrics: <><path d="M4 20V4m0 16h16" /><path d="M8 16v-4m4 4V8m4 8v-6" /></>,
  more: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" /></>,
  eyeOff: <><path d="M9.5 6A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.8 3.5M6 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4-.9" /><path d="M10 10.2a2.8 2.8 0 0 0 3.9 3.9M4 4l16 16" /></>,
  walk: <><circle cx="13" cy="4.5" r="1.8" /><path d="m9 21 2.5-6L9 12.5l1-5 3.5 1L15 11l3 1.5M11.5 15l3 2 1 4M10 7.5 7 9.5V13" /></>,
  robot: <><rect x="5" y="8" width="14" height="10" rx="3" /><path d="M12 8V4.5M9.5 12.5v1m5-1v1M2.5 12v3m19-3v3M8.5 21h7" /><circle cx="12" cy="3.6" r=".9" /></>,
  sofa: <><path d="M6 11V8.5A2.5 2.5 0 0 1 8.5 6h7A2.5 2.5 0 0 1 18 8.5V11" /><path d="M3.5 12.5a2 2 0 0 1 4 0V14h9v-1.5a2 2 0 0 1 4 0V18h-17zM5.5 18v2m13-2v2" /></>,
  send: <path d="M4 12 20 4l-5 16-3.5-6.5z" />,
  turn: <><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 3.5V8h-4.5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  phone: <path d="M6.5 3.5 9 4l1 4-2 1.5a12 12 0 0 0 6.5 6.5L16 14l4 1 .5 2.5c0 1.5-1.2 3-3 3C10 20.5 3.5 14 3.5 6.5c0-1.8 1.5-3 3-3Z" />,
  external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v6H4V6h6" /></>,
  logout: <><path d="M14 4H5v16h9" /><path d="M10 12h11m-4-4 4 4-4 4" /></>,
  top: <path d="M5 4h14M12 20V9m-5 5 5-5 5 5" />,
  floors: <path d="m12 3 9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5" />,
  cube: <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" />,
  wall: <path d="M3 5h18v14H3zM3 9.7h18M3 14.3h18M9 5v4.7M15 9.7v4.6M9 14.3V19" />,
  up: <path d="M12 19V5m-6 6 6-6 6 6" />,
  down: <path d="M12 5v14m-6-6 6 6 6-6" />,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 21h4" /></>,
  mute: <><path d="M8 6.5A6 6 0 0 1 18 11v4M6 11v5l-1.5 2H16M10 21h4M4 4l16 16" /></>,
  pause: <path d="M9 5v14M15 5v14" />,
  play: <path d="M8 5v14l11-7z" />,
  sunrise: <><path d="M7 17a5 5 0 0 1 10 0M2.5 17h19M12 4v4m0-4L9.5 6.5M12 4l2.5 2.5M4.8 10l1.7 1.6M19.2 10l-1.7 1.6M7 21h10" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" /></>,
  moon: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" />,
  cash: <><rect x="3" y="6" width="18" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.6" /><path d="M6.5 9.5v.01m11 4.99v.01" /></>,
  transfer: <><path d="M4 9h15m-4-4 4 4-4 4" /><path d="M20 16H8m3-3-3 3 3 3" /></>,
  qr: <><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" /><path d="M14 14h2v2m4-2v3m-6 3h3m3 0v.01M17 17h.01" /></>,
  print: <><path d="M7 9V3h10v6" /><path d="M7 17H4v-8h16v8h-3" /><path d="M7 14h10v7H7z" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3m-4 4v2" /></>,
  expand: <path d="M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5" />,
  shrink: <path d="M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5" />,
  receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M12 8v6m-3-3h6" /></>,
  seat: <><path d="M6 12V5h12v7M4 12h16v4H4zM6 16v4m12-4v4" /></>,
  sliders: <><path d="M4 7h9m4 0h3M4 17h3m4 0h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  database: <><ellipse cx="12" cy="5.5" rx="7.5" ry="2.5" /><path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5" /></>,
  arrowRight: <path d="M4 12h15m-5-5 5 5-5 5" />,
};

/** Biểu tượng nét mảnh dùng chung cho cả website. */
export default function Icon({ name, className = "" }) {
  return (
    <svg
      aria-hidden="true"
      className={`icon ${className}`.trim()}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}
