import { slugifyMenuName } from "../../menuSlug.js";
import { productGuide } from "../../data/productGuides.js";
import { amountText, recipeOf, tally } from "../../data/recipes.js";
import Recipe from "./Recipe.jsx";
import { RichTextContent } from "../blog/RichTextEditor.jsx";
import Toon from "./Toon.jsx";

const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);

/** Một câu có số liệu từ công thức, ghép vào đúng đoạn chữ đang nói về việc đó. */
function fact(scene, item, items) {
  const recipe = recipeOf(item);
  if (!recipe) return "";
  const [name, detail] = scene.split(" ");
  const full = tally(recipe);
  if (name === "sugar") {
    const sweet = full.rows.find((row) => row.sweet);
    return sweet ? `Dặn nửa ngọt là bớt ${amountText({ ...sweet, amount: Math.round(sweet.amount / 2) })} ${lower(sweet.name)}: còn ${tally(recipe, { sweet: 0.5 }).kcal} kcal thay vì ${full.kcal}.` : `Ly này không thêm đường, ${full.kcal} kcal.`;
  }
  if (name === "compare") {
    const other = items.find((entry) => slugifyMenuName(entry.name) === detail);
    return other && recipeOf(other) ? `Một ly ${lower(item.name)} ${full.kcal} kcal, một ly ${lower(other.name)} ${tally(recipeOf(other)).kcal} kcal.` : "";
  }
  if (name === "thick" || name === "look") {
    const fruit = full.rows.find((row) => row.unit === "g" && row.grams >= 100);
    return fruit ? `Mỗi ly xay ${amountText(fruit)} ${lower(fruit.name)}.` : "";
  }
  if (name === "taste" && full.sugar) return `Cả ly có khoảng ${full.sugar} g đường, tính cả đường có sẵn trong nguyên liệu.`;
  return "";
}

/** Kể về món: công thức định lượng, rồi mỗi đoạn một hình hoạt hoạ khớp với chữ. Quán tự viết giới thiệu riêng thì hiện nguyên bài đó. */
export default function ProductAbout({ item, items = [] }) {
  const guide = productGuide(item);
  const slug = slugifyMenuName(item.name);
  if (!item.introduction && !guide && !recipeOf(item)) return null;
  return (
    <section className="product-about" aria-label={`Giới thiệu ${item.name}`}>
      <Recipe item={item} key={item.id} />
      {item.introduction ? (
        <article className="is-own">
          <Toon slug={slug} category={item.category} />
          <RichTextContent className="menu-item-introduction-content" content={item.introduction} />
        </article>
      ) : guide?.about.map(([title, text, scene]) => {
        const more = fact(scene, item, items);
        return (
          <article key={title}>
            <Toon scene={scene} slug={slug} category={item.category} />
            <div>
              <h2>{title}</h2>
              <p>{text}</p>
              {more && <p className="about-fact">{more}</p>}
            </div>
          </article>
        );
      })}
    </section>
  );
}
