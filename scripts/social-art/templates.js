// Khung hình cho bài mạng xã hội. Mỗi khung nhận `hinh` (nội dung đọc từ tệp JSON) và trả về HTML vừa khít khổ ảnh.
import { CAST, COLORS, DEFS, INK } from "../../src/social-art/characters.js";

const C = COLORS;
export const SIZES = { doc: [1080, 1350], ngang: [1200, 900], bia: [1200, 800], doan: [1080, 1920] };
const color = (name, other) => C[name] ?? name ?? other;
/** Nền tối thì chữ tự chuyển sang trắng (độ sáng dưới 45%). */
const onDark = (name) => { const [, r, g, b] = /^#(..)(..)(..)$/.exec(color(name) ?? "") ?? []; return r ? (parseInt(r, 16) * 0.3 + parseInt(g, 16) * 0.59 + parseInt(b, 16) * 0.11) / 255 < 0.45 : false; };
const safe = (text = "") => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replace(/\*([^*]+)\*/g, "<em>$1</em>").replaceAll("\n", "<br>");

/** Nhân vật trong một cảnh: [{ ai: "coLat", x, y, s, rot, …tính nết }]. `ve` cho phép đội tự vẽ thêm đồ vật bằng SVG. */
const cast = (people = []) => people.map(({ ai, ve, x, y, s, rot, ...mood }) => (ve ? `<g transform="translate(${x ?? 0} ${y ?? 0}) rotate(${rot ?? 0}) scale(${s ?? 1})">${ve}</g>` : CAST[ai]({ x, y, s, rot }, mood))).join("");
const scene = (people, box = "-500 -420 1000 840", extra = "") => `<svg viewBox="${box}" preserveAspectRatio="xMidYMid meet">${DEFS}${extra}${cast(people)}</svg>`;

export const CSS = `
*{box-sizing:border-box;margin:0}
body{width:var(--w);height:var(--h);overflow:hidden;background:#fff;color:${INK};font-family:"Be Vietnam Pro",sans-serif;-webkit-font-smoothing:antialiased}
.to{position:relative;width:var(--w);height:var(--h);display:flex;flex-direction:column;overflow:hidden}
svg{display:block;width:100%;height:100%;overflow:visible}
h1,h2,.lon{font-family:"Bricolage Grotesque Variable";font-weight:800;letter-spacing:-.025em;line-height:1.14;text-wrap:balance}
em{font-style:normal;color:${C.do}}
.bien{position:absolute;z-index:5;right:40px;bottom:36px;display:flex;align-items:center;gap:16px;font:700 27px/1.15 "Be Vietnam Pro"}
.bien b{padding:7px 17px 9px;border-radius:13px;background:${C.men};color:#fff;font:800 42px/1 "Bricolage Grotesque Variable";box-shadow:inset 0 0 0 4px ${C.men},inset 0 0 0 7px #fff,0 0 0 5px ${INK}}
.bien.trai{right:auto;left:40px}.bien.sang{color:#fff}
.hat{position:absolute;inset:0;z-index:9;pointer-events:none;mix-blend-mode:multiply;opacity:.2;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='260' height='260'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .1 0 0 0 0 .1 0 0 0 0 .2 0 0 0 .9 -.32'/%3E%3C/filter%3E%3Crect width='260' height='260' filter='url(%23n)'/%3E%3C/svg%3E")}
/* Hai khung */
.hai{height:100%;display:grid;gap:12px;background:${INK};padding:12px;grid-template-rows:1fr 1fr}
.hai section{position:relative;overflow:hidden;display:grid;grid-template-columns:1fr .95fr;align-items:center;border-radius:26px}
.hai section>div{position:relative;z-index:2;padding:0 0 26px 50px}.hai .lon small{display:inline-block;margin-bottom:22px;padding:9px 22px 11px;border-radius:14px;background:${INK};color:#fff;font:800 40px/1 "Bricolage Grotesque Variable";letter-spacing:0}
.ngang .hai{grid-template-rows:1fr;grid-template-columns:1fr 1fr}.ngang .hai section{grid-template-columns:1fr;grid-template-rows:auto 1fr}.ngang .hai section>div{padding:40px 36px 0}.ngang .hai .lon small{font-size:32px;margin-bottom:14px}
/* Đuổi hình bắt chữ */
.do{padding:64px 56px 130px;gap:34px}.do h1{font-size:104px}.do>p{font-size:37px;font-weight:600;line-height:1.35}
.do .hang{flex:1;display:flex;align-items:center;justify-content:center;gap:18px;min-height:0}
.do .the{flex:1;height:100%;max-height:640px;border:9px solid ${INK};border-radius:34px;background:${C.giay};overflow:hidden}
.do .cong{font:800 88px/1 "Bricolage Grotesque Variable"}
.do .o{display:flex;justify-content:center;gap:42px}.do .o span{display:flex;gap:12px}.do .o i{width:84px;height:104px;border:8px solid ${INK};border-radius:14px;background:#fff}
.ngang .do{padding:44px 48px 112px;gap:22px}.ngang .do h1{font-size:74px}.ngang .do>p{font-size:28px}.ngang .do .o i{width:46px;height:56px}
/* Bình chọn */
.chon{height:100%}.chon>.a,.chon>.b{position:absolute;inset:0}.chon .a{background:var(--a)}.chon .b{background:var(--b);clip-path:polygon(0 56%,100% 44%,100% 100%,0 100%)}
.chon svg{position:absolute}.chon h2{position:absolute;z-index:3;font-size:112px}.chon p{position:absolute;z-index:3;font:600 38px/1.32 "Be Vietnam Pro"}
.chon .cau{position:absolute;z-index:4;left:50%;top:50%;padding:20px 34px 24px;border:9px solid ${INK};border-radius:26px;background:#fff;transform:translate(-50%,-50%) rotate(-6.5deg);font-size:50px;white-space:nowrap}
.ngang .chon .b{clip-path:polygon(56% 0,100% 0,100% 100%,44% 100%)}.ngang .chon h2{font-size:80px}.ngang .chon p{font-size:29px}.ngang .chon .cau{font-size:38px;top:15%;transform:translate(-50%,-50%) rotate(-3deg)}
/* Một câu to */
.cau1{padding:72px 64px 0}.cau1 h1{position:relative;z-index:2}.cau1 p{position:relative;z-index:2;margin-top:26px;font-size:40px;font-weight:600;line-height:1.35;max-width:23em}
.cau1 .hinh{position:relative;flex:1;min-height:0;margin:0 -64px 112px}
.ngang .cau1{padding:0 0 0 60px;display:grid;grid-template-columns:1.05fr 1fr;align-items:center}.ngang .cau1 .chu{padding-bottom:0}.ngang .cau1 .hinh{margin:0;height:var(--h)}.ngang .cau1 p{font-size:30px}
/* Bảng đánh dấu */
.bang{padding:56px 52px 124px;gap:26px}.bang h1{font-size:88px}.bang>p{font-size:34px;font-weight:600}
.bang ol{flex:1;display:grid;padding:0;list-style:none;gap:12px;grid-template-columns:repeat(3,1fr)}.bang li{position:relative;display:grid;place-items:center;padding:14px;border:8px solid ${INK};border-radius:26px;background:${C.giay};text-align:center;font:700 32px/1.22 "Be Vietnam Pro"}
.bang li.giua{background:${C.vang};align-content:end;font-weight:700}.bang li svg{position:absolute;inset:10px 0 auto;height:66%}
.ngang .bang{padding:40px 44px 104px;gap:16px}.ngang .bang h1{font-size:62px}.ngang .bang li{font-size:24px;border-width:6px;border-radius:18px}.ngang .bang>p{font-size:25px}
`;

const plate = (tone = "") => `<div class="bien ${tone}"><b>448</b><span>448 Tây Sơn, Đống Đa</span></div>`;
const wrap = (kind, background, inside, tone) => `<div class="to ${kind}" style="background:${background}">${inside}${tone === null ? "" : plate(tone)}<i class="hat"></i></div>`;

export const TEMPLATES = {
  /** Meme hai khung: trước và sau, mong đợi và thực tế. */
  haiKhung: ({ khungHinh }, tall) => `<div class="to"><div class="hai">${khungHinh.map(({ nen, mau, moc, chu, canh, hop, co = 84, nenVe = "" }) => `<section style="background:${color(nen)}"><div class="lon" style="color:${color(mau, onDark(nen) ? "#fff" : INK)};font-size:${tall ? co : Math.round(co * 0.6)}px">${moc ? `<small>${safe(moc)}</small><br>` : ""}${safe(chu)}</div>${scene(canh, hop ?? "-290 -450 580 690", nenVe)}</section>`).join("")}</div>${plate("trai")}<i class="hat"></i></div>`,

  /** Đuổi hình bắt chữ: vài hình ghép lại thành tên món, ô trống theo số chữ cái. */
  doVui: ({ tua, dan, nen = "vang", the, dapAn }) => wrap("do", color(nen), `<h1>${safe(tua)}</h1><p>${safe(dan)}</p>
    <div class="hang">${the.map(({ canh, hop, nen: own }) => `<div class="the" style="background:${color(own, C.giay)}">${scene(canh, hop ?? "-260 -300 520 600")}</div>`).join('<span class="cong">+</span>')}</div>
    <div class="o" aria-hidden="true">${dapAn.split(" ").map((word) => `<span>${"<i></i>".repeat([...word].length)}</span>`).join("")}</div>`),

  /** Bình chọn: hai đội chia đôi khung hình. */
  binhChon: ({ cau, a, b }, tall) => {
    const side = (team, first) => {
      const place = tall ? (first ? "left:60px;top:64px" : "right:60px;bottom:190px;text-align:right") : first ? "left:48px;bottom:120px" : "right:48px;bottom:120px;text-align:right";
      const art = tall ? (first ? "width:660px;height:560px;right:-20px;top:20px" : "width:660px;height:560px;left:-20px;bottom:40px") : `width:480px;height:480px;top:130px;${first ? "left:40px" : "right:40px"}`;
      return `<div class="${first ? "a" : "b"}"><svg style="${art}" viewBox="-330 -360 660 680" preserveAspectRatio="xMidYMid meet">${DEFS}${cast(team.canh)}</svg><div style="position:absolute;${place};max-width:${tall ? 520 : 480}px"><h2 style="position:static">${safe(team.ten)}</h2><p style="position:static;margin-top:14px">${safe(team.ly)}</p></div></div>`;
    };
    return `<div class="to"><div class="chon" style="--a:${color(a.nen, C.menNhat)};--b:${color(b.nen, C.vang)}">${side(a, true)}${side(b, false)}<div class="cau lon">${safe(cau)}</div></div>${plate(tall ? "" : "trai")}<i class="hat"></i></div>`;
  },

  /** Một câu to và một nhân vật: câu nói vui, điểm danh, câu hỏi. */
  motCau: ({ chu, phu, nen = "do", mau, canh, hop, co = 128, nenVe = "", bien = "" }, tall) => wrap("cau1", color(nen), `<div class="chu"><h1 style="font-size:${tall ? co : Math.round(co * 0.66)}px;color:${color(mau, onDark(nen) ? "#fff" : INK)}">${safe(chu)}</h1>${phu ? `<p style="color:${color(mau, onDark(nen) ? "#fff" : INK)}">${safe(phu)}</p>` : ""}</div><div class="hinh">${scene(canh, hop ?? "-540 -430 1080 660", nenVe)}</div>`, bien),

  /** Bảng chín ô để đánh dấu, ô giữa là quà của quán. */
  bingo: ({ tua, dan, nen = "menNhat", o }) => wrap("bang", color(nen), `<h1>${safe(tua)}</h1><p>${safe(dan)}</p><ol>${o.map((text, index) => `<li class="${index === 4 ? "giua" : ""}">${index === 4 ? scene([{ ai: "coLat", mat: "sao", mieng: "ha" }], "-230 -430 460 650") : ""}${safe(text)}</li>`).join("")}</ol>`),
};

export function pageOf(hinh, size = "doc") {
  const [width, height] = SIZES[size];
  const tall = height > width;
  return `<div class="khung ${tall ? "" : "ngang"}" style="--w:${width}px;--h:${height}px">${TEMPLATES[hinh.khung](hinh, tall)}</div>`;
}
