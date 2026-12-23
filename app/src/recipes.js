// Công thức định lượng của từng món (src/recipes.json). Calo và đường lấy từ bảng dinh dưỡng USDA SR Legacy,
// mã thực phẩm ghi ở "usda". Đơn vị ml của chất lỏng được đổi ra gam bằng khối lượng riêng (density) trước khi tính.
import DATA from "./recipes.json" with { type: "json" };
import { slugifyMenuName } from "./menuSlug.js";

export const INGREDIENTS = DATA.ingredients;
export const recipeOf = (item) => DATA.recipes[slugifyMenuName(item.name)];
export const sourcesOf = (recipe) => recipe.sources.map((key) => ({ label: DATA.sources[key][0], url: DATA.sources[key][1] }));

export const SIZES = [{ id: "nho", label: "Nhỏ", scale: 0.8 }, { id: "vua", label: "Vừa", scale: 1 }, { id: "lon", label: "Lớn", scale: 1.25 }];
export const SWEETNESS = [{ id: "100", label: "100%", scale: 1 }, { id: "70", label: "70%", scale: 0.7 }, { id: "50", label: "50%", scale: 0.5 }, { id: "0", label: "Không", scale: 0 }];

const step = (amount) => (amount < 3 ? 0.1 : amount < 40 ? 1 : 5);
const round = (amount) => Math.round(amount / step(amount)) * step(amount);

/** Lượng từng nguyên liệu theo cỡ ly và độ ngọt, kèm calo của từng dòng và tổng. */
export function tally(recipe, { size = 1, sweet = 1 } = {}) {
  const rows = recipe.parts.map(([key, base]) => {
    const about = INGREDIENTS[key];
    const amount = round(base * size * (about.sweet ? sweet : 1));
    const density = about.density ?? 1;
    const grams = about.unit === "ml" ? amount * density : amount;
    const ml = about.unit === "ml" ? amount : amount / density;
    return { key, ...about, amount, grams, ml, kcalTotal: (grams * about.kcal) / 100, sugarTotal: (grams * about.sugar) / 100 };
  }).filter(({ amount }) => amount > 0);
  const sum = (name) => rows.reduce((total, row) => total + row[name], 0);
  return { rows, kcal: Math.round(sum("kcalTotal")), sugar: Math.round(sum("sugarTotal")), ml: Math.round(sum("ml") / 10) * 10 };
}

export const amountText = ({ amount, unit }) => `${String(Math.round(amount * 10) / 10).replace(".", ",")} ${unit}`;
