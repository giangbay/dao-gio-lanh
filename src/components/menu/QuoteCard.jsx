import "@fontsource/charm/vietnamese-400.css";
import "@fontsource/charm/latin-400.css";
import { useEffect, useState } from "react";
import QUOTES from "../../data/quotes.json" with { type: "json" };
import Icon from "../common/Icon.jsx";
import { Thing } from "./Toon.jsx";

// Mỗi chủ đề một cặp màu nền và bốn hình trang trí.
const LOOKS = {
  "Kinh doanh": ["#fff0cf", "#ffe0b5", ["coin", "bean", "leaf", "coin"]],
  "Học tập": ["#e4effe", "#cfe2ff", ["leaf", "heart", "bean", "sour"]],
  "Lập trình": ["#e3f3f1", "#c9e8e6", ["bean", "sweet", "bean", "leaf"]],
  "Nấu ăn": ["#ffe9dd", "#ffd6c4", ["strawberry", "salt", "lime", "cream"]],
  "Sức khoẻ": ["#e8f5dc", "#d2ebc4", ["apple", "heart", "ginger", "lime"]],
  "Động lực": ["#ffe7ec", "#ffd0da", ["heart", "orange", "heart", "sunflower"]],
  "Tiếng Anh": ["#eee9fd", "#dcd3fa", ["blueberry", "leaf", "heart", "bean"]],
  "Khám phá": ["#def3f8", "#c3e6f1", ["coconut", "pineapple", "leaf", "watermelon"]],
  "Triết học": ["#f3ecdf", "#e6d9c2", ["chamomile", "leaf", "bean", "chamomile"]],
  "Gia đình": ["#fff1dc", "#fbd9d0", ["heart", "peach", "chamomile", "heart"]],
};
const lengthOf = ({ text }) => (text.length > 62 ? "long" : text.length > 34 ? "medium" : "short");

/** Một câu nói hay, mỗi lần mở trang một câu khác. Máy chủ chọn theo món để chữ có sẵn, rồi máy khách đổi ngẫu nhiên. */
export default function QuoteCard({ seed = 0 }) {
  const [at, setAt] = useState(seed % QUOTES.length);
  const another = () => setAt((current) => (current + 1 + Math.floor(Math.random() * (QUOTES.length - 1))) % QUOTES.length);
  useEffect(another, [seed]);
  const quote = QUOTES[at];
  const [from, to, things] = LOOKS[quote.topic];
  return (
    <figure className="quote" data-length={lengthOf(quote)} style={{ "--from": from, "--to": to }}>
      <span className="quote-things" aria-hidden="true">{things.map((name, index) => <Thing key={index} name={name} />)}</span>
      <figcaption className="quote-topic">{quote.topic}</figcaption>
      <blockquote key={at} lang={quote.vi ? "en" : undefined}>{quote.text}</blockquote>
      {quote.vi && <p key={`nghia-${at}`} className="quote-meaning">{quote.vi}</p>}
      <footer>
        <cite>{quote.by}</cite>
        <button type="button" aria-label="Xem câu khác" onClick={another}><Icon name="turn" /></button>
      </footer>
    </figure>
  );
}
