/*
 * Căn quán cắt lớp cho khung "Quán lúc này" ở trang quản trị: tầng 1, tầng 2 và ban công, vẽ bằng canvas theo ảnh thật của quán.
 * Chỉ chạy trong scripts/make-shop-scene.mjs để xuất ảnh; website không tải tệp này.
 * Gốc toạ độ: sàn tầng 1 ở y = 0, mép trái nhà ở x = 0. Toạ độ chỗ ngồi trong src/pages/admin/dashboard/places.js theo cùng hệ này.
 */
export const VIEW = { x: -126, y: -504, width: 1252, height: 538 };
const TANG = [0, -252],
  RONG = 1100;
const S = Math.sin,
  C = Math.cos;
const TROI_MAU = [
  [0, "#0e1a3a", "#27335c"],
  [330, "#141f45", "#3a3c66"],
  [385, "#5d6fa8", "#f3b28a"],
  [440, "#8cc3ea", "#fbe3c2"],
  [540, "#6fb7ea", "#d7eefb"],
  [930, "#73b5e6", "#e4f0f6"],
  [1035, "#7c93cf", "#ffc48d"],
  [1085, "#54548f", "#f58f6c"],
  [1140, "#262c5c", "#7a4f77"],
  [1220, "#10193c", "#2c3562"],
  [1440, "#0e1a3a", "#27335c"],
];
const so = (m) => {
  const n = parseInt(m.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const pha = (a, b, k) => {
  const x = so(a),
    y = so(b);
  return `#${x
    .map((v, i) =>
      Math.round(v + (y[i] - v) * k)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};
function toi(m, k) {
  const n = parseInt(m.slice(1), 16),
    f = (v) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v * (1 - k) : v + (255 - v) * -k)));
  return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, "0")}`;
}
const bat = (i, k = 1) => {
  const v = S(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
function mauTroi(phut, troi) {
  const p = ((phut % 1440) + 1440) % 1440,
    i = Math.max(
      1,
      TROI_MAU.findIndex(([m]) => m >= p),
    ),
    [a, ta, da] = TROI_MAU[i - 1],
    [b, tb, db] = TROI_MAU[i],
    k = (p - a) / (b - a || 1);
  let tren = pha(ta, tb, k),
    duoi = pha(da, db, k);
  if (troi === "mua") {
    tren = pha(tren, "#5d6877", 0.6);
    duoi = pha(duoi, "#8b94a0", 0.6);
  } else if (troi === "lanh") {
    tren = pha(tren, "#93a3b5", 0.35);
    duoi = pha(duoi, "#c9d2da", 0.35);
  } else if (troi === "nong") duoi = pha(duoi, "#ffe2a6", 0.3);
  return { tren, duoi, toi: Math.max(0, Math.min(1, p < 440 ? (440 - p) / 100 : (p - 1030) / 130)) };
}
function but(c) {
  const o = {
    r: (x, y, w, h, m, r = 0) => {
      c.fillStyle = m;
      c.beginPath();
      r ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h);
      c.fill();
    },
    o: (x, y, r, m, r2 = r) => {
      c.fillStyle = m;
      c.beginPath();
      c.ellipse(x, y, r, r2, 0, 0, 7);
      c.fill();
    },
    d: (m, ...p) => {
      c.fillStyle = m;
      c.beginPath();
      p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.fill();
    },
    n: (m, w, ...p) => {
      c.strokeStyle = m;
      c.lineWidth = w;
      c.lineCap = c.lineJoin = "round";
      c.beginPath();
      p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    },
    cong: (m, w, a, b, d) => {
      c.strokeStyle = m;
      c.lineWidth = w;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(...a);
      c.quadraticCurveTo(...b, ...d);
      c.stroke();
    },
    g: (x, y, w, h, a, b, r = 0) => {
      const g = c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      o.r(x, y, w, h, g, r);
    },
    chu: (t, x, y, co, m, { a = "center", dam = 700, f = '"Bricolage Grotesque Variable",sans-serif' } = {}) => {
      c.font = `${dam} ${co}px ${f}`;
      c.textAlign = a;
      c.textBaseline = "middle";
      c.fillStyle = m;
      c.fillText(t, x, y);
    },
    bong: (x, y, w, k = 0.16) => {
      c.fillStyle = `rgb(20 10 5/${k})`;
      c.beginPath();
      c.ellipse(x, y, w, 4, 0, 0, 7);
      c.fill();
    },
    sang: (x, y, w, h, m, k) => {
      const g = c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, `rgb(${m}/${k})`);
      g.addColorStop(1, `rgb(${m}/0)`);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x - w * 0.16, y);
      c.lineTo(x + w * 0.16, y);
      c.lineTo(x + w, y + h);
      c.lineTo(x - w, y + h);
      c.fill();
    },
  };
  return o;
}
function troiVaPho(c, b, q, xem) {
  const { s } = q,
    m = mauTroi(s.phut, s.troi),
    [x0, y0, x1, y1] = xem;
  b.g(x0, y0, x1 - x0, -y0 + 40, m.tren, m.duoi);
  if (m.toi > 0.5 && s.troi !== "mua")
    for (let i = 0; i < 70; i++) {
      c.globalAlpha = (m.toi - 0.5) * (0.6 + bat(i) * 1.2);
      b.o(-1300 + bat(i, 2) * 3900, -1500 + bat(i, 3) * 900, 1 + bat(i, 4) * 1.2, "#fff");
    }
  c.globalAlpha = 1;
  // dãy nhà xa rồi gần
  for (const [lop, cao, nhat] of [
    [0, 330, 0.62],
    [1, 235, 0.36],
  ])
    for (let i = 0; i < 26; i++) {
      const w = 96 + bat(i, 5 + lop) * 70,
        x = -1350 + i * 152 + lop * 60,
        h = cao + bat(i, 7 + lop) * 230,
        goc = ["#c9a98c", "#b8c0c4", "#d8bd8a", "#a9b6a4", "#c7a7a0"][Math.floor(bat(i, 9 + lop) * 5)],
        nen = pha(pha(goc, "#1a2344", m.toi * 0.82), m.duoi, nhat);
      b.r(x, -h, w, h + 34, nen);
      b.r(x, -h, w, 7, toi(nen, 0.1));
      if (bat(i, 11) > 0.55) b.r(x + 14, -h - 24, 26, 24, toi(nen, 0.06), 3);
      for (let r = 0; r < Math.floor(h / 54); r++)
        for (let k = 0; k < Math.floor(w / 34); k++) {
          const mo = m.toi > 0.35 && bat(i * 31 + r * 7 + k, 13) > 0.45;
          b.r(x + 12 + k * 32, -h + 22 + r * 52, 17, 25, mo ? pha("#ffd98a", nen, nhat * 0.7) : toi(nen, 0.13), 1);
        }
    }
  // vỉa hè, lòng đường
  const he = pha("#cfc6b8", "#2b3050", m.toi * 0.6);
  b.r(x0, 0, x1 - x0, 34, he);
  for (let x = Math.floor(x0 / 42) * 42; x < x1; x += 42) b.r(x, 0, 1.6, 30, toi(he, 0.1));
  b.r(x0, 14, x1 - x0, 1.4, toi(he, 0.1));
  b.r(x0, 30, x1 - x0, 7, toi(he, 0.3));
}
const tuong = (b, t, m) => b.r(0, TANG[t] - 222, RONG, 222, m);
function quat(b, x, y) {
  b.r(x - 3, y - 30, 6, 18, "#23262d");
  b.o(x, y, 20, "rgb(30 34 42/.32)");
  for (const k of [0.5, 2.594, 4.688]) b.o(x + C(k) * 9, y + S(k) * 9, 7, "rgb(214 221 228/.85)");
  b.o(x, y, 4, "#5f6875");
}
function tang1(c, b, q) {
  const y = 0;
  tuong(b, 0, "#4b2f21");
  for (let x = 0; x < RONG; x += 23) {
    b.r(x, -222, 1.6, 222, "#3a2318");
    if (bat(x) > 0.6) b.r(x + 2, -222, 21, 222, "rgb(255 220 180/.035)");
  }
  b.r(0, -222, RONG, 16, "#e9e5dd");
  b.d("#d3cec4", [0, -206], [RONG, -206], [RONG, -200], [0, -200]);
  for (const x of [110, 270, 430, 590, 750, 910]) {
    b.r(x - 9, -207, 18, 3, "#fff8dd", 1);
    b.sang(x, -204, 120, 204, "255 226 170", 0.17);
  }
  // sàn gỗ sồi
  b.r(0, -10, RONG, 18, "#d9b17c");
  for (let x = 0; x < RONG; x += 74) b.r(x + (x % 3) * 9, -10, 1.4, 18, "#bd935d");
  b.r(0, -1, RONG, 1.2, "#c69d68");
  // khoảng tường bên trái: khung ảnh quán, giá trưng bày trắng có búp bê đỏ
  b.r(40, -168, 58, 44, "#f4f0e8", 2);
  b.r(45, -163, 48, 34, "#c98a52");
  b.o(60, -146, 9, "#5b3421", 6);
  b.o(80, -142, 7, "#fff6e6", 5);
  b.r(252, -176, 164, 54, "#f7f4ee", 2);
  for (let i = 0; i < 3; i++) b.r(258 + i * 52, -170, 47, 42, "#d8d0c2");
  for (const [x, k] of [
    [272, 1],
    [289, 0.72],
    [326, 1.05],
    [378, 0.85],
    [394, 1],
  ]) {
    b.o(x, -138, 9 * k, "#c5312f", 10 * k);
    b.o(x, -152 - (k - 1) * 8, 6 * k, "#c5312f");
    b.o(x, -151 - (k - 1) * 8, 3.7 * k, "#ffe3c4");
    b.o(x, -136, 3 * k, "#ffd257");
  }
  quat(b, 196, -154);
  // tivi có mã QR
  b.r(470, -186, 104, 62, "#15171c", 4);
  b.r(475, -181, 94, 52, "#2a5d8c", 1);
  b.r(475, -181, 52, 52, "#d79a56");
  b.o(500, -152, 14, "#7a4a2c", 9);
  b.r(534, -174, 30, 30, "#fff");
  for (let i = 0; i < 25; i++) if (bat(i, 3) > 0.42) b.r(536 + (i % 5) * 5.2, -172 + Math.floor(i / 5) * 5.2, 5, 5, "#15171c");
  b.chu("Quét gọi món", 549, -137, 6.2, "#fff");
  // kệ hộp
  for (const [x, w, cy] of [
    [592, 158, -160],
    [592, 158, -124],
  ]) {
    b.r(x, cy, w, 5, "#f4f0e8", 1);
    for (let i = 0; i < 10; i++) {
      const h = 14 + bat(i, x + cy) * 9,
        m = ["#c5312f", "#e2a72e", "#4f8a4c", "#8a5a37", "#d8d0c2", "#2f5f8f"][Math.floor(bat(i, cy) * 6)];
      b.r(x + 6 + i * 15, cy - h, 11, h, m, 2);
      b.r(x + 6 + i * 15, cy - h, 11, 3, toi(m, 0.25), 1);
    }
  }
  for (const x of [606, 692, 778]) {
    b.r(x - 1, -200, 2, 42, "#1c1512");
    b.d("#24201f", [x - 6, -160], [x + 6, -160], [x + 17, -144], [x - 17, -144]);
    b.o(x, -143, 6, "#ffe7a8", 4);
    b.sang(x, -142, 54, 96, "255 214 130", 0.26);
  }
  // tủ mát
  const lon = false,
    tx = 806,
    tw = lon ? 72 : 52;
  b.bong(tx + tw / 2, 0, tw * 0.6);
  b.r(tx, -142, tw, 140, "#e8eef4", 4);
  b.r(tx, -142, tw, 18, "#2a74b8", 4);
  b.chu(lon ? "TƯƠI MÁT" : "MÁT", tx + tw / 2, -132, 10, "#fff");
  b.r(tx + 5, -120, tw - 10, 108, "#bfe0ee", 2);
  for (let r = 0; r < 4; r++) {
    b.r(tx + 5, -96 + r * 26, tw - 10, 2, "#8fb5c6");
    for (let i = 0; i < (tw - 14) / 11; i++)
      r % 2 ? b.r(tx + 8 + i * 11, -112 + r * 26, 7, 15, "#fdfdfb", 2) : b.o(tx + 12 + i * 11, -102 + r * 26, 5, ["#f2893d", "#8fbf4f", "#e2574c", "#f4c84a"][(i + r) % 4]);
  }
  b.r(tx + tw - 9, -86, 3, 36, "#7d95a6", 1);
  // kệ kho: thùng hàng theo số còn lại
  b.r(884, -118, 74, 116, "#6b4530", 2);
  for (let r = 0; r < 3; r++) {
    b.r(889, -113 + r * 38, 64, 33, "#2e1c13");
  }
  ["caphe", "tra", "kho"].forEach((k, r) => {
    for (let i = 0; i < 4; i++) {
      b.r(891 + i * 15.5, -103 + r * 38, 14, 22, { caphe: "#7a4a2c", tra: "#5b9146", kho: "#e0b45c" }[k], 2);
      b.r(894 + i * 15.5, -96 + r * 38, 8, 7, "#fff3dc", 1);
    }
  });
  // cây cảnh trong chậu
  b.bong(28, 0, 20);
  chau(b, 28, -4, 1);
  // bàn cao và ghế đẩu
  for (const x of [135, 269, 399]) {
    for (const g of [x - 43, x + 43]) {
      b.r(g - 12, -38, 24, 6, "#5c3826", 3);
      b.n("#22191a", 3, [g - 8, -32], [g - 11, -1]);
      b.n("#22191a", 3, [g + 8, -32], [g + 11, -1]);
      b.n("#22191a", 2, [g - 9, -14], [g + 9, -14]);
    }
    b.r(x - 3, -58, 6, 56, "#22191a");
    b.r(x - 18, -4, 36, 4, "#22191a", 2);
    b.r(x - 33, -62, 66, 6, "#6d4530", 2);
    b.r(x - 33, -62, 66, 2, "#8a5c40", 1);
  }
}
function chau(b, x, y, k) {
  for (const [dx, dy, a] of [
    [-14, -52, -0.5],
    [-6, -66, -0.2],
    [4, -72, 0.1],
    [12, -60, 0.4],
    [18, -46, 0.7],
    [-20, -40, -0.9],
  ]) {
    b.cong("#3f7a45", 4 * k, [x, y - 22 * k], [x + dx * 0.3 * k, y + dy * 0.7 * k], [x + dx * k, y + dy * k]);
    b.o(x + dx * k, y + dy * k, 8 * k, "#4f9152", 5.5 * k);
  }
  b.d("#c2683d", [x - 15 * k, y - 24 * k], [x + 15 * k, y - 24 * k], [x + 11 * k, y + 2], [x - 11 * k, y + 2]);
  b.r(x - 17 * k, y - 28 * k, 34 * k, 6 * k, "#d67a4b", 2);
}
function quayTruoc(c, b, q) {
  // mặt quầy, vẽ sau người đứng quầy
  b.bong(632, 5, 175);
  b.r(468, -48, 328, 50, "#fbf9f5", 2);
  for (let i = 1; i < 11; i++) b.r(468 + i * 30, -44, 1.4, 45, "#e0dacf");
  b.r(468, -4, 328, 6, "#4b2f21", 1);
  b.r(462, -54, 340, 8, "#ffffff", 3);
  b.r(462, -47, 340, 2, "#cfc8ba");
  b.chu("Café 448", 632, -22, 20, "#4b2f21");
  // máy tính tiền, máy xay, máy pha, máy ép, hũ hướng dương
  b.d("#2a2d35", [474, -54], [500, -54], [497, -74], [477, -74]);
  b.r(479, -71, 16, 12, "#7fd0c0", 1);
  b.r(518, -72, 18, 18, "#23262d", 2);
  b.d("#8b8f98", [514, -90], [540, -90], [532, -72], [522, -72]);
  b.o(541, -64, 6, "#23262d");
  const w = 76,
    x = 572;
  b.r(x, -92, w, 38, "#c9ced6", 4);
  b.r(x, -92, w, 10, "#a8343d", 4);
  for (let i = 0; i < 3; i++) {
    b.r(x + 10 + i * 22, -78, 12, 6, "#23262d", 1);
    b.r(x + 12 + i * 22, -66, 9, 10, "#fffaf0", 2);
  }
  b.r(x + 4, -98, w - 8, 6, "#eef1f4", 2);
  b.r(672, -84, 16, 30, "#23262d", 3);
  b.r(675, -104, 11, 22, "rgb(255 190 110/.85)", 3);
  b.r(698, -66, 14, 12, "#c5312f", 2);
  b.r(697, -69, 16, 4, "#fff", 1);
  b.r(748, -72, 17, 18, "#f0c65a", 3);
  b.r(747, -76, 19, 5, "#8a5a37", 2);
}
function tang2(c, b, q) {
  const { s } = q,
    y = TANG[1];
  tuong(b, 1, "#a9583f");
  for (let r = 0; r < 17; r++)
    for (let i = 0; i < 38; i++) {
      const x = i * 29 - (r % 2) * 14;
      if (x > RONG) continue;
      const k = bat(i * 7 + r * 13);
      b.r(Math.max(0, x), y - 206 + r * 12.2, x < 0 ? 13 : 27.4, 10.8, k > 0.72 ? "#b9674a" : k < 0.2 ? "#96492f" : "#ad5c42");
    }
  b.r(0, y - 222, RONG, 18, "#5e2b1c");
  for (let x = 0; x < RONG; x += 46) b.r(x, y - 222, 1.6, 18, "#451d12");
  b.r(0, y - 205, RONG, 3, "#3d1a10");
  for (const x of [180, 417, 565, 720, 877]) b.sang(x, y - 204, 130, 200, "255 205 140", 0.2);
  b.r(0, y - 10, RONG, 18, "#8a3f26");
  for (let x = 20; x < RONG; x += 66) b.r(x, y - 10, 1.4, 18, "#6d2e1a");
  b.r(0, y - 1, RONG, 1.2, "#a14f33");
  // dãy cửa kính xanh trên cao
  b.r(16, y - 184, 168, 66, "#8fae9d", 3);
  const m = mauTroi(s.phut, s.troi);
  for (let i = 0; i < 4; i++) {
    b.g(21 + i * 41, y - 179, 36, 56, m.tren, m.duoi);
    b.d("rgb(255 255 255/.18)", [25 + i * 41, y - 179], [39 + i * 41, y - 179], [27 + i * 41, y - 123], [21 + i * 41, y - 123]);
  }
  // sofa xanh thẫm
  sofa(b, 32, y, 128);
  sofa(b, 656, y, 128);
  // cây hoa đào
  hoaDao(b, 262, y);
  // tranh, quạt, đèn lồng
  quat(b, 660, y - 158);
  b.r(792, y - 172, 60, 46, "#3d2419", 2);
  b.r(797, y - 167, 50, 36, "#f2e4c8");
  b.chu("448", 822, y - 148, 22, "#a8343d");
  b.r(935, y - 168, 22, 76, "#f4f0e8", 2);
  b.o(946, y - 146, 6, "#c5312f");
  b.r(944, y - 138, 4, 34, "#6b4a33");
  for (const x of [417, 565, 877]) {
    b.r(x - 1, y - 204, 2, 34, "#1c1512");
    b.r(x - 9, y - 172, 18, 24, "#1c1512", 3);
    b.r(x - 5, y - 167, 10, 14, "#ffdf95", 2);
  }
  for (const x of [417, 565, 877]) banGo(b, x, y);
  b.bong(196, y, 20);
  b.r(176, y - 34, 40, 5, "#6d4530", 2);
  b.r(193, y - 30, 6, 28, "#4b2f21");
  b.r(182, y - 4, 28, 4, "#4b2f21", 2);
}
const sofa = (b, x, y, w) => {
  b.bong(x + w / 2, y, w * 0.55);
  b.r(x, y - 58, w, 50, "#1f3157", 8);
  b.r(x, y - 58, w, 9, "#2c4474", 6);
  b.r(x + 4, y - 27, w - 8, 16, "#2a4170", 6);
  b.r(x + w / 2 - 1, y - 56, 2, 44, "#17264a");
  b.r(x - 6, y - 38, 14, 34, "#1a2b50", 6);
  b.r(x + w - 8, y - 38, 14, 34, "#1a2b50", 6);
  b.r(x + 6, y - 6, 7, 6, "#3b2417");
  b.r(x + w - 13, y - 6, 7, 6, "#3b2417");
};
const banGo = (b, x, y) => {
  b.bong(x, y, 62);
  for (const [g, h] of [
    [x - 45, 1],
    [x + 45, -1],
  ]) {
    b.r(g - 13, y - 23, 26, 5, "#7a4a30", 2);
    b.n("#5c3421", 3.4, [g - 10 * h, y - 22], [g + 9 * h, y]);
    b.n("#5c3421", 3.4, [g + 10 * h, y - 22], [g - 9 * h, y]);
    b.n("#5c3421", 3.4, [g - 12 * h, y - 22], [g - 17 * h, y - 60]);
    for (const d of [30, 41, 52]) b.n("#7a4a30", 4, [g - 12.5 * h - (d - 22) * 0.13 * h, y - d], [g - 11 * h - (d - 22) * 0.13 * h, y - d]);
  }
  b.r(x - 31, y - 44, 62, 5, "#7a4a30", 2);
  b.r(x - 31, y - 44, 62, 1.8, "#99623f");
  b.n("#5c3421", 4, [x - 20, y - 39], [x + 16, y]);
  b.n("#5c3421", 4, [x + 20, y - 39], [x - 16, y]);
};
function hoaDao(b, x, y) {
  b.bong(x, y, 34);
  b.cong("#6a4630", 12, [x, y - 2], [x - 10, y - 70], [x + 4, y - 116]);
  b.cong("#6a4630", 7, [x, y - 84], [x - 26, y - 116], [x - 46, y - 138]);
  b.cong("#6a4630", 7, [x + 2, y - 100], [x + 28, y - 126], [x + 50, y - 142]);
  b.cong("#4f7a3f", 3, [x - 4, y - 20], [x + 14, y - 34], [x - 4, y - 48]);
  for (let i = 0; i < 78; i++) {
    const a = bat(i, 21) * 6.28,
      r = Math.sqrt(bat(i, 22)),
      px = x + 2 + C(a) * r * 84,
      py = y - 146 + S(a) * r * 44;
    b.o(px, py, 8 + bat(i, 23) * 7, ["#e98bb0", "#f3a9c5", "#f9c6d8", "#de759f"][Math.floor(bat(i, 24) * 4)]);
  }
  for (let i = 0; i < 26; i++) b.o(x - 60 + bat(i, 31) * 124, y - 184 + bat(i, 32) * 70, 2.6, "#fff1f5");
}
function banCong(c, b, q) {
  const y = TANG[1];
  b.r(-94, y + 2, 98, 12, "#8d8579");
  b.r(-94, y + 2, 98, 4, "#b1a899");
  for (const g of [-62, -28]) {
    b.r(g - 10, y - 38, 20, 5, "#5c3826", 2);
    b.n("#22191a", 3, [g - 6, y - 34], [g - 8, y]);
    b.n("#22191a", 3, [g + 6, y - 34], [g + 8, y]);
  }
}
function banCongTruoc(c, b, q) {
  const y = TANG[1];
  b.r(-94, y - 62, 5, 64, "#22252c");
  b.r(-94, y - 62, 94, 4, "#22252c", 2);
  for (let x = -86; x < 0; x += 10) b.r(x, y - 60, 2, 62, "#22252c");
  b.r(-94, y - 6, 94, 3, "#22252c");
  b.r(-96, y - 68, 30, 7, "#8a5a37", 2);
  b.cong("#22252c", 1.6, [-94, y - 176], [-46, y - 148], [2, y - 180]);
  for (let i = 0; i <= 6; i++) {
    const k = i / 6,
      px = -94 + k * 96,
      py = y - 176 + S(k * Math.PI) * 14 + 5;
    b.o(px, py, 8, "rgb(255 205 90/.3)");
    b.o(px, py, 3.4, "#ffd257");
  }
  // cửa kính lùa ra ban công, cửa ra vào tầng 1
  b.r(-5, y - 206, 10, 206, "#8fae9d");
  b.r(-2, y - 172, 4, 168, "#cfe6ea");
}
function tuongNgoai(b, q) {
  const t = mauTroi(q.s.phut, q.s.troi).toi,
    m = pha("#e8dcc4", "#4a4566", t * 0.45),
    y1 = TANG[1],
    tran = y1 - 222;
  // mái, sàn tầng 2 (chừa lỗ cầu thang), nền tầng 1
  b.r(-10, tran - 20, RONG + 34, 22, m);
  b.r(-14, tran - 26, RONG + 42, 8, toi(m, 0.14), 2);
  b.r(-6, y1 + 8, 1012, 22, m);
  b.r(-6, y1 + 8, 1012, 5, toi(m, 0.16));
  b.r(1090, y1 + 8, 32, 22, m);
  b.r(-6, 8, RONG + 28, 30, toi(m, 0.35));
  b.r(-8, tran, 12, 18, m);
  b.r(-7, -222, 9, 36, m);
  b.r(RONG - 2, tran, 24, -tran + 8, m);
  b.r(RONG + 12, tran, 10, -tran + 8, toi(m, 0.14));
  // cửa kính tầng 1, biển gỗ, dây đèn vàng
  b.r(-6, -188, 7, 188, "#aeb7bf");
  b.r(-4, -184, 3, 180, "#e4f2f6");
  b.r(-14, -104, 5, 34, "#8c97a6", 2);
  const y = TANG[1] + 6;
  b.r(150, y, 560, 30, "#6a4127", 3);
  for (let i = 0; i < 3; i++) b.r(150, y + 8 + i * 8, 560, 1.3, "#54311c");
  b.o(172, y + 15, 9, "#fff6e6", 7);
  b.o(172, y + 15, 6.5, "#5b3421", 5);
  b.chu("Café 448 Tây Sơn", 430, y + 17, 24, "#fff");
  b.o(688, y + 15, 9, "#fff6e6", 7);
  b.o(688, y + 15, 6.5, "#5b3421", 5);
  for (let i = 0; i < 27; i++) {
    const px = 10 + i * 36.6,
      py = TANG[1] + 41 + S(i * 1.57) * 2.5;
    if (i < 26) b.cong("#3a2a22", 1.3, [px, py - 5], [px + 18, py + 3], [px + 36.6, TANG[1] + 36 + S((i + 1) * 1.57) * 2.5]);
    b.o(px, py, 7, "rgb(255 205 90/.28)");
    b.o(px, py, 2.8, "#ffd257");
  }
}
function cauThang(c, b) {
  {
    const y = 0,
      g = -126,
      h = TANG[1];
    b.r(1004, h + 6, 96, 26, "#5e2b1c");
    b.r(964, y - 222, 136, 222, "rgb(20 10 5/.12)");
    const doan = (x1, y1, x2, y2) => {
      for (let i = 0; i < 9; i++) {
        const k = i / 9,
          x = x1 + (x2 - x1) * k,
          yy = y1 + (y2 - y1) * k;
        b.r(Math.min(x, x + (x2 - x1) / 9) - 9, yy - (y1 - y2) / 9, 28, 4, "#a8764a", 1);
      }
      b.n("#5c3826", 7, [x1, y1 + 3], [x2, y2 + 3]);
    };
    doan(1075, g, 985, h);
    b.r(1056, g, 44, 7, "#a8764a", 1);
    doan(985, y, 1075, g);
    b.n("#d9c7a8", 3, [985, y - 40], [1078, g - 40]);
    for (const k of [0, 0.33, 0.66, 1]) b.n("#d9c7a8", 2, [985 + 90 * k, y - 40 - 126 * k], [985 + 90 * k, y - 126 * k]);
  }
}
function phoTruoc(c, b, q) {
  b.bong(-85, 3, 26);
  b.r(-114, -128, 58, 128, "#f4c430", 3);
  b.r(-114, -128, 58, 26, "#7a2e1f", 3);
  b.chu("CAFÉ", -85, -114, 14, "#ffe9a8");
  ["Nước ép", "Sinh tố", "Trà", "Sữa chua"].forEach((x, i) => b.chu(x, -85, -88 + i * 18, 10, "#5b2415"));
  b.o(-85, -14, 8, "#c8403c");
  b.o(-82, -20, 3, "#4f8a4c");
}
export function drawBack(c, { minutes }) {
  const b = but(c),
    q = { s: { phut: minutes, troi: "nang" } },
    { x, y, width, height } = VIEW;
  troiVaPho(c, b, q, [x, y, x + width, y + height]);
  tang2(c, b, q);
  tang1(c, b, q);
  cauThang(c, b);
  tuongNgoai(b, q);
  banCong(c, b, q);
  phoTruoc(c, b, q);
}
export function drawFront(c) {
  const b = but(c);
  quayTruoc(c, b);
  banCongTruoc(c, b);
}
