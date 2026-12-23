// Ba danh mục của blog. Bài cũ ghi nhãn chi tiết hơn (Công dụng, Đồ uống, Quán…) được xếp vào đúng danh mục.
export const TOPICS = [
  { slug: "bai-doc", name: "Bài đọc" },
  { slug: "dinh-duong", name: "Dinh dưỡng" },
  { slug: "cong-dong", name: "Cộng đồng" },
];
const BY_TAG = {
  "Dinh dưỡng": "dinh-duong",
  "Công dụng": "dinh-duong",
  "Cộng đồng": "cong-dong",
  "Quán": "cong-dong",
  "Không gian": "cong-dong",
  "Sự kiện": "cong-dong",
  "Đời sống": "cong-dong",
};

export const topicOf = (post) => TOPICS.find(({ slug }) => slug === (BY_TAG[post.tag] ?? "bai-doc"));
export const topicPath = (topic) => `/blog?chu-de=${topic.slug}`;
/** Bài nói về dinh dưỡng thì kèm lời nhắc không thay lời khuyên của bác sĩ. */
export const isNutrition = (post) => topicOf(post).slug === "dinh-duong";

/** Bài về dinh dưỡng xếp theo loại đồ uống mà bài nói tới đầu tiên. */
const FAMILIES = [
  ["Cà phê", /^(?:ca-phe|bac-xiu|coldbrew)/],
  ["Nước ép", /^nuoc-/],
  ["Sinh tố", /^(?:sinh-to|chanh-tuyet)/],
  ["Trà", /^tra-/],
  ["Sữa chua và hạt", /^(?:sua-chua|huong-duong)/],
];
export const familyOf = (post) => FAMILIES.find(([, pattern]) => pattern.test(post.items?.[0] ?? ""))?.[0];
export const familiesOf = (posts) =>
  FAMILIES.map(([name]) => ({ name, posts: posts.filter((post) => familyOf(post) === name) })).filter((family) => family.posts.length > 0);
