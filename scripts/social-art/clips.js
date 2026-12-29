// Hoạt hoạ 2D: mỗi đoạn là một hàm theo thời gian (giây), trả về hình của đúng khoảnh khắc đó.
import { baoThuc, coc, coLat, COLORS, DEFS, INK, ly, matDat, phin, tiaSang, toLich } from "../../src/social-art/characters.js";

const clamp = (value) => Math.min(1, Math.max(0, value));
const span = (t, from, to) => clamp((t - from) / (to - from));
const easeIn = (v) => v * v * v;
const easeOut = (v) => 1 - (1 - v) ** 3;
const back = (v) => 1 + 2.7 * (v - 1) ** 3 + 1.7 * (v - 1) ** 2;
function bounce(v) {
  if (v < 1 / 2.75) return 7.5625 * v * v;
  if (v < 2 / 2.75) return 7.5625 * (v - 1.5 / 2.75) ** 2 + 0.75;
  if (v < 2.5 / 2.75) return 7.5625 * (v - 2.25 / 2.75) ** 2 + 0.9375;
  return 7.5625 * (v - 2.625 / 2.75) ** 2 + 0.984375;
}
const word = (text, y, size, fill, shown, angle = 0) => (shown <= 0 ? "" :
  `<text x="540" y="${y}" text-anchor="middle" font-family="Bricolage Grotesque Variable" font-weight="800" font-size="${size}" fill="${fill}" letter-spacing="-3" transform="translate(540 ${y}) scale(${back(shown).toFixed(3)}) rotate(${angle}) translate(-540 ${-y})">${text}</text>`);

/** Câu chốt và biển số nhà ở chân hình. */
const sign = (text, shown, ink = INK) => (shown <= 0 ? "" : `<g opacity="${shown}"><text x="540" y="1200" text-anchor="middle" font-family="Be Vietnam Pro" font-weight="700" font-size="44" fill="${ink}">${text}</text><rect x="466" y="1236" width="148" height="68" rx="15" fill="${INK}"/><rect x="471" y="1241" width="138" height="58" rx="12" fill="${COLORS.men}"/><text x="540" y="1286" text-anchor="middle" font-family="Bricolage Grotesque Variable" font-weight="800" font-size="46" fill="#fff">448</text></g>`);
/** Nền và mặt đất chung cho mọi phim. */
const stage = (background, inside, ground = 1080) => `<svg viewBox="0 0 1080 1350" style="width:1080px;height:1350px">${DEFS}<rect width="1080" height="1350" fill="${background}"/>${inside}${matDat(ground, 900).replace('d="M-900', 'transform="translate(540 0)" d="M-900')}</svg>`;

export const CLIPS = {
  /** Tờ lịch rơi trúng đầu, cô Lật ngã; ly cà phê tới, cô Lật bật dậy. `thu` đổi được: "Thứ Sáu", "Mùng 6"… */
  thuHai: {
    seconds: 7,
    frame(t, { thu = "Thứ Hai", chu = ["Chủ nhật.", `${thu}.`, "Cà phê."], so = "4", loi = "Đổ thì đổ. Uống xong lại đứng." } = {}) {
      const ground = 1080;
      const hit = 1.7;
      const up = 4.1;
      let angle = 5 * Math.sin(t * 3.2);
      if (t > hit) angle = -98 * bounce(span(t, hit, hit + 0.75));
      if (t > up) angle = -98 * Math.exp(-1.9 * (t - up)) * Math.cos(8.4 * (t - up));
      const isDown = t > hit && t < up + 0.08;
      const mood = isDown ? { mat: "x", mieng: "luoi" } : t >= up ? { mat: "sao", mieng: "ha" } : { mat: "nham", mieng: "cuoi" };
      const drop = easeIn(span(t, hit - 0.42, hit));
      const kick = span(t, up + 0.05, up + 0.75);
      const calendar = t < hit - 0.42 ? "" : t < hit
        ? toLich({ thu, so }, { x: 540, y: -200 + drop * 660, s: 0.95, rot: -8 })
        : kick < 1 ? toLich({ thu, so }, { x: 700 + 240 * easeOut(span(t, hit, hit + 0.5)) + kick * 700, y: 460 + 470 * bounce(span(t, hit, hit + 0.7)) - Math.sin(kick * Math.PI) * 420, s: 0.95, rot: -8 + 20 * span(t, hit, hit + 0.6) + kick * 260 }) : "";
      const cup = t < 2.9 ? "" : coc({ mat: t > up ? "nham" : "mo", mieng: "cuoi", mau: COLORS.men, tay: "" }, { x: -260 + 420 * back(span(t, 2.9, 3.5)), y: 972 + 8 * Math.sin(t * 9) * (1 - span(t, 3.4, 3.8)), s: 0.74 });
      const glad = easeOut(span(t, up, up + 0.45));
      const background = t < hit ? COLORS.vang : t < up ? "#c4cede" : COLORS.vang;
      const shake = t > hit && t < hit + 0.3 ? 16 * Math.sin(t * 90) * (1 - span(t, hit, hit + 0.3)) : 0;
      return `<svg viewBox="0 0 1080 1350" style="width:1080px;height:1350px">${DEFS}<rect width="1080" height="1350" fill="${background}"/>
        ${glad > 0 ? `<g opacity="${glad}">${tiaSang({ x: 610, y: 840, rot: t * 9 }, "#ffdd86", 20, 1400)}</g>` : ""}
        <g transform="translate(${shake} 0)">${matDat(ground, 900).replace('d="M-900', 'transform="translate(540 0)" d="M-900')}
        ${word(chu[0], 250, 176, INK, t < hit ? span(t, 0.1, 0.4) : 0)}${word(chu[1], 250, 190, INK, t >= hit && t < up ? span(t, hit, hit + 0.22) : 0, -3)}${word(chu[2], 250, 200, COLORS.do, t >= up ? span(t, up, up + 0.3) : 0)}
        ${coLat({ nghieng: angle, ...mood }, { x: 540 + 320 * easeOut(span(t, hit, hit + 0.45)) - 220 * easeOut(span(t, up, up + 0.8)), y: ground - 167, s: 0.85 })}${cup}${calendar}</g>
        ${sign(loi, span(t, 5.2, 5.6))}</svg>`;
    },
  },
  /** Hứa dậy sớm, chuông reo mỗi lúc một muộn, cô Lật nằm im tới khi cà phê tới. */
  dayMuon: {
    seconds: 8,
    frame(t, { chu = ["Năm mới.", "Dậy sớm."], gio = ["6:00", "7:00", "8:00"], chot = "Dậy rồi.", loi = "Dậy muộn vẫn kịp ly đầu." } = {}) {
      const [night, ring, up] = [2.4, 3.1, 6];
      const rung = t < ring ? -1 : Math.min(gio.length - 1, Math.floor((t - ring) / ((up - ring) / gio.length)));
      const since = (t - ring) % ((up - ring) / gio.length);
      const asleep = t >= night && t < up;
      const angle = t < night ? 5 * Math.sin(t * 3.2) : t < up ? 96 * easeOut(span(t, night, night + 0.6)) + (rung >= 0 && since < 0.45 ? 5 * Math.sin(since * 40) : 0) : 96 * Math.exp(-1.9 * (t - up)) * Math.cos(8.4 * (t - up));
      const mood = asleep ? { mat: "nham", mieng: rung >= 0 && since < 0.45 ? "ngang" : "o" } : t >= up ? { mat: "mo", mieng: "ha" } : { mat: "sao", mieng: "ha" };
      const shaking = rung >= 0 && t < up && since < 0.6;
      const clock = t < 1.2 || t > up ? "" : baoThuc({ gio: rung < 0 ? gio[0] : gio[rung], reo: shaking, mat: shaking ? "x" : rung >= 0 ? "luom" : "mo", mieng: shaking ? "ha" : rung >= 0 && t < up ? "ngang" : "cuoi" },
        { x: 230 - 520 * easeIn(span(t, up - 0.55, up - 0.15)), y: 886 - 420 * (1 - bounce(span(t, 1.2, 1.9))) * (t < 1.9 ? 1 : 0) - (shaking ? 16 * Math.abs(Math.sin(since * 30)) : 0), s: 0.8, rot: shaking ? 7 * Math.sin(since * 60) : 0 });
      const cup = t < up - 0.3 ? "" : coc({ mat: "mo", mieng: "cuoi", mau: COLORS.men, tay: "" }, { x: -260 + 480 * back(span(t, up - 0.3, up + 0.15)), y: 972, s: 0.8 });
      const ink = asleep ? "#fff" : INK;
      const line = t < 1.2 ? word(chu[0], 260, 176, ink, span(t, 0.1, 0.4)) : t < night ? word(chu[1], 260, 176, ink, span(t, 1.2, 1.5))
        : rung >= 0 && t < up ? word(`${gio[rung]}.`, 260, 210, ink, span(since, 0, 0.2), -3) : t >= up ? word(chot, 260, 190, COLORS.do, span(t, up, up + 0.3)) : "";
      return stage(asleep ? COLORS.men : COLORS.vang, `${line}${clock}${coLat({ nghieng: angle, ...mood }, { x: 660 - 260 * easeOut(span(t, night, night + 0.6)) + 270 * easeOut(span(t, up, up + 0.8)), y: 913, s: 0.85 })}${cup}${sign(loi, span(t, 6.8, 7.2))}`);
    },
  },
  /** Ngồi canh phin: đếm từng giọt, tới giọt 448 thì đầy ly. */
  canhPhin: {
    seconds: 8,
    frame(t, { mo = "Canh phin.", chu = ["Giọt 1.", "Giọt 2.", "Giọt 3."], cuoi = "Giọt 448.", loi = "Ngon thì phải chờ." } = {}) {
      const [slow, rush, full] = [1.2, 3.6, 5.6];
      const count = Math.min(chu.length - 1, Math.floor(t / slow));
      const since = t < rush ? t % slow : (t - rush) % 0.16;
      const fall = t < rush ? easeIn(span(since, 0.1, 0.5)) : t < full ? span(since, 0, 0.16) : 1;
      const level = 0.06 + 0.02 * span(t, 0.5, rush) + 0.78 * span(t, rush, full);
      const done = t >= full;
      const drop = fall < 1 ? `<path d="M760 ${636 + fall * 190}c18 26 13 41 0 41s-18 -15 0 -41z" fill="${COLORS.nau}" stroke="${INK}" stroke-width="6"/>` : "";
      const mood = done ? { mat: "sao", mieng: "ha" } : t < rush ? { mat: t % slow < 0.6 ? "tron" : "lim", mieng: "o" } : { mat: "tron", mieng: "run", moHoi: true };
      const text = t < rush ? (since < 0.4 ? word(count ? chu[count - 1] : mo, 230, 176, INK, count ? 1 : span(t, 0, 0.15)) : word(chu[count], 230, 176, INK, span(since, 0.4, 0.6) || 0.01)) : !done ? word(`Giọt ${Math.min(447, Math.round(3 + 444 * easeIn(span(t, rush, full))))}.`, 230, 176, INK, 1) : word(cuoi, 230, 190, COLORS.do, span(t, full, full + 0.3));
      return stage(done ? COLORS.vang : COLORS.menNhat, `${done ? tiaSang({ x: 760, y: 860, rot: t * 9 }, "#ffdd86", 20, 1400) : ""}${text}${drop}
        ${ly({ lop: [[COLORS.kem, 0.16], [COLORS.nau, level]], chan: false, tay: done ? "gio" : "xuong", mat: done ? "sao" : "mo", mieng: done ? "ha" : "cuoi" }, { x: 760, y: 940, s: 0.8 })}
        ${phin({ giot: false, mat: done ? "nham" : t < rush ? "lim" : "x", mieng: done ? "cuoi" : "ngang" }, { x: 760, y: 560 - (t >= rush && !done ? 5 * Math.abs(Math.sin(t * 40)) : 0), s: 0.72 })}
        ${coLat({ nghieng: done ? 12 * Math.sin((t - full) * 7) * Math.exp(-0.8 * (t - full)) : 9 + 7 * span(t, 0.4, rush), ...mood }, { x: 300, y: 929, s: 0.75 })}${sign(loi, span(t, 6.4, 6.8))}`);
    },
  },
};
