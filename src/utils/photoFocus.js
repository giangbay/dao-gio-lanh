// Giữ chủ thể của ảnh trong khung khi ảnh bị cắt vuông hay cắt ngang. Ảnh minh hoạ đã tính sẵn điểm chính
// (scripts/find-photo-focus.py ghi ra photoFocus.json). Ảnh quán tải lên thì trình duyệt tính lúc ảnh vừa tải xong.
import { useEffect } from "react";
import POINTS from "../data/photoFocus.json" with { type: "json" };

const STOCK_FILE = /\/photos\/minh-hoa\/([\w-]+)-\d+\.webp/;
const place = (point) => Math.round(Math.min(1, Math.max(0, 0.5 + (point - 0.5) * 1.6)) * 100);
const styleOf = ([x, y]) => ({ objectPosition: `${place(x)}% ${place(y)}%` });

/** Kiểu cho thẻ img: đặt điểm chính của ảnh vào giữa khung cắt. */
export function focusStyle(url) {
  const point = POINTS[STOCK_FILE.exec(url ?? "")?.[1]];
  return point && styleOf(point);
}

const SIZE = 48;
const found = new Map();

/** Khoảng ngắn nhất chứa phần lớn độ nổi bật; trả về tâm của khoảng, từ 0 tới 1. */
function middle(weights) {
  const goal = weights.reduce((sum, value) => sum + value, 0) * 0.62;
  let best = [weights.length + 1, 0];
  let end = 0;
  let sum = 0;
  for (let start = 0; start < weights.length; start += 1) {
    while (end < weights.length && sum < goal) sum += weights[end++];
    if (sum >= goal && end - start < best[0]) best = [end - start, start];
    sum -= weights[start];
  }
  return (best[1] + best[0] / 2) / weights.length;
}

/** Cùng ý với bản Python: khác màu với viền ảnh, sắc nét, rực màu, và hơi ưu tiên giữa ảnh. */
function measure(image) {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  pen.drawImage(image, 0, 0, SIZE, SIZE);
  const { data } = pen.getImageData(0, 0, SIZE, SIZE);
  const at = (x, y) => (y * SIZE + x) * 4;
  const edge = [0, 0, 0];
  for (let i = 0; i < SIZE; i += 1) for (const spot of [at(i, 0), at(i, SIZE - 1), at(0, i), at(SIZE - 1, i)]) for (let c = 0; c < 3; c += 1) edge[c] += data[spot + c] / (SIZE * 4);
  const columns = new Array(SIZE).fill(0);
  const rows = new Array(SIZE).fill(0);
  const scores = [];
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const spot = at(x, y);
      const [r, g, b] = [data[spot], data[spot + 1], data[spot + 2]];
      const right = at(Math.min(SIZE - 1, x + 1), y);
      const below = at(x, Math.min(SIZE - 1, y + 1));
      const contrast = Math.hypot(r - edge[0], g - edge[1], b - edge[2]) / 300;
      const sharp = (Math.abs(g - data[right + 1]) + Math.abs(g - data[below + 1])) / 120;
      const vivid = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
      const centre = Math.exp(-(((x / SIZE - 0.5) / 0.42) ** 2 + ((y / SIZE - 0.52) / 0.46) ** 2));
      scores.push((0.5 * Math.min(1, contrast) + 0.3 * Math.min(1, sharp) + 0.2 * vivid) * (0.35 + 0.65 * centre));
    }
  }
  const limit = [...scores].sort((a, b) => a - b)[Math.floor(scores.length * 0.55)];
  scores.forEach((score, index) => {
    if (score <= limit) return;
    columns[index % SIZE] += score;
    rows[Math.floor(index / SIZE)] += score;
  });
  return [middle(columns), middle(rows)];
}

function adjust(image) {
  const url = image.currentSrc || image.src;
  if (!url.includes("/uploads/") || !image.naturalWidth || getComputedStyle(image).objectFit !== "cover") return;
  try {
    if (!found.has(url)) found.set(url, measure(image));
    Object.assign(image.style, styleOf(found.get(url)));
  } catch {
    // Ảnh không đọc được điểm màu thì cứ để giữa ảnh như thường.
  }
}

/** Ảnh quán tải lên ở bất cứ trang nào: vừa tải xong là căn lại theo chủ thể. */
export function useSmartFocus() {
  useEffect(() => {
    const onLoad = ({ target }) => { if (target.tagName === "IMG") adjust(target); };
    document.addEventListener("load", onLoad, true);
    document.querySelectorAll('img[src*="/uploads/"]').forEach((image) => image.complete && adjust(image));
    return () => document.removeEventListener("load", onLoad, true);
  }, []);
}
