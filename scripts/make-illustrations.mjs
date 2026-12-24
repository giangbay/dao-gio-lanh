// Vẽ hình minh hoạ SVG cho từng món trong cafe-data.json, dùng khi món chưa có ảnh thật.
// Chạy lại sau khi thêm món mới: npm run illustrations
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { slugifyMenuName } from "../src/menuSlug.js";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const cafe = JSON.parse(readFileSync(resolve(root, "content/cafe-data.json"), "utf8"));
const output = resolve(root, "public/minh-hoa");
mkdirSync(output, { recursive: true });

const circle = (x, y, r, fill, extra = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const ellipse = (x, y, rx, ry, fill, extra = "") => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const path = (d, fill, extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d, stroke, width, extra = "") => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const at = (x, y, scale, rotate, body) => `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${scale})">${body}</g>`;

// Trái cây và đồ trang trí, vẽ quanh gốc (0,0), bán kính khoảng 50.
const leaf = (fill = "#5f7d4f") => path("M0 0C14-30 48-34 62-22 52 4 22 14 0 0Z", fill) + line("M4-1C22-14 40-19 56-20", "#fffdf8", 2, 'opacity=".45"');
const citrus = (rind, flesh, pith = "#fff3d6") => {
  const wedges = Array.from({ length: 8 }, (_, i) => `<path d="M0-5L-13-36Q0-43 13-36Z" fill="${flesh}" transform="rotate(${i * 45})"/>`).join("");
  return circle(0, 0, 50, rind) + circle(0, 0, 44, pith) + wedges;
};
const seeds = (count, radius, color, size = 4) => Array.from({ length: count }, (_, i) => {
  const angle = (i * 360) / count;
  return `<ellipse cx="0" cy="${-radius}" rx="${size * 0.65}" ry="${size}" fill="${color}" transform="rotate(${angle})"/>`;
}).join("");
const GARNISH = {
  watermelon: () => path("M-58-16H58A58 58 0 0 1-58-16Z", "#5b8250") + path("M-49-16H49A49 49 0 0 1-49-16Z", "#f6ead0") + path("M-44-16H44A44 44 0 0 1-44-16Z", "#dd5c50") + [[-22, -2], [0, 8], [22, -2], [-10, -6], [11, -6]].map(([x, y]) => ellipse(x, y, 2.6, 4.4, "#4a2a22")).join(""),
  coconut: () => circle(0, 0, 52, "#7b5638") + circle(0, 0, 44, "#fffaf0") + circle(0, 0, 31, "#e9e2d2") + ellipse(-8, -8, 14, 8, "#fff", 'opacity=".7"'),
  lime: () => citrus("#8aa84d", "#c5d77c"),
  lemon: () => citrus("#e3b23d", "#f6dc7a"),
  orange: () => citrus("#dd8130", "#f3a850"),
  pomelo: () => citrus("#c9c26a", "#ee9d8b"),
  apple: () => path("M0-34C-30-52-54-26-48 6-42 38-18 52 0 42 18 52 42 38 48 6 54-26 30-52 0-34Z", "#c9493c") + path("M0-26C-22-40-42-20-37 5-32 30-14 42 0 34 14 42 32 30 37 5 42-20 22-40 0-26Z", "#fbf1d8") + ellipse(-7, 4, 4, 7, "#5a3a26") + ellipse(7, 4, 4, 7, "#5a3a26") + line("M0-34C0-46 6-54 14-58", "#6b4a32", 5),
  guava: () => circle(0, 0, 50, "#93aa5a") + circle(0, 0, 43, "#f4ecd0") + circle(0, 0, 30, "#e88f86") + seeds(10, 18, "#f6e2b8", 4),
  pear: () => path("M0-56C-18-56-18-30-28-12-44 12-34 50 0 50 34 50 44 12 28-12 18-30 18-56 0-56Z", "#b3b455") + path("M0-45C-11-45-12-24-20-8-33 12-26 40 0 40 26 40 33 12 20-8 12-24 11-45 0-45Z", "#faf2d6") + ellipse(-6, 12, 3.6, 6, "#5a3a26") + ellipse(6, 12, 3.6, 6, "#5a3a26"),
  passion: () => circle(0, 0, 50, "#6b3a4a") + circle(0, 0, 43, "#f2e2c6") + circle(0, 0, 34, "#e8a93a") + seeds(9, 22, "#3b2a22", 5) + seeds(4, 9, "#3b2a22", 5),
  pineapple: () => path("M-42 40L0-46 42 40Q0 58-42 40Z", "#b98a35") + path("M-32 34L0-32 32 34Q0 46-32 34Z", "#f2cd58") + line("M0-24V38M-14 6L-20 34M14 6L20 34", "#d9a93a", 3),
  pomegranate: () => circle(0, 0, 50, "#a83a3a") + circle(0, 0, 42, "#f6e3cf") + Array.from({ length: 7 }, (_, i) => `<g transform="rotate(${i * 51.4})">${circle(0, -27, 9, "#c23b46")}${circle(9, -16, 6, "#d5545c")}</g>`).join("") + circle(0, 0, 8, "#c23b46"),
  avocado: () => path("M0-58C-20-58-22-32-32-12-48 16-34 52 0 52 34 52 48 16 32-12 22-32 20-58 0-58Z", "#48603a") + path("M0-48C-13-48-15-26-24-9-37 14-27 43 0 43 27 43 37 14 24-9 15-26 13-48 0-48Z", "#d6dc8f") + circle(0, 14, 18, "#8a5a37") + circle(-6, 8, 5, "#b98458"),
  banana: () => [[-26, 6, "#f4dd93"], [22, -10, "#f7e4a4"], [14, 26, "#f4dd93"]].map(([x, y, fill]) => circle(x, y, 27, "#e0b440") + circle(x, y, 22, fill) + [0, 120, 240].map((a) => `<ellipse cx="${x}" cy="${y - 7}" rx="2" ry="4" fill="#a8803a" transform="rotate(${a} ${x} ${y})"/>`).join("")).join(""),
  strawberry: () => path("M0 52C-34 34-50-4-36-24-24-38 24-38 36-24 50-4 34 34 0 52Z", "#cf4240") + [[-18, -8], [0, -14], [18, -8], [-10, 8], [10, 8], [0, 24]].map(([x, y]) => ellipse(x, y, 2.4, 4, "#f8dc93")).join("") + path("M0-30L-26-40-14-26-30-18 0-20 30-18 14-26 26-40Z", "#5f7d4f"),
  mango: () => path("M-40 26C-54-8-24-48 14-46 46-44 56-10 34 18 14 44-26 52-40 26Z", "#e79a35") + path("M-30 20C-40-6-16-36 13-35 36-34 43-9 26 12 10 32-20 40-30 20Z", "#f7c053") + line("M-14-22L16 18M4-30L28-2M-26-4L-2 26", "#e79a35", 3, 'opacity=".7"'),
  blueberry: () => [[-22, 10, 24], [18, 16, 26], [0, -18, 23]].map(([x, y, r]) => circle(x, y, r, "#4f5f94") + circle(x - r * 0.3, y - r * 0.3, r * 0.28, "#8d9ac4") + circle(x, y, r * 0.24, "#35416c")).join(""),
  snow: () => citrus("#8aa84d", "#d8e4a0") + Array.from({ length: 6 }, (_, i) => `<g transform="rotate(${i * 60})">${line("M0-6V-24M0-17L-6-23M0-17L6-23", "#fffdf8", 4)}</g>`).join(""),
  chamomile: () => Array.from({ length: 12 }, (_, i) => `<ellipse cx="0" cy="-34" rx="9" ry="19" fill="#fffdf8" stroke="#e5d9ca" stroke-width="1.5" transform="rotate(${i * 30})"/>`).join("") + circle(0, 0, 18, "#e3b23d") + circle(-5, -5, 5, "#f3cd6b"),
  ginger: () => path("M-52 14C-58-6-36-16-22-12-24-34 4-42 12-18 30-30 54-18 48 4 60 22 38 38 22 28 14 46-14 44-18 28-32 38-50 30-52 14Z", "#d9ad6c") + ellipse(16, 4, 17, 14, "#f3dfa8") + line("M-38 6C-34 12-32 14-28 14M-8-14C-4-8-4-4-6 0", "#b98a4a", 3),
  peach: () => circle(0, 2, 48, "#e98e62") + path("M0-46C-18-22-18 26 0 50", "none", 'stroke="#c96a45" stroke-width="4"') + circle(-18, -14, 12, "#f6b48c", 'opacity=".7"') + at(4, -44, 0.8, -10, leaf()),
  beans: () => [[-24, 8, -30], [20, -8, 24], [10, 30, -8]].map(([x, y, r]) => `<g transform="translate(${x} ${y}) rotate(${r})">${ellipse(0, 0, 18, 25, "#5a3826")}${line("M0-21C-9-7 9 7 0 21", "#3b2418", 3)}</g>`).join(""),
  milk: () => path("M-26-22H26L20 40Q0 48-20 40Z", "#fffdf8", 'stroke="#e5d9ca" stroke-width="3"') + path("M26-22L42-34", "none", 'stroke="#e5d9ca" stroke-width="6" stroke-linecap="round"') + ellipse(0, -22, 26, 7, "#f6ead6"),
  salt: () => [[-26, 14, 13, 12], [2, 22, 14, -20], [26, 10, 12, 30], [-8, -4, 12, -10], [16, -10, 10, 18]].map(([x, y, s, r]) => `<rect x="${-s}" y="${-s}" width="${s * 2}" height="${s * 2}" rx="4" fill="#fffdf8" stroke="#d8c3a5" stroke-width="2.5" transform="translate(${x} ${y}) rotate(${r})"/>`).join(""),
  tealeaf: () => at(-20, 26, 1, -50, leaf("#5f7d4f")) + at(-10, 30, 1, 8, leaf("#7d9a63")),
  sunflower: () => Array.from({ length: 14 }, (_, i) => `<ellipse cx="0" cy="-38" rx="9" ry="18" fill="${i % 2 ? "#e9b93f" : "#f2cb5c"}" transform="rotate(${(i * 360) / 14})"/>`).join("") + circle(0, 0, 25, "#6b4a32") + seeds(10, 15, "#3b2a22", 4) + seeds(5, 6, "#3b2a22", 4),
};

const shadow = (y = 334, rx = 92) => ellipse(200, y, rx, 13, "#332a22", 'opacity=".12"');
const steam = line("M172 118C160 100 184 88 172 66M200 112C188 92 212 80 200 56M228 118C216 100 240 88 228 66", "#fffdf8", 7, 'opacity=".9"');
const ice = (x, y, r) => `<rect x="${x - 17}" y="${y - 17}" width="34" height="34" rx="7" fill="#fffdf8" opacity=".45" transform="rotate(${r} ${x} ${y})"/>`;

const VESSELS = {
  cup: ({ color, foam }) =>
    shadow(322, 118) + ellipse(200, 312, 122, 17, "#fffdf8", 'stroke="#e5d9ca" stroke-width="3"') +
    line("M288 182C344 176 340 262 270 256", "#fffdf8", 18) +
    path("M104 160H296C296 238 268 300 236 304H164C132 300 104 238 104 160Z", "#fffdf8") +
    path("M104 160H132C134 230 152 282 178 304H164C132 300 104 238 104 160Z", "#efe3d2", 'opacity=".8"') +
    ellipse(200, 160, 96, 22, "#efe3d2") + ellipse(200, 162, 84, 17, color) +
    (foam ? path("M134 160C150 148 176 156 198 150 226 144 258 150 268 162 250 178 222 172 200 176 172 180 146 176 134 160Z", foam) : ellipse(176, 157, 26, 4, "#fffdf8", 'opacity=".22"')) + steam,
  glass: ({ color, dark, foam }) =>
    shadow() + line("M236 60L216 300", "#465b43", 9) +
    path("M132 112H268L252 326Q200 336 148 326Z", "#fffdf8", 'opacity=".55"') +
    `<clipPath id="g"><path d="M138 146H262L249 318Q200 327 151 318Z"/></clipPath><g clip-path="url(#g)"><rect x="120" y="140" width="160" height="200" fill="${color}"/><path d="M120 260Q200 236 280 262V340H120Z" fill="${dark}" opacity=".55"/>${ice(172, 172, 14)}${ice(214, 184, -20)}${ice(186, 214, 38)}${foam ? ellipse(200, 146, 72, 20, foam) : ""}</g>` +
    line("M150 128L162 306", "#fffdf8", 6, 'opacity=".55"') +
    path("M132 112H268L252 326Q200 336 148 326Z", "none", 'stroke="#fffdf8" stroke-width="5"'),
  smoothie: ({ color, dark }) =>
    shadow() + line("M246 48L216 200", "#b66a43", 11) +
    path("M128 132H272C276 208 250 262 214 270V304H252Q256 326 200 328 144 326 148 304H186V270C150 262 124 208 128 132Z", "#fffdf8", 'opacity=".6"') +
    path("M136 140H264C266 204 244 252 208 260H192C156 252 134 204 136 140Z", color) +
    path("M137 170C170 188 196 156 226 172 246 182 256 176 263 168 260 214 240 252 208 260H192C158 252 138 214 137 170Z", dark, 'opacity=".45"') +
    path("M126 138C126 104 158 108 166 96 178 74 222 74 232 96 244 108 274 104 274 138 250 152 150 152 126 138Z", color) +
    path("M150 118C160 106 178 110 184 98", "none", 'stroke="#fffdf8" stroke-width="7" stroke-linecap="round" opacity=".6"') +
    path("M128 132H272C276 208 250 262 214 270V304H252Q256 326 200 328 144 326 148 304H186V270C150 262 124 208 128 132Z", "none", 'stroke="#fffdf8" stroke-width="4"'),
  bowl: ({ color, dark }) =>
    shadow(322, 118) + path("M92 188H308C308 266 262 312 200 312S92 266 92 188Z", "#465b43") + path("M92 188H124C130 262 160 300 200 312 138 312 92 266 92 188Z", "#334535", 'opacity=".6"') +
    ellipse(200, 188, 108, 28, "#fffdf8") + ellipse(200, 188, 94, 21, color) + path("M132 186C152 170 184 178 206 172 236 166 262 176 268 188 246 204 156 204 132 186Z", dark),
  plate: () =>
    shadow(312, 134) + ellipse(200, 268, 140, 44, "#fffdf8", 'stroke="#e5d9ca" stroke-width="4"') + ellipse(200, 262, 104, 29, "#efe3d2") +
    Array.from({ length: 34 }, (_, i) => {
      const angle = i * 2.399;
      const r = Math.sqrt(i / 34) * 82;
      const x = 200 + Math.cos(angle) * r;
      const y = 250 + Math.sin(angle) * r * 0.27 - (82 - r) * 0.42;
      return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(i * 47) % 180})">${ellipse(0, 0, 8, 14, "#3d342c")}${line("M0-9V9", "#e5d9ca", 2.4)}</g>`;
    }).join(""),
};

const BACKGROUNDS = { coffee: ["#ead8c0", "#dcc3a2"], juice: ["#f1e3c6", "#e6cfa0"], smoothie: ["#efdcd0", "#e2c4b2"], tea: ["#e3e4d0", "#cbd1b1"], yogurt: ["#e9e2d6", "#d8c9b3"] };

// [ly/tách, màu nước, màu đậm, trang trí, lớp bọt]
const DRINKS = {
  "Cà phê đen": ["cup", "#3a2318", "", "beans"], "Cà phê nâu": ["cup", "#8a5a37", "", "beans"],
  "Bạc xỉu": ["cup", "#c79a6b", "", "milk", "#f1dfc2"], "Cà phê muối": ["cup", "#5a3826", "", "salt", "#fbf3e2"],
  "Coldbrew": ["glass", "#6a3f26", "#3a2318", "beans"],
  "Nước ép dưa hấu": ["glass", "#e4685a", "#c94a42", "watermelon"], "Nước dừa": ["glass", "#f3eee0", "#dfd8c4", "coconut"],
  "Nước chanh": ["glass", "#e9e6a8", "#cfd37c", "lime"], "Nước ép mix": ["glass", "#f0a046", "#d95f45", "orange"],
  "Nước ép táo": ["glass", "#e3b45a", "#c98a3a", "apple"], "Nước ép ổi": ["glass", "#eea79a", "#dd8276", "guava"],
  "Nước ép cam": ["glass", "#f0a03c", "#de7f28", "orange"], "Nước ép bưởi": ["glass", "#f0aa94", "#e08370", "pomelo"],
  "Nước ép lê": ["glass", "#e6dc9c", "#ccc070", "pear"], "Nước ép chanh leo": ["glass", "#eeb23e", "#d88f2a", "passion"],
  "Nước ép dứa": ["glass", "#f2cf5a", "#dfae38", "pineapple"], "Nước ép lựu": ["glass", "#bf3a48", "#96283a", "pomegranate"],
  "Sinh tố bơ": ["smoothie", "#c3cd7c", "#9fb05a", "avocado"], "Sinh tố chuối": ["smoothie", "#f3dfa0", "#e2c46c", "banana"],
  "Sinh tố dâu": ["smoothie", "#ea9a98", "#d5696c", "strawberry"], "Sinh tố xoài": ["smoothie", "#f5bf52", "#e59c34", "mango"],
  "Sinh tố việt quất": ["smoothie", "#9a8fbd", "#6c639a", "blueberry"], "Chanh tuyết": ["smoothie", "#f3f3dc", "#d6dfa6", "snow"],
  "Trà chanh": ["glass", "#d99a4a", "#b9742c", "lime"], "Trà hoa cúc": ["cup", "#e0b75a", "", "chamomile"],
  "Trà dâu": ["glass", "#dd6f62", "#b9483f", "strawberry"], "Trà gừng": ["cup", "#c98a42", "", "ginger"],
  "Trà Thái xanh": ["glass", "#a9bd86", "#83a062", "tealeaf", "#f0f1dc"], "Trà Thái đỏ": ["glass", "#d98452", "#b85f34", "tealeaf", "#f7e3cd"],
  "Trà đào cam sả": ["glass", "#e8964c", "#cf6f3a", "peach"],
  "Sữa chua": ["bowl", "#fbf3e2", "#fffdf8", "strawberry"], "Hướng dương": ["plate", "", "", "sunflower"],
};
const GROUP_DEFAULTS = { coffee: DRINKS["Cà phê nâu"], juice: DRINKS["Nước ép cam"], smoothie: DRINKS["Sinh tố xoài"], tea: DRINKS["Trà chanh"], yogurt: DRINKS["Sữa chua"] };

function draw(group, [vessel, color, dark, garnish, foam]) {
  const [light, deep] = BACKGROUNDS[group];
  const [x, y, scale] = vessel === "cup" || vessel === "bowl" ? [308, 300, 0.78] : vessel === "plate" ? [302, 170, 0.95] : [292, 288, 0.95];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400"><rect width="400" height="400" fill="${light}"/>${circle(200, 196, 150, deep, 'opacity=".45"')}${VESSELS[vessel]({ color, dark, foam })}${at(x, y, scale, -10, GARNISH[garnish]())}</svg>\n`;
}

const missing = [];
for (const group of cafe.menu) {
  writeFileSync(resolve(output, `nhom-${group.id}.svg`), draw(group.id, GROUP_DEFAULTS[group.id]));
  for (const [name] of group.items) {
    if (!DRINKS[name]) missing.push(name);
    writeFileSync(resolve(output, `${slugifyMenuName(name)}.svg`), draw(group.id, DRINKS[name] ?? GROUP_DEFAULTS[group.id]));
  }
}
if (missing.length) console.warn(`Chưa có hình riêng, tạm dùng hình của nhóm: ${missing.join(", ")}`);
console.log(`Đã vẽ hình minh hoạ vào ${output}`);
