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
/** Mỗi danh mục là một phần có id trong trang /blog. */
export const topicPath = (topic) => `/blog#${topic.slug}`;
/** Bài nói về dinh dưỡng thì kèm lời nhắc không thay lời khuyên của bác sĩ. */
export const isNutrition = (post) => topicOf(post).slug === "dinh-duong";

/** Bài về dinh dưỡng xếp theo loại đồ uống mà bài nói tới đầu tiên. `id` là chỗ đánh dấu của loại đó trong trang /blog. */
const FAMILIES = [
  { id: "ca-phe", name: "Cà phê", pattern: /^(?:ca-phe|bac-xiu|coldbrew)/ },
  { id: "nuoc-ep", name: "Nước ép", pattern: /^nuoc-/ },
  { id: "sinh-to", name: "Sinh tố", pattern: /^(?:sinh-to|chanh-tuyet)/ },
  { id: "tra", name: "Trà", pattern: /^tra-/ },
  { id: "sua-chua", name: "Sữa chua và hạt", pattern: /^(?:sua-chua|huong-duong)/ },
];
const OTHER = { id: "hay-hoi", name: "Hay được hỏi" };
export const familyOf = (post) => FAMILIES.find(({ pattern }) => pattern.test(post.items?.[0] ?? ""))?.name;
/** Bài không gắn với món nào gom vào nhóm cuối, để không bài nào bị bỏ sót. */
export const familiesOf = (posts) =>
  [...FAMILIES, OTHER]
    .map(({ id, name }) => ({ id, name, posts: posts.filter((post) => (familyOf(post) ?? OTHER.name) === name) }))
    .filter((family) => family.posts.length > 0);
