// Hình dán cho từng dạng bài, vẽ bằng chính các nhân vật đội dùng để làm ảnh đăng.
import { CAST, COLORS, DEFS } from "../../../social-art/characters.js";

const orange = { lop: [[COLORS.cam, 0.8], ["#ffd08a", 0.2]], ongHut: COLORS.do, da: true, trai: "cam" };
const STICKERS = {
  "do-vui": [["caTim", { x: -130, y: -30, s: 0.95 }, {}], ["loMuoi", { x: 150, y: 20, s: 1.05 }, {}]],
  "binh-chon": [["ly", { x: -150, y: 10, s: 0.92 }, { ...orange, mieng: "ha", tay: "" }], ["coc", { x: 130, y: 60, s: 0.86 }, { mat: "luom", mieng: "ngang", mau: COLORS.do, tay: "" }]],
  meme: [["coLat", { x: -30, y: 80, s: 0.92 }, { mat: "tron", mieng: "run", moHoi: true, nghieng: 16 }]],
  "diem-danh": [["baoThuc", { x: 0, y: 10, s: 1.15 }, { mat: "luom", mieng: "ngang", gio: "6:45" }]],
  "hoat-hoa": [["coLat", { x: 190, y: 90, s: 0.88 }, { mat: "x", mieng: "luoi", nghieng: -76 }]],
  "bo-hinh": [["ly", { x: -190, y: 10, s: 0.8 }, { tay: "", chan: false }], ["ly", { x: 10, y: 0, s: 0.8 }, { ...orange, tay: "", chan: false, mieng: "ha" }], ["coc", { x: 210, y: 40, s: 0.66 }, { tay: "", chan: false, mat: "nham" }]],
  "cong-thuc": [["phin", { x: 0, y: 10, s: 1.05 }, { mat: "luom", mieng: "ngang" }]],
  "chuyen-quan": [["coLat", { x: 0, y: 90, s: 0.92 }, { mat: "nham", khan: COLORS.vang }]],
  "mon-gia": [["ly", { x: 0, y: 0, s: 1.15 }, { mat: "lim" }]],
};

export default function FormSticker({ form }) {
  const art = STICKERS[form]?.map(([who, place, mood]) => CAST[who](place, mood)).join("") ?? "";
  return <svg className="form-sticker" viewBox="-330 -330 660 640" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: DEFS + art }} />;
}
