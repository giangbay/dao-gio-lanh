// Bài soạn trong trang quản trị, và danh sách bài đang hiện trên web (gộp với bài trong repo).
import { vietnamDate, now } from "../lib/clock.js";
import { assignCovers } from "./covers.js";
import { cleanHtml, isLocalMedia, markdownToHtml, textOf } from "./html.js";
import { repoPosts } from "./repoPosts.js";
import { reviewList, reviewOne, reviewState } from "./reviews.js";
import { getItem, listItems, putItem } from "./store.js";
import { integer, isDate, newId, oneOf, slugify, text } from "./text.js";

export const PLATFORMS = ["web", "facebook", "tiktok", "youtube", "x"];
export const POST_STATUSES = ["idea", "draft", "review", "scheduled", "published"];
const TOPIC_LABELS = { cafe: "Quán", drink: "Đồ uống", menu: "Menu", space: "Không gian", event: "Sự kiện", life: "Đời sống", cooking: "Công thức", other: "" };
const MAX_HTML = 400_000;

const isHttps = (url) => {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
};

function validatePost(body, old) {
  const title = text(body?.title, 200);
  if (!title) return { error: "Bài viết cần có tiêu đề." };
  const publishAt = text(body.publishAt, 10);
  if (body.status === "scheduled" && !isDate(publishAt)) return { error: "Bạn chọn ngày đăng để hẹn bài nhé." };
  const format = body.format === "html" ? "html" : "md";
  const cover = text(body.mediaUrl, 500);
  return {
    value: {
      title,
      slug: slugify(text(body.slug, 120) || title) || newId(),
      lang: oneOf(body.lang, ["vi", "en"], "vi"),
      platform: oneOf(body.platform, PLATFORMS, "web"),
      topic: oneOf(body.topic, Object.keys(TOPIC_LABELS), "other"),
      status: oneOf(body.status, POST_STATUSES, "draft"),
      publishAt: isDate(publishAt) ? publishAt : "",
      format,
      body: format === "html" ? cleanHtml(typeof body.body === "string" ? body.body.slice(0, MAX_HTML) : "") : text(body.body, 60_000),
      seoTitle: text(body.seoTitle, 70),
      seoDesc: text(body.seoDesc, 170),
      keywords: text(body.keywords, 300),
      mediaUrl: isLocalMedia(cover) || isHttps(cover) ? cover : "",
      created: old?.created ?? now(),
    },
  };
}

export async function savePost(body) {
  const id = /^[\w-]{1,40}$/.test(body?.id ?? "") ? body.id : null;
  const old = id ? getItem("post", id) : null;
  if (id && !old) return { status: 404, error: "Không tìm thấy bài cần sửa." };
  const { value, error } = validatePost(body, old);
  if (error) return { status: 400, error };
  const taken =
    repoPosts().some((post) => post.slug === value.slug) ||
    listItems("post").some((post) => post.slug === value.slug && post.id !== id);
  if (taken) value.slug = `${value.slug}-${newId().slice(0, 4)}`;
  return { value: await putItem("post", id ?? newId(), value) };
}

export async function saveMetric(body) {
  const week = text(body?.week, 10);
  if (!isDate(week)) return { status: 400, error: "Chọn ngày đầu tuần (Thứ Hai)." };
  const platform = oneOf(body.platform, PLATFORMS, "");
  if (!platform) return { status: 400, error: "Chọn nền tảng." };
  return {
    value: await putItem("metric", `${week}_${platform}`, {
      week,
      platform,
      posts: integer(body.posts, 0, 1e4),
      views: integer(body.views, 0, 1e12),
      followers: integer(body.followers, 0, 1e10),
      newFollowers: integer(body.newFollowers, -1e9, 1e10),
      clicks: integer(body.clicks, 0, 1e10),
      orders: integer(body.orders, 0, 1e7),
      note: text(body.note, 500),
    }),
  };
}

const RELEASED = ["scheduled", "published"];
const releaseDate = (post) => post.publishAt || vietnamDate(post.created || now());

/** Trạng thái thật trên web: bài hẹn ngày tự thành "đã đăng" khi tới ngày, và ngược lại. */
function shownAs(post, today) {
  if (post.platform !== "web" || !RELEASED.includes(post.status)) return post.status;
  return releaseDate(post) <= today ? "published" : "scheduled";
}

/** Bài cũ lưu dạng Markdown được đổi sang HTML để mở trong trình soạn thảo. */
export function adminPosts() {
  const today = vietnamDate();
  return listItems("post").map((post) => ({
    ...post,
    shownAs: shownAs(post, today),
    bodyHtml: post.format === "html" ? post.body : markdownToHtml(post.body),
  }));
}

function publicCmsPost(post, today) {
  if (post.platform !== "web" || !post.slug || shownAs(post, today) !== "published") return null;
  const html = post.format === "html" ? cleanHtml(post.body) : markdownToHtml(post.body);
  const words = textOf(html);
  return {
    slug: post.slug,
    title: post.title,
    description: post.seoDesc || (words.length > 160 ? `${words.slice(0, 157).replace(/\s+\S*$/, "")}…` : words),
    date: releaseDate(post),
    updated: "",
    tag: TOPIC_LABELS[post.topic] || "",
    keywords: post.keywords || "",
    cover: post.mediaUrl || "",
    seoTitle: post.seoTitle || "",
    minutes: Math.max(1, Math.round(words.split(" ").length / 200)),
    html,
  };
}

export function publicPosts() {
  const today = vietnamDate();
  return [
    ...repoPosts().flatMap((post) => {
      const { live, publishOn, title, time } = reviewState(post, today);
      return live ? [post.plan ? { ...post, date: publishOn, title, time } : post] : [];
    }),
    ...listItems("post").map((post) => publicCmsPost(post, today)).filter(Boolean),
  ].sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? "") || a.slug.localeCompare(b.slug));
}

const cardOf = (covers) => ({ slug, title, description, date, time, updated, tag, minutes, items }) => ({
  slug, title, description, date, ...(time && { time }), updated, tag, minutes, ...(items?.length && { items }),
  ...covers.get(slug),
});

export function postCards() {
  const posts = publicPosts();
  return posts.map(cardOf(assignCovers(posts)));
}

export function postDetail(slug) {
  const posts = publicPosts();
  const post = posts.find((entry) => entry.slug === slug);
  if (!post) return null;
  const toCard = cardOf(assignCovers(posts));
  const others = posts.filter((entry) => entry.slug !== slug);
  // Đọc tiếp: bài nói về cùng món trước, rồi tới bài cùng chủ đề, sau cùng là bài mới.
  const isShop = (entry) => ["Quán", "Không gian", "Menu"].includes(entry.tag);
  const families = (entry) => (entry.items ?? []).map((item) => item.split("-")[0]); // nuoc, sinh, tra, ca…
  const closeness = (entry) =>
    (post.items ?? []).filter((item) => entry.items?.includes(item)).length * 4 +
    (families(post).some((family) => families(entry).includes(family)) ? 2 : 0) +
    (isShop(post) && isShop(entry) ? 2 : 0) +
    (entry.tag && entry.tag === post.tag ? 1 : 0);
  const related = [...others].sort((a, b) => closeness(b) - closeness(a)).slice(0, 5);
  const card = toCard(post);
  return {
    post: {
      ...card,
      html: post.html,
      quote: post.quote ?? "",
      keywords: post.keywords,
      seoTitle: post.seoTitle ?? "",
      // Chia sẻ lên Facebook, Zalo hay Google hiện đúng ảnh bìa khách thấy ở đầu bài.
      ...(card.cover ? { shareImage: card.cover } : {}),
    },
    related: related.map(toCard),
  };
}

/** Mọi bài ngoài Lịch nội dung: bài cũ của đội và bài chủ quán tự soạn. Không kèm nội dung để tải nhanh. */
export function articleLibrary() {
  const today = vietnamDate();
  const team = repoPosts().filter((post) => !post.plan);
  const covers = assignCovers([...publicPosts(), ...team.filter((post) => !reviewState(post, today).live)]);
  return [
    ...team.map((post) => {
      const { live, publishOn } = reviewState(post, today);
      return { key: post.slug, kind: "team", slug: post.slug, title: post.title, date: publishOn, tag: post.tag, cover: covers.get(post.slug)?.cover ?? "", live };
    }),
    ...listItems("post").map((post) => {
      const status = shownAs(post, today);
      return {
        key: `tu-viet-${post.id}`, kind: "own", id: post.id, slug: post.slug, title: post.title, platform: post.platform, status,
        date: post.publishAt || vietnamDate(post.updated), tag: TOPIC_LABELS[post.topic] || "", cover: post.mediaUrl || "",
        live: post.platform === "web" && status === "published",
      };
    }),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

/** Một bài đủ nội dung và ảnh, dàn được y như trang khách xem, kể cả khi chưa đăng. */
export function readArticle({ slug, id }) {
  const today = vietnamDate();
  if (id) {
    const post = listItems("post").find((entry) => entry.id === id);
    if (!post) return null;
    const html = post.format === "html" ? cleanHtml(post.body) : markdownToHtml(post.body);
    const date = post.publishAt || vietnamDate(post.updated);
    return {
      kind: "own", id, slug: post.slug, title: post.title, description: post.seoDesc || "", date, updated: "", keywords: post.keywords || "",
      tag: TOPIC_LABELS[post.topic] || "", minutes: Math.max(1, Math.round(textOf(html).split(" ").length / 200)), html,
      cover: post.mediaUrl || "", coverAlt: post.title, live: post.platform === "web" && shownAs(post, today) === "published",
    };
  }
  const post = reviewOne(slug);
  if (!post) return null;
  const others = publicPosts().filter((entry) => entry.slug !== slug);
  return { ...post, kind: post.plan ? "plan" : "team", date: post.publishOn, ...assignCovers([...others, { ...post, date: post.publishOn }]).get(slug) };
}

/** Việc cần làm với bài viết, cho trang tổng quan. */
export function contentOverview() {
  const today = vietnamDate();
  const reviews = reviewList();
  const brief = ({ slug, title, state, publishOn, deadline, rev }) => ({ slug, title, state, date: publishOn, deadline, rev });
  return {
    published: publicPosts().length,
    drafts: listItems("post").filter((post) => ["idea", "draft", "review"].includes(post.status)).length,
    pending: reviews.filter((post) => post.state === "pending")
      .sort((a, b) => (a.deadline || a.publishOn).localeCompare(b.deadline || b.publishOn)).map(brief),
    working: reviews.filter((post) => ["changes", "approved", "writing"].includes(post.state)).map(brief),
    upcoming: [
      ...reviews.filter((post) => post.state === "scheduled").map(brief),
      ...listItems("post")
        .filter((post) => post.platform === "web" && shownAs(post, today) === "scheduled")
        .map((post) => ({ id: post.id, slug: post.slug, title: post.title, state: "scheduled", date: post.publishAt })),
    ].sort((a, b) => a.date.localeCompare(b.date)),
  };
}
