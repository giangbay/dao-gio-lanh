// Hoạt hoạ 2D: mỗi đoạn là một hàm theo thời gian (giây), trả về hình của đúng khoảnh khắc đó.
import { coc, coLat, COLORS, DEFS, INK, matDat, tiaSang, toLich } from "../../src/social-art/characters.js";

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

export const CLIPS = {
  /** Thứ Hai rơi trúng đầu, cô Lật ngã; ly cà phê tới, cô Lật bật dậy. */
  thuHai: {
    seconds: 7,
    frame(t, { chu = ["Chủ nhật.", "Thứ Hai.", "Cà phê."], so = "4" } = {}) {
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
        ? toLich({ so }, { x: 540, y: -200 + drop * 660, s: 0.95, rot: -8 })
        : kick < 1 ? toLich({ so }, { x: 700 + 240 * easeOut(span(t, hit, hit + 0.5)) + kick * 700, y: 460 + 470 * bounce(span(t, hit, hit + 0.7)) - Math.sin(kick * Math.PI) * 420, s: 0.95, rot: -8 + 20 * span(t, hit, hit + 0.6) + kick * 260 }) : "";
      const cup = t < 2.9 ? "" : coc({ mat: t > up ? "nham" : "mo", mieng: "cuoi", mau: COLORS.men, tay: "" }, { x: -260 + 420 * back(span(t, 2.9, 3.5)), y: 972 + 8 * Math.sin(t * 9) * (1 - span(t, 3.4, 3.8)), s: 0.74 });
      const glad = easeOut(span(t, up, up + 0.45));
      const background = t < hit ? COLORS.vang : t < up ? "#c4cede" : COLORS.vang;
      const shake = t > hit && t < hit + 0.3 ? 16 * Math.sin(t * 90) * (1 - span(t, hit, hit + 0.3)) : 0;
      return `<svg viewBox="0 0 1080 1350" style="width:1080px;height:1350px">${DEFS}<rect width="1080" height="1350" fill="${background}"/>
        ${glad > 0 ? `<g opacity="${glad}">${tiaSang({ x: 610, y: 840, rot: t * 9 }, "#ffdd86", 20, 1400)}</g>` : ""}
        <g transform="translate(${shake} 0)">${matDat(ground, 900).replace('d="M-900', 'transform="translate(540 0)" d="M-900')}
        ${word(chu[0], 250, 176, INK, t < hit ? span(t, 0.1, 0.4) : 0)}${word(chu[1], 250, 190, INK, t >= hit && t < up ? span(t, hit, hit + 0.22) : 0, -3)}${word(chu[2], 250, 200, COLORS.do, t >= up ? span(t, up, up + 0.3) : 0)}
        ${coLat({ nghieng: angle, ...mood }, { x: 540 + 320 * easeOut(span(t, hit, hit + 0.45)) - 220 * easeOut(span(t, up, up + 0.8)), y: ground - 167, s: 0.85 })}${cup}${calendar}</g>
        ${t > 5.2 ? `<g opacity="${span(t, 5.2, 5.6)}"><text x="540" y="1200" text-anchor="middle" font-family="Be Vietnam Pro" font-weight="700" font-size="44" fill="${INK}">Đổ thì đổ. Uống xong lại đứng.</text><rect x="466" y="1236" width="148" height="68" rx="15" fill="${INK}"/><rect x="471" y="1241" width="138" height="58" rx="12" fill="${COLORS.men}"/><text x="540" y="1286" text-anchor="middle" font-family="Bricolage Grotesque Variable" font-weight="800" font-size="46" fill="#fff">448</text></g>` : ""}</svg>`;
    },
  },
};
