// Nhân vật vẽ bằng khớp xương: một bộ xương, nhiều dáng. Gốc toạ độ là chân, mặt nhìn sang phải. Chỉ dùng trong scripts/make-shop-scene.mjs.
export const DA = ["#f3cfae", "#e6b48c", "#d39a6d", "#b97f55"];
export const MAU_TOC = ["#1f1a1c", "#3b2620", "#6d4028", "#8d8f98"];
export const MAU_AO = ["#1f3a63", "#a8343d", "#e2a72e", "#2f6e57", "#f2efe8", "#5a4a86", "#d9738a", "#3b3f47"];
// kieu: 0 tóc ngắn, 1 rẽ ngôi, 2 tóc dài, 3 ngang vai, 4 búi cao, 5 xoăn. phu: 0 không, 1 kính, 2 tai nghe, 3 mũ lưỡi trai.
export const GOC = { da: 0, toc: 0, kieu: 1, ao: 0, phu: 1 };

const S = Math.sin,
  C = Math.cos;

/** Mỗi dáng trả về: hy (độ cao hông), ng (ngả người), tt (tay trước), ts (tay sau), ct (chân trước), cs (chân sau). Góc 0 là buông thẳng, dương là đưa ra trước. */
const DANG = {
  stand: (t) => ({ hy: 36, tho: S(t * 2) * 0.6, tt: [0.12, 0.2], ts: [-0.12, 0.2], ct: [0.06, 0], cs: [-0.06, 0] }),
  sit: (t) => ({ hy: 21, tho: S(t * 1.8) * 0.5, tt: [0.6, 0.75], ts: [0.75, 0.65], ct: [1.45, 1.42], cs: [1.3, 1.3] }),
  sip: (t) => {
    const k = S(t * 0.9) > 0.55 ? 1 : 0;
    return { ...DANG.sit(t), tt: k ? [1.25, 1.75] : [0.75, 0.75], do: k ? "ly" : null, ngua: k ? -0.08 : 0 };
  },
  phone: (t) => ({ ...DANG.sit(t), tt: [0.55, 1.55], ts: [0.4, 0.8], do: "dienthoai", ngua: 0.14 }),
  brew: (t) => ({ ...DANG.stand(t), tt: [0.9 + S(t * 10) * 0.13, 0.9], ts: [0.75 + C(t * 7) * 0.1, 0.8], do: "caphe" }),
};
export function veNguoi(c, look, ten, t, { h = 1, di = false, tapde = null, vui = 0 } = {}) {
  const p = DANG[ten](t, di),
    da = DA[look.da] ?? DA[0],
    toc = MAU_TOC[look.toc] ?? MAU_TOC[0],
    ao = MAU_AO[look.ao] ?? MAU_AO[0],
    quan = look.quan ?? "#2b3550";
  c.save();
  c.scale(h, 1);
  c.lineCap = "round";
  c.lineJoin = "round";
  const hong = { x: 0, y: -p.hy },
    ng = p.ng ?? 0,
    vai = { x: hong.x + S(ng) * 31, y: hong.y - C(ng) * 31 + (p.tho ?? 0) },
    dau = { x: vai.x + S(ng) * 20 + 1.5, y: vai.y - 21 };
  const chi = (m, r, goc, [a, b], l1, l2) => {
    const k = { x: goc.x + S(a) * l1, y: goc.y + C(a) * l1 },
      e = { x: k.x + S(a - b) * l2, y: k.y + C(a - b) * l2 };
    c.strokeStyle = m;
    c.lineWidth = r;
    c.beginPath();
    c.moveTo(goc.x, goc.y);
    c.lineTo(k.x, k.y);
    c.lineTo(e.x, e.y);
    c.stroke();
    return e;
  };
  const canh = (goc, [a, b], sau) => {
    const k = { x: goc.x + S(a) * 14, y: goc.y + C(a) * 14 },
      e = { x: k.x + S(a + b) * 14, y: k.y + C(a + b) * 14 };
    c.strokeStyle = sau ? toi(da, 0.12) : da;
    c.lineWidth = 6.5;
    c.beginPath();
    c.moveTo(k.x, k.y);
    c.lineTo(e.x, e.y);
    c.stroke();
    c.strokeStyle = sau ? toi(ao, 0.2) : ao;
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(goc.x, goc.y);
    c.lineTo(k.x, k.y);
    c.lineTo(k.x + (e.x - k.x) * 0.35, k.y + (e.y - k.y) * 0.35);
    c.stroke();
    c.fillStyle = sau ? toi(da, 0.12) : da;
    c.beginPath();
    c.arc(e.x, e.y, 4.3, 0, 7);
    c.fill();
    return e;
  };
  const giay = (e, m) => {
    c.fillStyle = m;
    c.beginPath();
    c.roundRect(e.x - 5, e.y - 3, 14, 7, [4, 5, 2, 2]);
    c.fill();
  };
  if (look.kieu === 2 && !p.lung) {
    c.fillStyle = toi(toc, 0.15);
    c.beginPath();
    c.roundRect(dau.x - 17, dau.y - 8, 20, 36, 9);
    c.fill();
  }
  const ts = p.lung ? null : canh({ x: vai.x + 3, y: vai.y + 5 }, p.ts, true);
  const cs = chi(toi(quan, 0.22), 10, { x: hong.x + 3, y: hong.y }, p.cs, 17, 17);
  giay(cs, "#d8d2c8");
  const ct = chi(quan, 10.5, { x: hong.x - 2, y: hong.y }, p.ct, 17, 17);
  giay(ct, "#f4f0e8");
  // thân
  c.save();
  c.translate(hong.x, hong.y);
  c.rotate(ng);
  const cao = 31 - (p.tho ?? 0),
    than = new Path2D();
  than.moveTo(-11.5, 3);
  than.quadraticCurveTo(-14.5, -cao * 0.55, -11, -cao + 1);
  than.quadraticCurveTo(-5, -cao - 5, 3, -cao - 4);
  than.quadraticCurveTo(12, -cao - 2, 12.5, -cao * 0.5);
  than.quadraticCurveTo(13, -4, 11, 3);
  than.closePath();
  c.fillStyle = ao;
  c.fill(than);
  c.save();
  c.clip(than);
  c.fillStyle = "rgb(0 0 0/.13)";
  c.fillRect(-16, -44, 9, 52);
  c.fillStyle = "rgb(255 255 255/.12)";
  c.fillRect(7, -44, 9, 52);
  if (tapde) {
    c.fillStyle = tapde;
    if (p.lung) {
      c.fillRect(-12, -12, 26, 3);
    } else {
      c.fillRect(-6, -22, 22, 28);
      c.fillRect(2, -36, 3, 16);
      c.fillStyle = "rgb(255 255 255/.55)";
      c.fillRect(3, -14, 8, 6);
    }
  }
  c.restore();
  c.restore();
  // cổ, đầu
  c.strokeStyle = toi(da, 0.14);
  c.lineWidth = 8;
  c.beginPath();
  c.moveTo(vai.x + 1, vai.y - 2);
  c.lineTo(dau.x - 1, dau.y + 10);
  c.stroke();
  c.save();
  c.translate(dau.x, dau.y);
  c.rotate((p.ngua ?? 0) + ng * 0.4);
  veDau(c, look, da, toc, t, p, vui);
  c.restore();
  if (p.lung) {
    canh({ x: vai.x - 10, y: vai.y + 5 }, [-0.35, 0.5], false);
    canh({ x: vai.x + 11, y: vai.y + 5 }, [0.35, -0.5], false);
  } else {
    const e = canh({ x: vai.x - 3, y: vai.y + 5 }, p.tt, false);
    if (p.do) veDo(c, p.do, e, ts, t);
  }
  c.restore();
}
function veDau(c, look, da, toc, t, p, vui) {
  const k = look.kieu,
    nham = p.nham || t % 4.1 < 0.13;
  if (k === 4) {
    c.fillStyle = toc;
    c.beginPath();
    c.arc(-3, -20, 7.5, 0, 7);
    c.fill();
  }
  if (k === 3 || k === 2) {
    c.fillStyle = toi(toc, 0.12);
    c.beginPath();
    c.roundRect(-17.5, -10, 24, k === 3 ? 25 : 22, 10);
    c.fill();
  }
  c.fillStyle = da;
  c.beginPath();
  c.ellipse(1, 0, 15, 16, 0, 0, 7);
  c.fill();
  if (p.lung) {
    c.fillStyle = toc;
    c.beginPath();
    c.ellipse(0, -2, 16, 16.5, 0, 0, 7);
    c.fill();
    if (k === 2) {
      c.beginPath();
      c.roundRect(-14, -4, 28, 36, 10);
      c.fill();
    }
    return;
  }
  c.fillStyle = toi(da, 0.1);
  c.beginPath();
  c.ellipse(-7, 2.5, 3, 4, 0, 0, 7);
  c.fill();
  c.fillStyle = "rgb(232 110 96/.28)";
  c.beginPath();
  c.arc(1.5, 6, 3, 0, 7);
  c.arc(13, 6, 2.4, 0, 7);
  c.fill();
  // tóc
  c.fillStyle = toc;
  c.beginPath();
  if (k === 0) {
    c.moveTo(-15, 3);
    c.bezierCurveTo(-20, -20, 2, -25, 13, -14);
    c.bezierCurveTo(16, -11, 16, -7, 15.5, -6);
    c.bezierCurveTo(8, -9, 1, -9, -5, -7);
    c.bezierCurveTo(-8, -4, -9, -1, -10, 3);
  } else if (k === 1) {
    c.moveTo(-15, 4);
    c.bezierCurveTo(-21, -21, 4, -27, 15, -15);
    c.bezierCurveTo(18, -11, 17, -6, 16, -4);
    c.bezierCurveTo(14, -11, 8, -10, 3, -12);
    c.bezierCurveTo(-2, -6, -7, -6, -9.5, 3);
  } else if (k === 5) {
    for (const [x, y, r] of [
      [-12, -3, 7],
      [-10, -11, 8],
      [-2, -16, 8.5],
      [7, -15, 7.5],
      [13, -10, 6],
    ]) {
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, 7);
    }
  } else {
    c.moveTo(-15.5, 7);
    c.bezierCurveTo(-21, -21, 5, -26, 14, -14);
    c.bezierCurveTo(17, -10, 16.5, -5, 16, -3);
    c.bezierCurveTo(10, -8, 4, -9, -1, -13);
    c.bezierCurveTo(-4, -7, -8, -5, -9.5, 7);
  }
  c.fill();
  c.fillStyle = "rgb(255 255 255/.13)";
  c.beginPath();
  c.ellipse(2, -15, 7, 2.2, -0.15, 0, 7);
  c.fill();
  // mắt, miệng
  c.strokeStyle = c.fillStyle = "#241a18";
  c.lineWidth = 1.7;
  if (nham) {
    c.beginPath();
    c.moveTo(1.6, 0.5);
    c.quadraticCurveTo(4, 2.4, 6.4, 0.5);
    c.moveTo(10, 0.5);
    c.quadraticCurveTo(12, 2.2, 14, 0.5);
    c.stroke();
  } else {
    c.beginPath();
    c.ellipse(4, 0, 1.9, 2.5, 0, 0, 7);
    c.ellipse(12, 0, 1.7, 2.4, 0, 0, 7);
    c.fill();
  }
  c.beginPath();
  c.strokeStyle = "#8c3f36";
  if (p.noi && S(t * 11) > -0.2) {
    c.fillStyle = "#8c3f36";
    c.ellipse(8.5, 8.6, 2.6, 2.4, 0, 0, 7);
    c.fill();
  } else if (vui < 0) {
    c.moveTo(5.5, 10);
    c.quadraticCurveTo(8.5, 7.4, 11.5, 10);
    c.stroke();
  } else {
    const s = p.cuoi || vui > 0 ? 3.6 : 1.8;
    c.moveTo(5, 8);
    c.quadraticCurveTo(8.5, 8 + s, 12, 8);
    c.stroke();
  }
  if (look.phu === 1) {
    c.strokeStyle = "#2a2422";
    c.lineWidth = 1.6;
    c.fillStyle = "rgb(255 255 255/.28)";
    c.beginPath();
    c.arc(4, 0, 4.9, 0, 7);
    c.moveTo(16.6, 0);
    c.arc(12, 0, 4.6, 0, 7);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(-1, 0);
    c.lineTo(-7, -1);
    c.stroke();
  }
  if (look.phu === 2) {
    c.strokeStyle = "#e7e2d8";
    c.lineWidth = 3.4;
    c.beginPath();
    c.arc(-1, -2, 17.5, -2.9, -0.55);
    c.stroke();
    c.fillStyle = "#c8403c";
    c.beginPath();
    c.roundRect(-13, -4, 9, 13, 4);
    c.fill();
  }
  if (look.phu === 3) {
    c.fillStyle = look.mu ?? "#c8403c";
    c.beginPath();
    c.moveTo(-16.5, -5);
    c.bezierCurveTo(-18, -25, 14, -27, 15, -7);
    c.lineTo(27, -4.5);
    c.quadraticCurveTo(27, -1.5, 22, -2);
    c.lineTo(-16.5, -4);
    c.fill();
    c.fillStyle = "rgb(0 0 0/.18)";
    c.fillRect(-16, -7, 32, 3);
  }
}
function veDo(c, ten, e, sau, t) {
  c.save();
  c.translate(e.x, e.y);
  const hop = (x, y, w, h, m, r = 1.5) => {
    c.fillStyle = m;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  if (ten === "ly") {
    hop(-3, -12, 10, 13, "#fffaf0", 2);
    hop(-3, -8, 10, 9, "#7a4a2c", 2);
    hop(-4, -13.5, 12, 3, "#e9dfcc", 1.5);
  }
  if (ten === "dienthoai") hop(-1, -11, 7, 13, "#20242c", 2);
  if (ten === "caphe") {
    hop(-3, -11, 11, 12, "#cfd6df", 2);
    hop(-4, -13, 13, 3, "#8c97a6", 1);
  }
  c.restore();
}
/** Làm tối một màu dạng #rrggbb. */
export function toi(m, k) {
  const n = parseInt(m.slice(1), 16),
    f = (v) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v * (1 - k) : v + (255 - v) * -k)));
  return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, "0")}`;
}
