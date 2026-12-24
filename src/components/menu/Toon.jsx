import { createElement as h } from "react";

// Hình hoạt hoạ 2D cho từng đoạn chữ ở trang món. Mỗi món có một "nhân vật ly" đúng màu nước của món (DRINKS),
// đặt vào cảnh khớp với đoạn chữ (SCENES). Cảnh của từng đoạn ghi ở phần tử thứ ba trong src/data/productGuides.json,
// ví dụ "taste sour sweet": tên cảnh rồi tới các chi tiết. Mọi hình vẽ trong khung 120 × 120.
const INK = "#1a2f5c";
const PLATE = "#2b5cb8";
const BULB = "#ffc94d";
const BLUSH = "#f3a3b4";
const LEAF = "#76a85f";
const NONE = { stroke: "none" };

const p = (d, fill = "none", more) => h("path", { d, fill, ...more });
const c = (cx, cy, r, fill, more) => h("circle", { cx, cy, r, fill, ...more });
const o = (cx, cy, rx, ry, fill, more) => h("ellipse", { cx, cy, rx, ry, fill, ...more });
const b = (x, y, width, height, rx, fill, more) => h("rect", { x, y, width, height, rx, fill, ...more });
/** Đặt một nhóm hình vào chỗ. move là kiểu chuyển động (styles/toon.css), wait là lệch nhịp tính bằng giây. */
function at(x, y, kids, { s = 1, r = 0, move, wait = 0 } = {}) {
  const inside = [].concat(kids).flat(3);
  return h("g", { transform: `translate(${x} ${y})${r ? ` rotate(${r})` : ""}${s === 1 ? "" : ` scale(${s})`}` },
    ...(move ? [h("g", { className: `m-${move}`, style: wait ? { animationDelay: `-${wait}s` } : undefined }, ...inside)] : inside));
}

/* ---------- Mặt cười ---------- */
const MOUTHS = { happy: "M-4 5Q0 10 4 5", sour: "M-3 7Q0 4 3 7", wow: "M-2 7A2 2.6 0 1 0 2 7A2 2.6 0 1 0 -2 7", cold: "M-5 7L-2.5 5L0 7L2.5 5L5 7" };
const face = (y = 0, mood = "happy", gap = 6) => [
  o(-gap - 4.5, y + 5, 2.8, 1.8, BLUSH, NONE), o(gap + 4.5, y + 5, 2.8, 1.8, BLUSH, NONE),
  mood === "sour" ? p(`M${-gap - 2} ${y - 1}L${-gap + 2} ${y + 1}L${-gap - 2} ${y + 3}M${gap + 2} ${y - 1}L${gap - 2} ${y + 1}L${gap + 2} ${y + 3}`) : null,
  ...(mood === "sour" ? [] : [c(-gap, y, 1.9, INK, NONE), c(gap, y, 1.9, INK, NONE)]),
  h("g", { transform: `translate(0 ${y})` }, p(MOUTHS[mood])),
];

/* ---------- Trái cây và nguyên liệu, mỗi hình rộng khoảng 28 ---------- */
const citrus = (rind, flesh) => [c(0, 0, 14, rind), c(0, 0, 10.5, "#fffbe9", NONE), ...[0, 60, 120, 180, 240, 300].map((turn) => p("M0 -1.6L-3.9 -8.2Q0 -10.4 3.9 -8.2Z", flesh, { ...NONE, transform: `rotate(${turn})` }))];
const round = (skin, inside, seed) => [c(0, 0, 14, skin), c(0, 0, 10.5, inside, NONE), ...[0, 72, 144, 216, 288].map((turn) => o(0, -5, 1.3, 2.1, seed, { ...NONE, transform: `rotate(${turn})` }))];
const sprig = (x, y, turn = 0) => p("M0 0Q3 -9 12 -8Q10 1 0 0Z", LEAF, { transform: `translate(${x} ${y}) rotate(${turn})` });
const THINGS = {
  // vị
  sweet: () => [p("M0 -12L11 -6V6L0 12L-11 6V-6Z", "#fff"), p("M-11 -6L0 0L11 -6M0 0V12"), p("M14 -13V-7M11 -10H17", "none", { stroke: BULB })],
  sour: () => citrus("#a9cc52", "#d9e98a"),
  bean: () => [o(0, 0, 9, 13, "#8a5433", { transform: "rotate(32)" }), p("M6 -10Q-5 -3 2 1T-6 10")],
  salt: () => [p("M-7 -5H7L9 13H-9Z", "#eef4fd"), p("M-7 -5Q-7 -14 0 -14Q7 -14 7 -5Z", "#9db8e0"), c(-2.5, -9, 0.7, INK, NONE), c(2.5, -9, 0.7, INK, NONE), c(-3, 6, 1, INK, NONE), c(3, 3, 1, INK, NONE)],
  aroma: () => [p("M-9 11Q-14 4 -9 -2T-9 -13M0 13Q-5 5 0 -2T0 -15M9 11Q4 4 9 -2T9 -13", "none", { stroke: PLATE })],
  milk: () => [p("M0 -14Q11 -1 11 4A11 11 0 0 1 -11 4Q-11 -1 0 -14Z", "#fffaf0"), p("M-5 5Q-4 9 0 10", "none", { stroke: "#d9c9a8" })],
  can: () => [b(-11, -10, 22, 24, 3, "#fff6e0"), b(-11, -2, 22, 9, 0, PLATE), o(0, -10, 11, 3.6, "#e3ebf7"), c(0, 2.5, 2.6, "#fff", NONE)],
  cream: () => [p("M-13 9Q-16 0 -7 -2Q-9 -9 0 -15Q9 -9 7 -2Q16 0 13 9Z", "#fff6e3"), p("M-6 3Q0 6 6 3")],
  leaf: () => [p("M-12 11Q-15 -11 12 -12Q14 13 -12 11Z", "#8fbf73"), p("M-12 11L6 -6")],
  seed: () => [p("M0 -13Q9 -1 5 9Q0 14 -5 9Q-9 -1 0 -13Z", "#4d4b5a"), p("M-1.5 -5Q-3 3 -1.8 8M2 -5Q3.4 3 2 8", "none", { stroke: "#fff", strokeWidth: 1.6 })],
  ice: () => [b(-10, -10, 20, 20, 5, "#cfe7fb", { transform: "rotate(12)" }), p("M-5 -4L-4 3", "none", { stroke: "#fff" })],
  snow: () => [0, 60, 120].map((turn) => p("M0 -13V13M-4 -11L0 -7L4 -11M-4 11L0 7L4 11", "none", { stroke: "#5b9bd9", transform: `rotate(${turn})` })),
  heart: () => [p("M0 12C-20 -2 -11 -15 0 -6C11 -15 20 -2 0 12Z", "#ee6f86")],
  question: () => [p("M-6 -6Q-6 -13 0 -13Q7 -13 7 -6Q7 -1 0 1V5", "none", { strokeWidth: 3.4 }), c(0, 12, 1.7, INK, NONE)],
  coin: () => [c(0, 0, 13, BULB), c(0, 0, 9, "#ffdc85", NONE), c(-1.4, 0.6, 3.4, "none", { strokeWidth: 1.9 }), p("M2 -7V4M-1.4 -5H5M-5 7.4H3", "none", { strokeWidth: 1.9 })],
  bread: () => [p("M-12 -5Q-15 -13 -5 -13H6Q15 -12 12 -4V11H-12Z", "#e9b46c"), p("M-8 -5Q-9 -9 -4 -9H4Q9 -9 8 -4V7H-8Z", "#fbe0ae", NONE)],
  water: () => [p("M0 -14Q11 -1 11 4A11 11 0 0 1 -11 4Q-11 -1 0 -14Z", "#a9d6f7"), p("M-5 5Q-4 9 0 10", "none", { stroke: "#fff" })],
  honey: () => [p("M-11 -5H11V8Q11 14 5 14H-5Q-11 14 -11 8Z", "#ffc24a"), b(-12, -12, 24, 7, 3, "#c98a4b"), p("M-5 1Q0 6 5 1", "none", { stroke: "#fff" })],
  syrup: () => [p("M-4 -16H4V-9Q10 -6 10 1V11Q10 15 6 15H-6Q-10 15 -10 11V1Q-10 -6 -4 -9Z", "#f5905a"), b(-5, -19, 10, 5, 2, PLATE), b(-10, 2, 20, 7, 0, "#fff")],
  // quả và lá
  lime: () => citrus("#a9cc52", "#d9e98a"),
  orange: () => citrus("#ff9d2e", "#ffc268"),
  pomelo: () => citrus("#f3c95a", "#f4968f"),
  passion: () => round("#7a4a86", "#ffcf4a", "#3c2a35"),
  guava: () => round("#a5c96a", "#f6a9a4", "#fff3d9"),
  pineapple: () => [p("M0 -9L-8 -20L-2 -15L0 -23L3 -15L9 -20L1 -9Z", LEAF), o(0, 3, 10, 12.5, "#ffcf45"), p("M-8 -3L5 13M-9 5L0 15M8 -3L-5 13M9 5L0 15M-4 -7L9 7M4 -7L-9 7", "none", { stroke: "#d79a22", strokeWidth: 1.4 })],
  watermelon: () => [p("M-16 -7H16A16 16 0 0 1 -16 -7Z", "#5fa35a"), p("M-12.5 -7H12.5A12.5 12.5 0 0 1 -12.5 -7Z", "#f2646c", NONE), o(-5, -2, 1.1, 1.9, INK, NONE), o(0, 1, 1.1, 1.9, INK, NONE), o(5, -2, 1.1, 1.9, INK, NONE), p("M-16 -7H16")],
  pear: () => [p("M0 -12Q6 -12 6 -4Q13 1 11 8Q8 15 0 14Q-8 15 -11 8Q-13 1 -6 -4Q-6 -12 0 -12Z", "#cfd86e"), p("M0 -12Q0 -16 3 -18"), sprig(1, -13, 10)],
  pomegranate: () => [p("M-4 -13L-7 -19L-1 -16L2 -20L4 -15L8 -17L5 -12Z", "#c9364f"), c(0, 1, 13, "#d8455c"), p("M-3 -5Q9 -6 9 3Q6 10 -2 8Q-7 1 -3 -5Z", "#ffe3d8"), c(0, -1, 1.9, "#a81f3b", NONE), c(4.5, 0.5, 1.9, "#a81f3b", NONE), c(1, 4, 1.9, "#a81f3b", NONE), c(5, 5, 1.7, "#a81f3b", NONE)],
  apple: () => [p("M0 -8Q-14 -14 -13 2Q-11 14 -3 13Q0 11 3 13Q11 14 13 2Q14 -14 0 -8Z", "#e2525a"), p("M0 -8Q0 -13 2 -16"), sprig(1, -11, 5), p("M-8 -4Q-9 0 -8 3", "none", { stroke: "#fff" })],
  avocado: () => [p("M0 -15Q7 -14 8 -5Q14 2 11 9Q7 15 0 15Q-7 15 -11 9Q-14 2 -8 -5Q-7 -14 0 -15Z", "#5c8a45"), p("M0 -11Q4 -10 5 -4Q10 2 8 7Q5 11 0 11Q-5 11 -8 7Q-10 2 -5 -4Q-4 -10 0 -11Z", "#e2eda2", NONE), c(0, 4, 5, "#9a6236")],
  banana: () => [p("M-12 -10Q-9 12 13 9Q12 14 4 15Q-14 14 -16 -8Z", "#ffd64a"), p("M-16 -8L-14 -13L-11 -12L-12 -10Z", "#8a6a2a")],
  strawberry: () => [p("M0 15Q-14 5 -12 -5Q-9 -11 0 -8Q9 -11 12 -5Q14 5 0 15Z", "#ec4f64"), p("M-8 -9L-3 -13L0 -9L3 -13L8 -9L3 -6H-3Z", LEAF), ...[[-5, 0], [5, 0], [0, 4], [-3, 8], [4, 7]].map(([x, y]) => o(x, y, 0.9, 1.5, "#ffe08a", NONE))],
  blueberry: () => [c(-6, 4, 8.5, "#6a62bd"), c(7, 4, 8.5, "#7d75cf"), c(1, -7, 8.5, "#8f88dc"), p("M-1.5 -9L1 -7L3.5 -9M-8.5 2L-6 4L-3.5 2M4.5 2L7 4L9.5 2")],
  mango: () => [p("M-12 5Q-14 -8 0 -12Q15 -11 13 2Q8 14 -4 13Q-10 12 -12 5Z", "#ffb336"), p("M-3 -6Q-8 -3 -7 3", "none", { stroke: "#fff" }), sprig(1, -12, 0)],
  peach: () => [c(0, 1, 13, "#f7a27c"), p("M0 -11Q-7 0 0 13", "none", { stroke: "#cf6d50" }), o(-6, 3, 3, 4, "#ef7f78", { ...NONE, opacity: 0.7 }), sprig(0, -11, 0)],
  lemongrass: () => [p("M-9 14Q-6 -4 3 -17M-3 15Q0 0 11 -13M-9 14L-3 15", "none", { stroke: "#7da656", strokeWidth: 4 }), p("M-9 14L-7 5M-3 15L-1 6", "none", { stroke: "#f0f3cf", strokeWidth: 4 })],
  ginger: () => [p("M-15 5Q-15 -3 -6 -2Q-7 -13 1 -12Q6 -11 5 -4Q15 -7 15 1Q14 8 5 7Q4 14 -3 12Q-6 9 -7 9Q-14 11 -15 5Z", "#e3b577"), p("M-9 1Q-8 4 -9 6M1 -7Q4 -6 3 -3M8 -1Q10 1 9 4", "none", { stroke: "#a87440", strokeWidth: 1.7 })],
  chamomile: () => [...[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => o(0, -10, 3.8, 6, "#fff", { transform: `rotate(${turn})` })), c(0, 0, 5.6, BULB)],
  sunflower: () => [...[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((turn) => p("M0 -8Q-5 -14 0 -20Q5 -14 0 -8Z", BULB, { transform: `rotate(${turn})` })), c(0, 0, 9.5, "#7a4e2c")],
  coconut: () => [c(0, 1, 14, "#8b5a35"), o(0, -3, 10.5, 8, "#fff"), o(0, -2, 7.5, 5.4, "#dff0f4", NONE)],
};
const thing = (name) => (THINGS[name] ?? THINGS.leaf)();

/* ---------- Ly của từng món ---------- */
const DRINKS = {
  "bac-xiu": { c: "#c9986a", c2: "#fbf0da", fruit: "bean" },
  "ca-phe-den": { c: "#5a3522", fruit: "bean" },
  "ca-phe-muoi": { c: "#7b4a2d", foam: "#fff3dc", fruit: "bean" },
  "ca-phe-nau": { c: "#ab7343", fruit: "bean" },
  coldbrew: { c: "#6a4029", fruit: "bean" },
  "chanh-tuyet": { kind: "shake", c: "#dcedA0", fruit: "lime" },
  "huong-duong": { kind: "bowl", c: "#6b6878", fruit: "sunflower" },
  "nuoc-chanh": { c: "#eaf2a4", fruit: "lime" },
  "nuoc-dua": { kind: "coconut", c: "#e8f5f6", fruit: "coconut" },
  "nuoc-ep-buoi": { c: "#f8b0a2", fruit: "pomelo" },
  "nuoc-ep-cam": { c: "#ffb143", fruit: "orange" },
  "nuoc-ep-chanh-leo": { c: "#f8be36", fruit: "passion" },
  "nuoc-ep-dua": { c: "#ffdc5c", fruit: "pineapple" },
  "nuoc-ep-dua-hau": { c: "#f4717a", fruit: "watermelon" },
  "nuoc-ep-le": { c: "#e3e59a", fruit: "pear" },
  "nuoc-ep-luu": { c: "#d14a62", fruit: "pomegranate" },
  "nuoc-ep-mix": { c: "#ffd257", c2: "#fb8f63", fruit: "orange" },
  "nuoc-ep-oi": { c: "#f7b7ae", fruit: "guava" },
  "nuoc-ep-tao": { c: "#ebcb74", fruit: "apple" },
  "sinh-to-bo": { kind: "shake", c: "#bcd37f", fruit: "avocado" },
  "sinh-to-chuoi": { kind: "shake", c: "#f9e59a", fruit: "banana" },
  "sinh-to-dau": { kind: "shake", c: "#f495a5", fruit: "strawberry" },
  "sinh-to-viet-quat": { kind: "shake", c: "#9d8bd2", fruit: "blueberry" },
  "sinh-to-xoai": { kind: "shake", c: "#ffc655", fruit: "mango" },
  "sua-chua": { kind: "pot", c: "#fffdf6", fruit: "strawberry" },
  "tra-chanh": { c: "#e0a549", fruit: "lime" },
  "tra-dao-cam-sa": { c: "#f0a050", fruit: "peach" },
  "tra-dau": { c: "#e9657d", fruit: "strawberry" },
  "tra-gung": { kind: "mug", c: "#dd9a43", fruit: "ginger" },
  "tra-hoa-cuc": { kind: "mug", c: "#f3d264", fruit: "chamomile" },
  "tra-thai-do": { c: "#e77e45", foam: "#ffe9d2", fruit: "leaf" },
  "tra-thai-xanh": { c: "#aed391", foam: "#f4fae6", fruit: "leaf" },
};
const GROUP = { coffee: "ca-phe-nau", juice: "nuoc-ep-cam", smoothie: "sinh-to-xoai", tea: "tra-chanh", yogurt: "sua-chua" };

const steam = () => [at(-7, -28, p("M0 8Q-4 3 0 -1T0 -10", "none", { stroke: "#8ea7d2" }), { move: "steam" }), at(5, -28, p("M0 8Q-4 3 0 -1T0 -10", "none", { stroke: "#8ea7d2" }), { move: "steam", wait: 1 })];
const straw = (x, color = PLATE) => p(`M${x} -20L${x + 8} -46`, "none", { stroke: color, strokeWidth: 4.5 });
const GLASS = "M-19 -30L-15 28Q0 33 15 28L19 -30Z";

const CUPS = {
  glass: ({ c: color, c2, foam }, mood, isOpen) => [
    isOpen ? null : straw(5),
    p(GLASS, "#fff"),
    p("M-17.4 -18L-14.4 26Q0 30.4 14.4 26L17.4 -18Z", color, NONE),
    c2 && p("M-16 0Q-6 6 2 1T16 0L14.4 26Q0 30.4 -14.4 26Z", c2, NONE),
    foam ? p("M-18.2 -24Q-12 -29 -6 -25T6 -25T18.2 -24L17 -10Q9 -4 1 -9T-16.9 -10Z", foam, NONE) : [b(-12, -16, 9, 9, 2.6, "#fff", { ...NONE, opacity: 0.6, transform: "rotate(14 -8 -12)" }), b(1, -14, 9, 9, 2.6, "#fff", { ...NONE, opacity: 0.6, transform: "rotate(-16 5 -10)" })],
    p(GLASS),
    mood && face(foam ? 5 : 4, mood),
  ],
  mug: ({ c: color }, mood, isOpen) => [
    isOpen ? null : steam(),
    p("M19 -6Q32 -8 31 4Q30 15 17 13"),
    p("M-20 -13H20V12Q20 24 8 24H-8Q-20 24 -20 12Z", "#fff"),
    p("M-20 -13H20V-6H-20Z", color, NONE), p("M-20 -13H20V12Q20 24 8 24H-8Q-20 24 -20 12Z"),
    p("M-25 29H25", "none", { strokeWidth: 4, stroke: "#9db8e0" }),
    mood && face(4, mood),
  ],
  shake: ({ c: color }, mood, isOpen) => [
    isOpen ? null : straw(4, "#ee6f86"),
    p("M-19 -25Q-18 -33 -9 -31Q-3 -38 5 -33Q17 -35 19 -25Z", color),
    p("M-20 -25H20Q19 10 8 18V22H-8V18Q-19 10 -20 -25Z", "#fff"),
    p("M-17 -22H17Q16 8 6 15H-6Q-16 8 -17 -22Z", color, NONE),
    p("M-20 -25H20Q19 10 8 18V22H-8V18Q-19 10 -20 -25Z"),
    b(-14, 22, 28, 7, 3.5, "#fff"),
    mood && face(-9, mood),
  ],
  bowl: (drink, mood) => [
    ...[[-14, -7, -24], [-4, -11, 8], [6, -9, 30], [15, -6, -10]].map(([x, y, r]) => at(x, y, thing("seed"), { s: 0.6, r })),
    p("M-27 -3H27Q25 24 0 24Q-25 24 -27 -3Z", "#fff"), p("M-26 3Q0 8 26 3", "none", { stroke: PLATE }),
    mood && face(11, mood),
  ],
  coconut: (drink, mood, isOpen) => [
    isOpen ? null : straw(3),
    p("M-13 -20Q-27 -10 -25 6Q-22 27 0 28Q22 27 25 6Q27 -10 13 -20Z", "#8fbf73"),
    o(0, -20, 13, 5, "#fff"), p("M-17 -4Q-20 4 -17 12", "none", { stroke: "#fff" }),
    mood && face(4, mood),
  ],
  pot: ({ c: color, fruit }, mood) => [
    p("M8 -18L22 -44", "none", { stroke: "#9db8e0", strokeWidth: 4.5 }),
    p("M-18 -15Q-14 -27 -4 -23Q4 -30 11 -23Q19 -22 18 -15Z", color),
    at(-3, -26, thing(fruit), { s: 0.55 }),
    p("M-21 -15H21L17 25Q0 30 -17 25Z", "#fff"), p("M-19.7 -4H19.7L18.6 6H-18.6Z", "#bcd3f5", NONE), p("M-21 -15H21L17 25Q0 30 -17 25Z"),
    mood && face(11, mood),
  ],
};
/** isOpen: ly chưa cắm ống hút, để cảnh có đồ rơi hoặc rót vào. */
const cup = (drink, mood = "happy", isOpen = false) => (CUPS[drink.kind ?? "glass"](drink, mood, isOpen)).flat(3).filter(Boolean);

/* ---------- Người ---------- */
const HAIR = "#3b2b2a";
const fringe = p("M37 50Q34 29 57 29Q80 29 77 50Q70 40 57 41Q44 40 37 50Z", HAIR);
const PEOPLE = {
  short: { shirt: "#7fb2e8", over: [p("M37 48Q35 29 57 29Q79 29 77 48L72 42Q58 47 44 38Z", HAIR)] },
  bob: { shirt: "#f6b1be", under: [p("M34 68Q30 27 57 27Q84 27 80 68Z", HAIR)], over: [fringe] },
  long: { shirt: "#a9cf98", under: [p("M31 92Q29 27 57 27Q85 27 83 92Z", HAIR)], over: [fringe] },
  bun: { shirt: "#ffd074", under: [c(57, 25, 9, HAIR)], over: [fringe] },
  cap: { shirt: "#f4a27c", over: [p("M37 46Q37 28 57 28Q77 28 77 46Z", PLATE), p("M68 46H92Q88 39 76 40Z", PLATE)] },
  curly: { shirt: "#b7a6e6", under: [c(40, 44, 10, HAIR), c(74, 44, 10, HAIR), c(47, 33, 10, HAIR), c(67, 33, 10, HAIR), c(57, 29, 10, HAIR)], over: [p("M39 47Q46 38 57 41Q68 38 75 47Q74 33 57 33Q40 33 39 47Z", HAIR, NONE)] },
  kid: { shirt: "#ff9d8a", under: [c(34, 45, 9, HAIR), c(80, 45, 9, HAIR)], over: [fringe, c(38, 41, 3, "#ee6f86"), c(76, 41, 3, "#ee6f86")] },
};
const SKIN = "#fbd3ad";
const body = ({ shirt, under = [], over = [] }, mood) => [
  ...under, p("M27 122V104Q28 84 48 82H66Q86 84 87 104V122Z", shirt), b(50, 68, 14, 18, 5, SKIN), c(57, 52, 20, SKIN), ...over, at(57, 54, face(0, mood, 7)),
];

/* ---------- Đồ dùng trong cảnh ---------- */
const clock = () => [c(0, 0, 14, "#fff"), at(0, 0, p("M0 0V-9"), { move: "hand" }), p("M0 0L5 3"), c(0, 0, 1.4, INK, NONE)];
const lens = (kids) => [p("M13 13L25 25", "none", { strokeWidth: 6, stroke: "#c98a4b" }), c(0, 0, 18, "#f3f8ff"), ...kids, p("M-11 -8Q-8 -13 -3 -14", "none", { stroke: "#fff", strokeWidth: 3 })];
const plus = (x, y) => at(x, y, [c(0, 0, 10, BULB), p("M-4.5 0H4.5M0 -4.5V4.5", "none", { strokeWidth: 3 })], { move: "pop" });
const spoon = (length = 44) => [p(`M0 0V-${length}`, "none", { stroke: "#9db8e0", strokeWidth: 4.5 }), o(0, 4, 5.5, 8, "#dbe6f6")];
const drops = (names, wait = 0.75) => names.map((name, index) => at([-19, 7, -7, 20][index], [15, 9, 11, 14][index], thing(name), { s: 0.6, move: "drop", wait: 3.2 - index * wait }));

/** m: món đang xem, args: chi tiết ghi sau tên cảnh. */
const SCENES = {
  taste: (m, args) => [
    ...args.map((name, index) => at(...(args.length === 2 ? [[24, 42], [97, 34]] : [[22, 58], [36, 25], [98, 34]])[index], thing(name), { s: 0.92, move: "bob", wait: index * 0.9 })),
    at(61, 84, cup(m), { s: 1.06, move: "sway" }),
  ],
  compare: (m, [other]) => [
    at(84, 74, cup(DRINKS[other], "wow"), { s: 0.88, r: 7 }),
    at(40, 76, cup(m), { s: 1.02, r: -5, move: "sway" }),
    at(63, 24, [c(0, 0, 12, BULB), p("M-5 -2.6H5M-5 2.6H5M3 -7L-3 7", "none", { strokeWidth: 2.6 })], { move: "pop" }),
  ],
  sugar: (m, [name = "sweet"]) => [
    at(42, 74, cup(m), { s: 1.1, move: "sway" }),
    b(86, 42, 16, 62, 8, "#fff"), at(94, 101, b(-5, -54, 10, 54, 5, name === "can" ? "#f3dca9" : "#f59db0", NONE), { move: "level" }), b(86, 42, 16, 62, 8, "none"),
    p("M106 58H111M106 73H111M106 88H111"), at(94, 24, thing(name), { move: "bob" }),
  ],
  hotcold: (m) => [
    at(34, 78, cup({ ...m, kind: "mug" }), { s: 0.95 }), at(87, 74, cup({ ...m, kind: "glass" }, "cold"), { s: 0.95 }),
    at(98, 21, thing("snow"), { s: 0.8, move: "turn" }), at(60, 24, p("M-12 0H12M7 -5L12 0L7 5M-7 -5L-12 0L-7 5", "none", { stroke: PLATE, strokeWidth: 3 }), { move: "pop" }),
  ],
  daytime: (m) => [
    p("M14 84V44Q14 14 48 14Q82 14 82 44V84Z", "#cfe6fb"),
    at(48, 54, [c(0, 0, 14, BULB), ...[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => p("M0 -19V-23", "none", { stroke: "#f0a92e", transform: `rotate(${turn})` }))], { move: "rise" }),
    p("M14 84V74Q32 62 50 72T82 70V84Z", "#9ccb84"), p("M48 14V84M14 84V44Q14 14 48 14Q82 14 82 44V84ZM8 85H90", "none", { strokeWidth: 3 }),
    at(86, 86, cup({ ...m, kind: "mug" }), { s: 0.8 }), at(101, 30, clock(), { s: 0.9 }),
  ],
  stir: (m) => [
    at(66, 66, spoon(54), { r: 10, move: "stir" }), at(58, 76, cup(m, "happy", true), { s: 1.2 }),
    at(19, 30, p("M10 -10A13 13 0 1 0 12 6M12 6L14 -2M12 6L4 4", "none", { stroke: PLATE, strokeWidth: 3 }), { s: 0.8, move: "turn" }), at(102, 34, thing(m.fruit), { s: 0.85, move: "bob" }),
  ],
  person: (m, [look = "short", thought = "heart"]) => {
    const isNo = thought.startsWith("no-");
    const name = isNo ? thought.slice(3) : thought;
    return [
      at(-6, 4, body(PEOPLE[look], isNo && name === "sour" ? "sour" : "happy"), { move: "nod" }),
      at(92, 92, cup(m, null), { s: 0.66, move: "sway" }), p("M66 118Q70 100 80 98", "none", { stroke: PEOPLE[look].shirt, strokeWidth: 11 }), c(83, 98, 6, SKIN),
      c(78, 47, 2.6, "#fff"), at(96, 27, [c(0, 0, 18, "#fff"), at(0, 0, thing(name === "fruit" ? m.fruit : name), { s: 0.78 }), isNo && p("M-12 12L12 -12", "none", { stroke: "#e0485f", strokeWidth: 4 })].filter(Boolean), { move: "bob" }),
    ];
  },
  friends: (m) => [
    at(4, 32, body(PEOPLE.bob), { s: 0.66, move: "nod" }), at(44, 32, body(PEOPLE.short), { s: 0.66, move: "nod", wait: 1 }),
    at(60, 90, cup(m, null), { s: 0.72 }), p("M64 60L55 48", "none", { stroke: "#ee6f86", strokeWidth: 4 }),
    at(60, 22, thing("heart"), { s: 0.7, move: "pop" }),
  ],
  pour: (m) => [
    at(58, 82, cup(m, "happy", true), { s: 1.08 }), at(56, 48, p("M0 -12V10", "none", { stroke: "#fff4dc", strokeWidth: 6 }), { move: "pour" }),
    at(76, 24, thing("can"), { r: -115, s: 1.15 }), at(24, 40, [p("M-14 -9H10L17 0L10 9H-14Z", m.c), c(-8, 0, 2, "#fff")], { move: "bob" }),
  ],
  blend: (m) => [
    b(36, 88, 48, 22, 8, PLATE), c(60, 99, 4, BULB), p("M38 34H82L76 86H44Z", "#eaf4fd"), p("M41 56Q50 50 60 56T79 56L76 86H44Z", m.c, NONE),
    at(60, 68, [at(-8, 2, thing("ice"), { s: 0.62 }), at(9, -5, thing(m.fruit), { s: 0.62 })], { move: "whirl" }),
    p("M38 34H82L76 86H44Z"), b(34, 26, 52, 8, 4, "#fff"), p("M81 44H92V68H79"), at(100, 26, thing("snow"), { s: 0.6, move: "turn" }), at(20, 48, thing("snow"), { s: 0.5, move: "turn", wait: 2 }),
  ],
  chill: (m) => [
    at(56, 76, cup(m, "cold"), { s: 1.2, move: "shiver" }), at(22, 30, thing("snow"), { s: 0.95, move: "turn" }), at(100, 62, thing("snow"), { s: 0.65, move: "turn", wait: 3 }), at(96, 26, thing("snow"), { s: 0.45, move: "turn", wait: 5 }),
  ],
  steep: () => [
    p("M36 32H80V40Q90 46 90 58V98Q90 110 78 110H38Q26 110 26 98V58Q26 46 36 40Z", "#eaf4fd"), p("M27.5 60H88.5V98Q88.5 108.5 78 108.5H38Q27.5 108.5 27.5 98Z", "#b98a62", NONE),
    at(58, 60, [p("M0 -26V0", "none"), p("M-12 0H12L15 26Q0 34 -15 26Z", "#fff6e0"), at(0, 15, thing("bean"), { s: 0.7 })], { move: "bob" }),
    p("M36 32H80V40Q90 46 90 58V98Q90 110 78 110H38Q26 110 26 98V58Q26 46 36 40Z"), b(32, 24, 52, 9, 4, "#c98a4b"),
    at(100, 28, clock(), { s: 0.95 }), at(40, 92, thing("ice"), { s: 0.55, move: "bob", wait: 1 }), at(78, 88, thing("ice"), { s: 0.5, move: "bob", wait: 2 }),
  ],
  slow: (m) => [
    p("M8 107H112", "none", { stroke: "#9ccb84", strokeWidth: 5 }),
    at(0, 0, [
      p("M20 104Q14 104 16 98Q40 98 74 98Q84 98 86 84Q86 68 95 66Q106 66 105 78Q104 104 82 104Z", "#ffd9a3"), p("M93 67L89 54M101 67L104 54"), c(89, 53, 2.6, INK, NONE), c(104, 53, 2.6, INK, NONE), at(97, 77, face(0, "happy", 3)),
      at(50, 70, cup(m, null), { s: 0.98, r: -8 }),
    ], { move: "crawl" }),
  ],
  seeds: (m) => [
    p("M60 72V112M60 98Q76 98 80 86", "none", { stroke: LEAF, strokeWidth: 5 }),
    at(60, 50, [at(0, 0, thing("sunflower"), { s: 1.75 }), at(0, -1, face(0, "happy", 6))], { move: "sway" }),
    at(20, 92, thing("seed"), { s: 0.9, r: -30, move: "pop" }), at(100, 98, thing("seed"), { s: 0.9, r: 24, move: "pop", wait: 0.8 }), at(98, 28, thing("seed"), { s: 0.7, r: 60, move: "pop", wait: 1.6 }),
  ],
  share: (m) => [
    at(60, 66, cup(m), { s: 1.12 }),
    ...[[14, 100, 42, "#7fb2e8"], [106, 100, -42, "#f6b1be"], [96, 18, -138, "#a9cf98"]].map(([x, y, r, sleeve], index) => at(x, y, [p("M0 14V-4", "none", { stroke: sleeve, strokeWidth: 13 }), c(0, -12, 7, SKIN), at(0, -22, thing("seed"), { s: 0.45 })], { r, move: "reach", wait: index * 0.9 })),
  ],
  pair: (m, [first, second = "mug"]) => [
    at(32, 74, first === "cup" ? cup(m) : thing(first === "fruit" ? m.fruit : first), { s: first === "cup" ? 0.92 : 1.6, move: "sway" }),
    at(90, 74, second === "mug" ? cup(DRINKS["tra-gung"], "happy") : second === "bowl" ? cup(DRINKS["huong-duong"]) : thing(second), { s: second === "mug" || second === "bowl" ? 0.84 : 1.6, move: "sway", wait: 1.2 }),
    plus(61, 28),
  ],
  doctor: (m) => [
    at(38, 66, [p("M-18 -22H18V34Q18 40 12 40H-12Q-18 40 -18 34Z", "#ffe0a8"), b(-21, -34, 42, 13, 4, PLATE), b(-18, -8, 36, 28, 0, "#fff"), p("M0 -3V15M-9 6H9", "none", { stroke: "#e0485f", strokeWidth: 6 })]),
    at(88, 80, thing(m.fruit), { s: 1.55, move: "sway" }), at(88, 30, [p("M0 -17L17 13H-17Z", BULB), p("M0 -6V3", "none", { strokeWidth: 3.4 }), c(0, 8.4, 1.7, INK, NONE)], { move: "pop" }),
    at(66, 105, [b(-9, -4.5, 18, 9, 4.5, "#fff"), p("M0 -4.5H4.5A4.5 4.5 0 0 1 4.5 4.5H0Z", "#ee6f86")], { r: -18 }),
  ],
  ask: (m, [name = "question"]) => [
    at(-9, 0, body({ ...PEOPLE.short, shirt: "#fff" }), { move: "nod" }), p("M34 122V98Q48 92 62 98V122Z", PLATE),
    b(-4, 98, 128, 26, 5, "#d79a5e"), at(92, 84, cup(m, null), { s: 0.56 }),
    at(91, 32, [p("M-20 -19H17Q23 -19 23 -13V9Q23 15 17 15H-4L-15 25L-13 15H-17Q-23 15 -23 9V-13Q-23 -19 -17 -19Z", "#fff"), ...(name === "question" ? [at(0, -2, thing("question"), { s: 0.9 })] : [at(-9, -2, thing(name), { s: 0.72 }), at(12, -2, thing("question"), { s: 0.66 })])], { move: "bob" }),
  ],
  strain: (m) => [
    at(58, 90, cup(m, "happy", true), { s: 0.86 }), at(58, 58, p("M-8 -6V8M8 -6V8M0 -2V10", "none", { stroke: m.c, strokeWidth: 4 }), { move: "pour" }),
    at(56, 34, [p("M-28 0H28Q24 22 0 22Q-24 22 -28 0Z", "#eef4fd"), p("M-18 2L-10 18M-6 2L0 21M6 2L10 18M17 2L18 11", "none", { stroke: "#9db8e0", strokeWidth: 1.6 }), ...[[-14, 2], [-5, -1], [4, 2], [13, 0], [-1, 6]].map(([x, y]) => o(x, y, 2.4, 3.6, "#3c2a35", NONE)), p("M28 0H52", "none", { strokeWidth: 5, stroke: "#c98a4b" })], { move: "shake" }),
    at(24, 14, thing(m.fruit), { s: 0.85 }),
  ],
  brown: (m) => [
    at(44, 66, thing(m.fruit), { s: 2.1 }), at(44, 68, [o(4, 2, 15, 18, "#fff6dc"), h("g", { className: "m-brown" }, o(4, 2, 15, 18, "#d8a566"), o(1, -4, 3, 5, "#b57f43", { ...NONE, opacity: 0.6 }), o(9, 7, 4, 3, "#b57f43", { ...NONE, opacity: 0.6 })), p("M4 -4Q7 1 4 6Q1 1 4 -4Z", INK, NONE)]),
    at(94, 38, clock(), { s: 1.25 }), p("M78 92H102M96 86L102 92L96 98", "none", { stroke: "#b57f43", strokeWidth: 3.4 }),
  ],
  thick: (m) => [
    at(52, 82, cup(m, "happy", true), { s: 1.08 }),
    at(82, 34, [p("M6 2L32 -18", "none", { stroke: "#9db8e0", strokeWidth: 5 }), p("M-22 0Q-16 12 -4 10Q8 8 8 0Z", "#dbe6f6"), p("M-22 0Q-20 -11 -10 -9Q-5 -15 1 -8Q9 -7 8 0Z", m.c), p("M-12 9V20", "none", { stroke: m.c, strokeWidth: 7 })], { move: "lift" }),
    at(22, 30, thing(m.fruit), { s: 1.05, move: "bob" }),
  ],
  look: (m) => [
    at(44, 76, cup(m), { s: 1.15 }),
    at(82, 46, lens([c(0, 0, 15.5, m.c, NONE), ...[[-7, -4], [3, -8], [8, 2], [-2, 4], [4, 9], [-9, 6]].map(([x, y], index) => o(x, y, 1.6, 2.6, index % 2 ? "#fff3c4" : INK, { ...NONE, transform: `rotate(${index * 40} ${x} ${y})` }))]), { s: 1.12, move: "scan" }),
    at(20, 28, thing(m.fruit), { s: 0.95, move: "bob" }),
  ],
  drop: (m, args) => [at(60, 20, drops(args)), at(60, 84, cup(m, "happy", true), { s: 1.05 })],
  price: (m, args) => [
    ...[0, 1, 2, 3].map((step) => o(90, 104 - step * 9, 17, 7, step % 2 ? "#ffdc85" : BULB)), at(90, 56, thing("coin"), { s: 0.95, move: "bob" }),
    at(42, 80, cup(m), { s: 1.04 }), ...args.map((name, index) => at([16, 36, 58][index], [30, 16, 26][index], thing(name), { s: 0.76, move: "bob", wait: index * 0.7 })),
  ],
  muddle: (m, args) => [
    at(60, 46, [b(-6, -40, 12, 52, 6, "#c98a4b"), b(-10, 8, 20, 14, 6, "#b57440")], { move: "pound" }),
    ...args.map((name, index) => at([26, 95][index], [46, 40][index], thing(name), { s: 0.95, move: "sway", wait: index })), at(60, 84, cup(m, "wow", true), { s: 1.12 }),
  ],
  spicy: (m) => [
    at(44, 78, [at(0, 0, thing("ginger"), { s: 2.1 }), at(-2, 2, face(0, "wow", 7))], { move: "sway" }),
    at(46, 28, [p("M0 14Q-13 10 -9 -3Q-5 0 -4 -5Q-3 -13 3 -17Q2 -8 8 -4Q14 9 0 14Z", "#f5823c"), p("M0 12Q-6 8 -2 1Q0 -2 1 -5Q7 5 0 12Z", BULB, NONE)], { s: 1.05, move: "flame" }),
    b(92, 28, 14, 78, 7, "#fff"), at(99, 103, b(-4, -68, 8, 68, 4, "#f5823c", NONE), { move: "heat" }), b(92, 28, 14, 78, 7, "none"),
  ],
  hotmug: (m) => [
    at(58, 74, cup(m), { s: 1.35 }), p("M2 124Q6 100 26 92", "none", { stroke: "#7fb2e8", strokeWidth: 15 }), c(31, 88, 7.5, SKIN), p("M118 124Q112 104 92 95", "none", { stroke: "#7fb2e8", strokeWidth: 15 }), c(85, 91, 7.5, SKIN),
    at(100, 28, thing(m.fruit), { s: 0.95, move: "bob" }),
  ],
  board: (m) => [
    b(14, 14, 70, 84, 8, "#c98a4b"), b(20, 20, 58, 72, 4, "#22365f"), p("M28 32H56M28 46H52M28 60H58M28 74H48", "none", { stroke: "#fff", strokeWidth: 3 }), p("M66 32H70M66 46H70M66 60H70M66 74H70", "none", { stroke: BULB, strokeWidth: 3.4 }), p("M30 98L24 114M68 98L74 114", "none", { stroke: "#c98a4b", strokeWidth: 5 }),
    at(92, 86, cup(m), { s: 0.84 }), at(94, 34, thing("coin"), { move: "bob" }),
  ],
  flower: (m) => [
    at(44, 72, cup(m), { s: 1.05 }), at(80, 42, lens([at(0, 0, thing("chamomile"), { s: 0.95 })]), { s: 1.18, move: "scan" }), at(22, 28, thing("chamomile"), { s: 0.8, move: "turn" }),
  ],
  teapot: (m) => [
    at(76, 38, [p("M22 -6Q40 -10 37 8Q34 20 18 16", "none", { strokeWidth: 5, stroke: PLATE }), p("M-16 6Q-28 2 -32 -12L-25 -13Q-20 -5 -14 -5Z", PLATE), o(4, 4, 22, 18, PLATE), p("M-12 -10Q4 -20 20 -10Z", "#5b86d4"), c(4, -18, 3.4, BULB), p("M-6 2Q-6 9 -2 13", "none", { stroke: "#fff" })], { r: -18, move: "tilt" }),
    at(40, 56, p("M0 -18V12", "none", { stroke: "#a24a24", strokeWidth: 6 }), { move: "pour" }), at(40, 88, cup({ ...m, foam: null, c: "#a24a24" }, "happy", true), { s: 0.84 }), at(98, 92, thing("leaf"), { s: 1.05, move: "sway" }),
  ],
  topping: (m) => [
    at(60, 18, [[0, 14], [-12, 8], [12, 10], [5, 2]].map(([x, y], index) => at(x, y, [c(0, 0, 5.4, "#5a3a4d"), c(-1.6, -1.8, 1.2, "#fff", NONE)], { move: "drop", wait: 3.2 - index * 0.6 }))),
    at(56, 82, [...cup(m, "happy", true), ...[[-9, 22], [-1, 25], [7, 22], [-5, 17], [3, 18]].map(([x, y]) => c(x, y, 3.6, "#5a3a4d", { strokeWidth: 1.4 }))], { s: 1.08 }), plus(98, 60),
  ],
  early: (m) => [
    at(42, 76, cup(m), { s: 1.12, move: "sway" }), at(92, 38, [clock(), p("M-11 -12L-16 -17M11 -12L16 -17", "none", { strokeWidth: 3.4 })], { s: 1.2, move: "ring" }), at(92, 92, thing(m.fruit), { s: 1.1 }),
  ],
  frozen: (m) => [
    at(34, 58, thing(m.fruit), { s: 1.5, move: "sway" }), b(66, 34, 44, 44, 10, "#cfe7fb"), at(88, 56, thing(m.fruit), { s: 1.05 }), b(66, 34, 44, 44, 10, "#eaf6ff", { opacity: 0.45 }), p("M74 46V62", "none", { stroke: "#fff", strokeWidth: 3.4 }),
    at(98, 24, thing("snow"), { s: 0.6, move: "turn" }), p("M34 96H86M80 90L86 96L80 102M40 90L34 96L40 102", "none", { stroke: PLATE, strokeWidth: 3 }), at(60, 78, thing("question"), { s: 0.5 }),
  ],
  camera: (m) => [
    at(62, 60, [b(-27, -46, 54, 96, 10, INK), b(-22, -39, 44, 76, 4, "#e9f2ff"), at(0, 4, cup(m), { s: 0.86 }), p("M-17 -26V-34H-9M17 -26V-34H9M-17 24V32H-9M17 24V32H9", "none", { stroke: PLATE }), c(0, 43.4, 3.4, "#fff", NONE)], { r: -7 }),
    at(104, 26, p("M0 -13Q1 -1 13 0Q1 1 0 13Q-1 1 -13 0Q-1 -1 0 -13Z", BULB), { move: "pop" }), at(18, 88, thing("heart"), { s: 0.75, move: "bob" }), at(18, 30, p("M0 -9Q1 -1 9 0Q1 1 0 9Q-1 1 -9 0Q-1 -1 0 -9Z", BULB), { move: "pop", wait: 1.2 }),
  ],
};
export const SCENE_NAMES = Object.keys(SCENES);
export const THING_NAMES = Object.keys(THINGS);
export const TOON_DRINKS = Object.keys(DRINKS);

/** Một nguyên liệu hay một hình nhỏ, dùng làm biểu tượng. */
export function Thing({ name }) {
  return (
    <svg className="thing" viewBox="-22 -24 44 44" width="40" height="40" aria-hidden="true" focusable="false" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {h("g", null, ...thing(name).flat(3).filter(Boolean))}
    </svg>
  );
}

/** Hình một nguyên liệu để đặt thẳng vào hình vẽ khác (kệ ở trang chủ), nét vẽ theo màu của hình chứa nó. */
export function ThingArt({ name, transform }) {
  return h("g", { transform }, ...thing(name).flat(3).filter(Boolean));
}

/** Màu nước, lớp kem và loại quả của một món; món mới chưa vẽ thì lấy theo nhóm. */
export const drinkOf = (slug, category) => DRINKS[slug] ?? DRINKS[GROUP[category]] ?? DRINKS["tra-chanh"];

/** Chỉ có chiếc ly đúng màu nước của món, dùng làm hình nhỏ trong danh sách. */
export function CupMark({ slug, category }) {
  return (
    <svg className="cup-mark" viewBox="-34 -40 68 74" width="48" height="52" aria-hidden="true" focusable="false" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      {h("g", null, ...cup(drinkOf(slug, category)))}
    </svg>
  );
}

/** Hình trang trí cạnh đoạn chữ, nên trình đọc màn hình bỏ qua. */
export default function Toon({ scene = "person", slug, category }) {
  const drink = drinkOf(slug, category);
  const [name, ...args] = scene.split(" ");
  return (
    <svg className="toon" viewBox="0 0 120 120" width="120" height="120" aria-hidden="true" focusable="false" stroke={INK} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ "--tint": drink.c }}>
      {h("g", null, ...(SCENES[name] ?? SCENES.person)(drink, args).flat(3).filter(Boolean))}
    </svg>
  );
}
