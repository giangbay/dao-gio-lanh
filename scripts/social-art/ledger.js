// Sổ hình đã dùng (content/gbp/so-hinh.json): nhớ ý tưởng và dấu vân của từng hình để không đăng lại hình cũ.
const DAY = 86_400_000;
const daysApart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;
const plain = (value) => String(value ?? "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Chữ nằm trên hình, gom lại để so. */
function wordsOf(value) {
  if (typeof value === "string") return [];
  if (Array.isArray(value)) return value.flatMap((entry) => (typeof entry === "string" ? [entry] : wordsOf(entry)));
  return Object.entries(value ?? {}).flatMap(([key, entry]) =>
    ["chu", "tua", "cau", "ten", "dapAn", "moc", "o"].includes(key) ? (Array.isArray(entry) ? entry.map(String) : [String(entry)]) : wordsOf(entry));
}
const castOf = (value) => (Array.isArray(value) ? value.flatMap(castOf) : value && typeof value === "object"
  ? [...(value.ai ? [[value.ai, value.mat, value.mieng].filter(Boolean).join("/")] : []), ...Object.values(value).flatMap(castOf)] : []);

export function picturesOf(post) {
  if (post.phim) return [{ index: 0, clip: post.phim, idea: plain(["phim", post.phim.ten, ...(post.phim.chu ?? [])].join(" ")) }];
  return post.hinh.map(({ kho = "doc", ...hinh }, index) => (hinh.anh ? { index, size: kho, photo: hinh, idea: plain(`ảnh ${hinh.anh}`) } : { index, size: kho, hinh, idea: plain([hinh.khung, ...wordsOf(hinh)].join(" ")), cast: castOf(hinh) }));
}

/** Số ô khác nhau giữa hai dấu vân (mỗi dấu 64 chữ số hệ 16 = 256 ô). */
export function distance(a, b) {
  let bits = 0;
  for (let index = 0; index < a.length; index += 1) {
    let left = parseInt(a[index], 16) ^ parseInt(b[index], 16);
    while (left) { bits += left & 1; left >>= 1; }
  }
  return bits;
}

const ALIKE = 14; // dưới 14 trên 256 ô khác nhau thì mắt thường thấy là một hình
/** Trùng ý thì cấm trong 120 ngày, cùng một ảnh thật (dù cắt khác) cấm trong 30 ngày, trùng hình thì cấm hẳn. Trả về lý do, hoặc "" khi hình mới. */
export function findRepeat(entry, ledger) {
  for (const old of ledger) {
    const isSelf = old.ngay === entry.ngay && old.buoi === entry.buoi && old.kenh === entry.kenh;
    if (isSelf && old.y !== entry.y && distance(old.van, entry.van) >= ALIKE) continue;
    const when = `đã đăng ${old.kenh} buổi ${old.buoi} ngày ${old.ngay}`;
    if (!isSelf && old.anh && old.anh === entry.anh && daysApart(old.ngay, entry.ngay) < 30) return `dùng lại ảnh ${old.anh} ${when}`;
    if (!isSelf && !entry.anh && old.y === entry.y && daysApart(old.ngay, entry.ngay) < 120) return `dùng lại đúng câu chữ ${when}`;
    if (!isSelf && distance(old.van, entry.van) < ALIKE) return `gần như giống hệt hình ${when}`;
  }
  return "";
}
