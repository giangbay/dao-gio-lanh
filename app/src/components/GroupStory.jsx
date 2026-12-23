import { Link } from "react-router-dom";
import STORIES from "../menuStories.json" with { type: "json" };
import Icon from "./Icon.jsx";
import { StockPhoto } from "./StockPhoto.jsx";

export const storyOf = (category) => STORIES[category.value];

/** Chuyện của một nhóm món, bản gọn ở trang menu: một câu và lối vào bản đầy đủ. */
export function GroupStoryTeaser({ category }) {
  const story = storyOf(category);
  if (!story) return null;
  return (
    <Link className="story-teaser" to={`${category.path}#chuyen`}>
      <StockPhoto name={category.storyPhoto} sizes="(max-width: 640px) 100vw, 260px" alt="" />
      <span>
        <strong>{story.title}</strong>
        {story.intro}
      </span>
      <em>Đọc chuyện <Icon name="chevron" /></em>
    </Link>
  );
}

/** Bản đầy đủ ở trang riêng của nhóm: nguyên liệu từ đâu tới và vì sao có trong menu. */
export default function GroupStory({ category }) {
  const story = storyOf(category);
  if (!story) return null;
  return (
    <section className="group-story" id="chuyen" aria-labelledby="ten-chuyen">
      <div className="container">
        <figure><StockPhoto name={category.storyPhoto} sizes="(max-width: 900px) 100vw, 420px" /></figure>
        <div>
          <h2 id="ten-chuyen">{story.title}</h2>
          <p className="group-story-intro">{story.intro}</p>
          <dl>
            {story.origin.map(([when, text]) => <div key={when}><dt>{when}</dt><dd>{text}</dd></div>)}
          </dl>
          <div className="group-story-why">
            <h3>Vì sao có trong menu</h3>
            <p>{story.why}</p>
            {story.sourcing && <><h3>Quán lấy hàng ở đâu</h3><p>{story.sourcing}</p></>}
          </div>
          <small>
            Nguồn: {story.sources.map(([name, url], index) => (
              <span key={url}>{index > 0 && ", "}<a href={url} target="_blank" rel="noopener noreferrer">{name}</a></span>
            ))}
          </small>
        </div>
      </div>
    </section>
  );
}
