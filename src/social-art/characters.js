// Nhân vật và đồ vật vẽ tay cho bài mạng xã hội. Mỗi hàm trả về một đoạn SVG, gốc toạ độ (0, 0) là giữa hình.
// Cô Lật vẽ theo hai con lật đật đỏ trên kệ quầy bar của quán.
export const INK = "#14213d";
export const COLORS = {
  men: "#1d4fa3", menDam: "#153c80", menNhat: "#cfe0fb", do: "#e0332e", doDam: "#a81f25", vang: "#ffc94d", kem: "#fff6e2", giay: "#fffdf7",
  da: "#ffd9bd", hong: "#ff9d93", nau: "#6b3f22", nauNhat: "#c58b57", xanhLa: "#2f9e63", cam: "#ff8a2b", tim: "#6a4bb3", bac: "#c9d3e2", den: INK,
};
const C = COLORS;
const ink = (width = 9) => `stroke="${INK}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;
const line = (d, width = 9) => `<path d="${d}" fill="none" ${ink(width)}/>`;
const at = ({ x = 0, y = 0, s = 1, rot = 0 } = {}, inside) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">${inside}</g>`;

const star = (x, y, r) => {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const k = i % 2 ? r * 0.45 : r;
    return `${(x + k * Math.cos(a)).toFixed(1)},${(y + k * Math.sin(a)).toFixed(1)}`;
  });
  return `<polygon points="${points.join(" ")}" fill="${C.vang}" ${ink(5)}/>`;
};

/** Mắt: mo, nham, x, lim (lim dim), tron (ngạc nhiên), sao, luom (lườm), tim. */
function eye(kind, x, y, side) {
  if (kind === "nham") return line(`M${x - 19} ${y}q19 20 38 0`, 8);
  if (kind === "x") return line(`M${x - 16} ${y - 16}l32 32M${x + 16} ${y - 16}l-32 32`, 9);
  if (kind === "sao") return star(x, y, 27);
  if (kind === "tim") return `<path d="M${x} ${y + 22}c-34-22-26-46-10-46 6 0 10 5 10 9 0-4 4-9 10-9 16 0 24 24-10 46z" fill="${C.do}" ${ink(5)}/>`;
  if (kind === "tron") return `<circle cx="${x}" cy="${y}" r="24" fill="#fff" ${ink(7)}/><circle cx="${x}" cy="${y}" r="7" fill="${INK}"/>`;
  const ball = `<ellipse cx="${x}" cy="${y}" rx="17" ry="22" fill="${INK}"/><circle cx="${x + 6}" cy="${y - 8}" r="6.5" fill="#fff"/>`;
  if (kind === "lim") return `${ball}<path d="M${x - 22} ${y - 26}h44v26h-44z" fill="VAR_SKIN"/>${line(`M${x - 22} ${y}h44`, 8)}`;
  if (kind === "luom") return `<ellipse cx="${x}" cy="${y}" rx="22" ry="20" fill="#fff" ${ink(6)}/><circle cx="${x + 11}" cy="${y + 2}" r="9" fill="${INK}"/><path d="M${x - 24} ${y - 24}h48v18h-48z" fill="VAR_SKIN"/>${line(`M${x - 24} ${y - 6}h48`, 7)}`;
  return `${ball}${line(`M${x + side * 15} ${y - 18}l${side * 11} -9M${x + side * 19} ${y - 7}l${side * 12} -3`, 5)}`;
}

/** Miệng: cuoi, ha (cười to), o, meu, ngang, run (méo xệch), luoi (lè lưỡi). */
function mouth(kind, y) {
  if (kind === "ha") return `<path d="M-30 ${y - 6}h60c0 44-60 44-60 0z" fill="${C.doDam}" ${ink(7)}/><path d="M-14 ${y + 20}q14 -14 28 0q-14 12-28 0z" fill="${C.hong}"/>`;
  if (kind === "o") return `<ellipse cx="0" cy="${y + 6}" rx="12" ry="16" fill="${C.doDam}" ${ink(6)}/>`;
  if (kind === "meu") return line(`M-22 ${y + 12}q22 -22 44 0`, 8);
  if (kind === "ngang") return line(`M-20 ${y + 4}h40`, 8);
  if (kind === "run") return line(`M-28 ${y + 4}q7 -11 14 0t14 0t14 0t14 0`, 7);
  if (kind === "luoi") return `${line(`M-24 ${y}q24 22 48 0`, 8)}<path d="M2 ${y + 11}h20v12a10 10 0 0 1-20 0z" fill="${C.hong}" ${ink(5)}/>`;
  return line(`M-22 ${y}q22 24 44 0`, 8);
}

/** Bộ mặt dùng chung cho mọi nhân vật. */
export function face({ mat = "mo", mieng = "cuoi", cach = 42, y = 0, ma = true, moHoi = false, nuocMat = false, da = C.da } = {}) {
  return `${ma ? `<ellipse cx="${-cach - 22}" cy="${y + 30}" rx="17" ry="11" fill="${C.hong}" opacity=".8"/><ellipse cx="${cach + 22}" cy="${y + 30}" rx="17" ry="11" fill="${C.hong}" opacity=".8"/>` : ""}
    ${eye(mat, -cach, y, -1)}${eye(mat, cach, y, 1)}${mouth(mieng, y + 42)}
    ${moHoi ? `<path d="M${cach + 52} ${y - 52}c20 28 14 44 0 44s-20-16 0-44z" fill="${C.menNhat}" ${ink(5)}/>` : ""}
    ${nuocMat ? `<path d="M${-cach} ${y + 24}c14 22 10 34 0 34s-14-12 0-34z" fill="${C.menNhat}" ${ink(5)}/><path d="M${cach} ${y + 24}c14 22 10 34 0 34s-14-12 0-34z" fill="${C.menNhat}" ${ink(5)}/>` : ""}`.replaceAll("VAR_SKIN", da);
}

/** Cô Lật. Đáy quả cầu ở (0, 190). `nghieng` xoay quanh tâm quả cầu như lật đật thật. */
export function coLat({ nghieng = 0, khan = "", ...mood } = {}, place) {
  return at(place, `<g transform="translate(${((nghieng * Math.PI) / 180) * 150} 0) rotate(${nghieng})">
    <circle cx="0" cy="0" r="190" fill="${C.do}" ${ink(11)}/>
    <path d="M118 -140a184 184 0 0 1 -60 318a230 230 0 0 0 60 -318z" fill="url(#cham-do)"/>
    <path d="M-150 -40q-20 60 14 112" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" opacity=".85"/>
    <g transform="translate(0 30)"><rect x="-82" y="-44" width="164" height="92" rx="16" fill="${C.men}" ${ink(8)}/><rect x="-71" y="-33" width="142" height="70" rx="9" fill="none" stroke="#fff" stroke-width="4"/>
      <text x="0" y="25" text-anchor="middle" font-family="Bricolage Grotesque Variable" font-weight="800" font-size="74" fill="#fff" letter-spacing="1">448</text></g>
    <circle cx="0" cy="-262" r="142" fill="${C.giay}" ${ink(11)}/>
    <path d="M94 -346a130 130 0 0 1 -20 196a176 176 0 0 0 20 -196z" fill="url(#cham-xam)"/>
    <circle cx="0" cy="-254" r="106" fill="${C.da}" ${ink(9)}/>
    <path d="M-104 -272C-92 -352 -30 -362 0 -360C34 -362 94 -350 104 -270C76 -284 60 -306 48 -326C30 -300 -44 -292 -104 -272z" fill="${INK}"/>
    <g transform="translate(0 -238)">${face(mood)}</g>
    ${khan ? `<path d="M-112 -158q112 58 224 0l10 40q-122 62 -244 0z" fill="${khan}" ${ink(9)}/><path d="M58 -112l16 104l56 -14l-26 -102z" fill="${khan}" ${ink(9)}/>` : ""}
    <circle cx="-138" cy="-150" r="42" fill="${C.giay}" ${ink(10)}/><circle cx="138" cy="-150" r="42" fill="${C.giay}" ${ink(10)}/></g>`);
}

const legs = (y, gap = 46) => `${line(`M${-gap} ${y}v52h-26M${gap} ${y}v52h26`, 11)}`;
const arms = (kind, x, y) => ({
  xuong: line(`M${-x} ${y}q-52 24 -44 84M${x} ${y}q52 24 44 84`, 11),
  gio: line(`M${-x} ${y}q-64 -14 -74 -92M${x} ${y}q64 -14 74 -92`, 11),
  chong: line(`M${-x} ${y}q-70 6 -58 52t58 28M${x} ${y}q70 6 58 52t-58 28`, 11),
  chi: line(`M${-x} ${y}q-52 24 -44 84M${x} ${y}q56 -6 112 -44`, 11),
}[kind] ?? "");
const steam = (x, y, color = INK) => `<g fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" opacity=".9"><path d="M${x - 40} ${y}c-22 -30 22 -46 0 -80"/><path d="M${x} ${y - 10}c-22 -34 22 -52 0 -92"/><path d="M${x + 40} ${y}c-22 -30 22 -46 0 -80"/></g>`;

/** Ly thuỷ tinh có mặt: cà phê muối, bạc xỉu, nước ép… `lop` là các lớp từ đáy lên: [màu, tỉ lệ]. */
export function ly({ lop = [[C.nau, 0.62], [C.kem, 0.38]], ongHut = "", tay = "xuong", chan = true, da = false, khoi = false, trai = "", ...mood } = {}, place) {
  const [top, bottom] = [-170, 170];
  const half = (y) => 118 - ((y - top) / (bottom - top)) * 30;
  let y = bottom;
  const layers = lop.map(([color, share]) => {
    const next = y - share * (bottom - top - 22);
    const shape = `<path d="M${-half(y)} ${y}L${half(y)} ${y}L${half(next)} ${next}q-${half(next) / 2} 20 -${half(next)} 0t-${half(next)} 0z" fill="${color}"/>`;
    y = next;
    return shape;
  }).reverse().join("");
  return at(place, `${chan ? legs(bottom - 2) : ""}${arms(tay, 104, 10)}
    ${ongHut ? `<path d="M40 -150L78 -286h52" fill="none" stroke="${INK}" stroke-width="34" stroke-linejoin="round"/><path d="M40 -150L78 -286h52" fill="none" stroke="${ongHut}" stroke-width="17" stroke-linejoin="round"/>` : ""}
    <clipPath id="ly-${Math.round((place?.x ?? 0) * 7 + (place?.y ?? 0))}"><path d="M-118 ${top}H118L88 ${bottom}q-88 22 -176 0z"/></clipPath>
    <path d="M-118 ${top}H118L88 ${bottom}q-88 22 -176 0z" fill="#f3f9ff"/>
    <g clip-path="url(#ly-${Math.round((place?.x ?? 0) * 7 + (place?.y ?? 0))})">${layers}<path d="M70 ${top}h60v360h-86z" fill="url(#cham-toi)"/>
      ${da ? `<g fill="#fff" opacity=".92" ${ink(6)}><rect x="-82" y="-132" width="62" height="62" rx="12" transform="rotate(-14 -51 -101)"/><rect x="14" y="-142" width="60" height="60" rx="12" transform="rotate(17 44 -112)"/></g>` : ""}</g>
    <path d="M-118 ${top}H118L88 ${bottom}q-88 22 -176 0z" fill="none" ${ink(11)}/><path d="M-90 -130l14 190" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".8" fill="none"/>
    ${trai === "cam" ? `<circle cx="112" cy="-170" r="54" fill="${C.cam}" ${ink(9)}/><circle cx="112" cy="-170" r="38" fill="#ffd08a"/>${line("M112 -208v76M74 -170h76M85 -197l54 54M139 -197l-54 54", 5)}` : ""}
    ${khoi ? steam(0, top - 16) : ""}${lop[0][0] === C.nau ? `<ellipse cx="0" cy="46" rx="80" ry="66" fill="${C.kem}" ${ink(6)}/><g transform="translate(0 34) scale(.86)">${face({ da: C.kem, ...mood })}</g>` : `<g transform="translate(0 26) scale(1.02)">${face({ da: lop[0][0], ...mood })}</g>`}`);
}

/** Cốc sứ có quai, bốc khói: trà gừng, trà hoa cúc, cà phê nóng. */
export function coc({ mau = C.men, tay = "chong", chan = true, khoi = true, ...mood } = {}, place) {
  return at(place, `${chan ? legs(140) : ""}${tay ? arms(tay, 128, 16) : ""}
    <path d="M132 -70c96 -10 96 130 -8 126" fill="none" stroke="${INK}" stroke-width="42"/><path d="M132 -70c96 -10 96 130 -8 126" fill="none" stroke="${mau}" stroke-width="21"/>
    <path d="M-142 -120H142L126 104q-6 38 -46 38H-80q-40 0 -46 -38z" fill="${mau}" ${ink(11)}/><path d="M70 -112h66l-14 214q-6 32 -42 34h-34z" fill="url(#cham-toi)"/>
    <ellipse cx="0" cy="-120" rx="142" ry="30" fill="${C.giay}" ${ink(10)}/><ellipse cx="0" cy="-116" rx="112" ry="18" fill="${C.nauNhat}"/>${khoi ? steam(0, -154) : ""}
    <ellipse cx="0" cy="18" rx="98" ry="76" fill="${C.kem}" ${ink(7)}/><g transform="translate(0 4) scale(.95)">${face({ da: C.kem, ...mood })}</g>`);
}

/** Phin cà phê, nhỏ giọt. */
export function phin({ giot = true, ...mood } = {}, place) {
  return at(place, `${giot ? `<path d="M0 150c22 32 16 50 0 50s-22 -18 0 -50z" fill="${C.nau}" ${ink(6)}/>` : ""}
    <path d="M-60 -196h120v28H-60z" fill="${C.bac}" ${ink(9)}/><ellipse cx="0" cy="-196" rx="22" ry="16" fill="${C.do}" ${ink(8)}/>
    <path d="M-124 -168H124L104 84H-104z" fill="${C.bac}" ${ink(11)}/><path d="M66 -160h54l-18 238H52z" fill="url(#cham-toi)"/>
    <path d="M-172 84H172q-6 44 -56 44H-116q-50 0 -56 -44z" fill="${C.bac}" ${ink(11)}/><path d="M124 -110q70 0 62 62t-74 58" fill="none" ${ink(16)}/>
    <g transform="translate(0 -46)">${face({ da: C.bac, ...mood })}</g>`);
}

/** Quả cà tím, dùng cho câu đố "cà" + "phê" + "muối". */
export const caTim = (place, mood) => at(place, `<path d="M-40 -110c-96 30 -130 130 -96 200c36 74 150 84 214 10c62 -72 60 -200 0 -224c-40 -16 -80 -4 -118 14z" fill="${C.tim}" ${ink(11)}/>
  <path d="M96 -112c44 60 26 190 -60 238c94 -8 130 -170 60 -238z" fill="url(#cham-toi)"/><path d="M70 -136c-46 -26 -96 -10 -124 28c40 4 60 -2 84 26c10 -34 30 -34 72 -20c-2 -18 -14 -28 -32 -34z" fill="${C.xanhLa}" ${ink(10)}/>${line("M70 -132q20 -40 52 -50", 16)}
  <path d="M-108 -20q-24 50 0 100" stroke="#fff" stroke-width="14" stroke-linecap="round" fill="none" opacity=".7"/>${mood ? `<g transform="translate(-16 28)">${face({ da: C.tim, ...mood })}</g>` : ""}`);
/** Lọ muối rắc. */
export const loMuoi = (place, mood) => at(place, `<path d="M-84 -74H84L104 130q-104 30 -208 0z" fill="#f3f9ff" ${ink(11)}/><path d="M-99 66q99 26 198 0L104 130q-104 30 -208 0z" fill="#fff" ${ink(6)}/>
  <path d="M-84 -74q0 -86 84 -86t84 86z" fill="${C.bac}" ${ink(11)}/><g fill="${INK}"><circle cx="-30" cy="-112" r="8"/><circle cx="0" cy="-126" r="8"/><circle cx="30" cy="-112" r="8"/><circle cx="-12" cy="-98" r="7"/><circle cx="14" cy="-98" r="7"/></g>
  <text x="0" y="${mood ? -26 : 34}" text-anchor="middle" font-family="Bricolage Grotesque Variable" font-weight="800" font-size="54" fill="${C.men}">MUỐI</text>${mood ? `<g transform="translate(0 46) scale(.82)">${face({ da: "#fff", ...mood })}</g>` : ""}`);
/** Thỏi bạc. */
export const thoiBac = (place, mood) => at(place, `<path d="M-170 70L-116 -60H116L170 70z" fill="${C.bac}" ${ink(11)}/><path d="M-116 -60L-84 -108H148L116 -60z" fill="#eef3fa" ${ink(11)}/><path d="M116 -60L148 -108L200 14L170 70z" fill="#9fb0c8" ${ink(11)}/>
  ${line("M-206 -96l34 22M-150 -160l16 38M196 -168l-18 40", 10)}${mood ? `<g transform="translate(0 -4) scale(.8)">${face({ da: C.bac, ...mood })}</g>` : `<text x="0" y="36" text-anchor="middle" font-family="Bricolage Grotesque Variable" font-weight="800" font-size="70" fill="${INK}">Ag</text>`}`);
/** Đồng hồ báo thức. */
export const baoThuc = ({ gio = "7:00", reo = true, ...mood } = {}, place) => at(place, `${reo ? line("M-206 -150l-34 -28M-222 -96l-44 -6M206 -150l34 -28M222 -96l44 -6", 11) : ""}
  ${line("M-90 140l-34 48M90 140l34 48", 16)}<path d="M-168 -108a72 72 0 0 1 104 -72z" fill="${C.vang}" ${ink(11)}/><path d="M168 -108a72 72 0 0 0 -104 -72z" fill="${C.vang}" ${ink(11)}/>
  <circle cx="0" cy="10" r="162" fill="${C.men}" ${ink(11)}/><circle cx="0" cy="10" r="122" fill="${C.giay}" ${ink(9)}/><path d="M70 -90a122 122 0 0 1 0 200a190 190 0 0 0 0 -200z" fill="url(#cham-xam)"/>
  <text x="0" y="-34" text-anchor="middle" font-family="Bricolage Grotesque Variable" font-weight="800" font-size="56" fill="${INK}">${gio}</text><g transform="translate(0 26) scale(.86)">${face({ da: C.giay, ...mood })}</g>`);
/** Tờ lịch. */
export const toLich = ({ thu = "Thứ Hai", so = "4" } = {}, place) => at(place, `<rect x="-150" y="-150" width="300" height="300" rx="22" fill="${C.giay}" ${ink(11)}/><path d="M-150 -62V-128q0 -22 22 -22H128q22 0 22 22V-62z" fill="${C.men}" ${ink(11)}/>
  ${line("M-80 -178v52M80 -178v52", 18)}<text x="0" y="-84" text-anchor="middle" font-family="Bricolage Grotesque Variable" font-weight="800" font-size="54" fill="#fff">${thu}</text>
  <text x="0" y="106" text-anchor="middle" font-family="Bricolage Grotesque Variable" font-weight="800" font-size="190" fill="${INK}">${so}</text>`);
/** Máy tính xách tay, đặt trước mặt nhân vật. */
export const mayTinh = (place) => at(place, `<path d="M-170 -120q0 -20 20 -20H150q20 0 20 20V80H-170z" fill="${C.bac}" ${ink(11)}/><circle cx="0" cy="-26" r="22" fill="${C.men}" ${ink(7)}/><path d="M-214 80H214q0 40 -40 40H-174q-40 0 -40 -40z" fill="#9fb0c8" ${ink(11)}/>`);
export const tiaSang = (place, color = C.vang, count = 18, r = 900) => at(place, Array.from({ length: count }, (_, i) => {
  const [a, b] = [(i / count) * 2 * Math.PI, ((i + 0.5) / count) * 2 * Math.PI];
  return `<path d="M0 0L${(r * Math.cos(a)).toFixed(0)} ${(r * Math.sin(a)).toFixed(0)}L${(r * Math.cos(b)).toFixed(0)} ${(r * Math.sin(b)).toFixed(0)}z" fill="${color}"/>`;
}).join(""));
export const matDat = (y, width, color = INK) => `<path d="M${-width} ${y}q${width / 2} -10 ${width} 0t${width} 0" fill="none" stroke="${color}" stroke-width="11" stroke-linecap="round"/>`;

/** Chấm in lưới dùng để đổ bóng. */
export const DEFS = `<defs>${[["cham-do", C.doDam, 14, 4.6], ["cham-xam", "#9db0cc", 14, 4], ["cham-toi", "#14213d", 14, 3.2], ["cham-trang", "#ffffff", 26, 5]].map(([id, color, gap, r]) =>
  `<pattern id="${id}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="${gap / 2}" cy="${gap / 2}" r="${r}" fill="${color}" ${id === "cham-toi" ? 'opacity=".32"' : ""}/></pattern>`).join("")}</defs>`;

export const CAST = { coLat: (p, o) => coLat(o, p), ly: (p, o) => ly(o, p), coc: (p, o) => coc(o, p), phin: (p, o) => phin(o, p), caTim: (p, o) => caTim(p, o?.mat ? o : null), loMuoi: (p, o) => loMuoi(p, o?.mat ? o : null), thoiBac: (p, o) => thoiBac(p, o?.mat ? o : null), baoThuc: (p, o) => baoThuc(o, p), toLich: (p, o) => toLich(o, p), mayTinh: (p) => mayTinh(p) };
