// Lời của robot. Không dùng AI: mọi câu đều viết sẵn, lấy từ menu, hướng dẫn từng món (productGuides.json),
// chuyện nguồn gốc (menuStories.json) và kiến thức pha chế (barista.js). Điều quán chưa công bố thì nói chưa biết và đưa số điện thoại.
import { isFestive, isNewYear } from "./season.js";
import { ADDRESS, CLOSES, HOURS_LABEL, OPENS, PHONE, TOPPING_PRICE } from "../data/cafe.js";
import { formatPrice } from "../utils/format.js";
import { BEVERAGE_CATEGORIES, getMenuCategoryLabel } from "../menuCategories.js";
import { guideOf } from "../data/menuGuides.js";
import { slugifyMenuName } from "../menuSlug.js";
import STORIES from "../data/menuStories.json" with { type: "json" };
import { plain } from "../utils/plainText.js";
import GUIDES from "../data/productGuides.json" with { type: "json" };
import { articleOf, BREWING, CAFFEINE, LESSONS, NEEDS, NICKNAMES, NOT_SOLD, PAIRS } from "./barista.js";

const say = (label, text = label) => ({ label, say: text });
const post = ([label, slug]) => ({ label, link: `/blog/${slug}` });
export const FIRST_CHIPS = [say("Gợi ý món"), say("Hỏi chuyện pha chế"), say("Ngồi chỗ nào hợp?"), say("Quán mở mấy giờ?"), say("Dẫn mình lên tầng 2"), say("Đi theo mình")];
export const GREETING = { text: "Chào bạn, mình là robot của Cafe 448. Bạn cứ hỏi món, cách pha chế, chỗ ngồi, hoặc nhờ mình dẫn đi một vòng.", chips: FIRST_CHIPS };
/** Lời chào khi vừa mở khung trò chuyện; đã đăng nhập thì gọi tên và nhớ món quen. */
export const greet = (me) => (me ? { text: GREETING.text.replace("Chào bạn", `Chào ${me.name}`), chips: [say("Món mình hay gọi"), ...FIRST_CHIPS] } : GREETING);

const GROUPS = [
  ["juice", /nuoc ep|trai cay|hoa qua/],
  ["smoothie", /sinh to/],
  ["yogurt", /sua chua|nham nhi|an vat|huong duong/],
  ["coffee", /ca phe|cafe|\bcf\b/],
  ["tea", /\btra\b/],
];
const PLACES = [
  ["photo", /(goc|cho|phong) (chup|nen)|check ?in/, "tới góc chụp ảnh năm mới, ngay cạnh cửa"],
  ["balcony", /ban cong/, "ra ban công tầng 2"],
  ["blossom", /hoa dao|cay dao/, "tới cây hoa đào ở tầng 2"],
  ["bar", /quay bar|quay pha che|\bquay\b/, "tới quầy bar"],
  ["door", /\bcua\b|loi ra/, "ra cửa chính"],
  ["sofa", /sofa|tang 2|tang hai/, "lên tầng 2"],
  ["tables", /tang 1|tang mot|ban cao/, "về bàn cao ở tầng 1"],
];
const FLOORS = {
  1: { text: "Tầng 1 có quầy bar và bàn cao, hợp khi bạn ghé nhanh hoặc đi một mình.", go: "Dẫn mình tới quầy bar" },
  2: { text: "Tầng 2 có tường gạch, sofa xanh, bàn dài, cây hoa đào và ban công nhìn xuống phố Tây Sơn.", go: "Dẫn mình lên tầng 2" },
  3: { text: "Tầng 3 là khu riêng của quán, không phải chỗ ngồi cho khách. Trong mô hình tầng này chỉ hiện mờ, chưa vào xem được.", go: "Dẫn mình lên tầng 2" },
  4: { text: "Tầng 4 là kho của quán, không phải chỗ ngồi cho khách. Trong mô hình tầng này chỉ hiện mờ, chưa vào xem được.", go: "Dẫn mình lên tầng 2" },
};
const FACTS = [
  "Bạn có biết: trà xanh và trà đen đều từ một loài cây, chỉ khác cách chế biến lá.",
  "Bạn có biết: tên bạc xỉu là cách gọi gọn của người Hoa ở Sài Gòn, nghĩa là ly sữa trắng với một chút cà phê.",
  "Bạn có biết: cà phê muối là món khá trẻ, ra đời ở một quán nhỏ tại Huế vào khoảng đầu những năm 2010.",
  "Bạn có biết: dâu tây ngày nay là cây lai của hai loài dâu hoang châu Mỹ, mới khoảng 300 năm tuổi.",
  "Bạn có biết: lưỡi nếm vị ngọt kém hơn khi đồ uống lạnh, nên ly đá xay tan ra lại thấy ngọt hơn.",
  "Bạn có biết: phần ta gọi là củ gừng thật ra là thân ngầm, không phải rễ.",
  "Bạn có biết: hoa hướng dương gốc ở Bắc Mỹ, vòng qua Nga mới thành hạt để cắn.",
];
const NO_MENU = { text: "Mình chưa lấy được menu lúc này. Bạn mở trang Menu của quán giúp mình nhé.", chips: [{ label: "Mở trang Menu", link: "/menu" }, ...FIRST_CHIPS] };
const NUMBERS = { mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6 };
const slugOf = (item) => slugifyMenuName(item.name);
const firstSentence = (text) => /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;

const dishChip = (item) => say(`${item.name} · ${formatPrice(item.price)}`, item.name);
const groupChips = () => BEVERAGE_CATEGORIES.map(({ label }) => say(label, `Nhóm ${label}`));
const addChip = (item, count = 1) => ({ label: count > 1 ? `Thêm ${count} phần vào giỏ` : "Thêm vào giỏ", add: item, count });

// ---------- nhận ra món trong câu ----------
/**
 * "chưa" và "chua", "nhạt" và "nhất" bỏ dấu thì giống hệt nhau mà nghĩa khác xa, nên đánh dấu riêng trước khi bỏ dấu.
 */
const flatten = (question) =>
  plain(question.normalize("NFC").toLowerCase().replaceAll("chưa", "chuwa").replaceAll("nhạt", "nhajt"))
    .replace(/[^a-z0-9.,\s]/g, " ").replace(/\s+/g, " ").trim();
const words = (text) => ` ${text.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

const BARE_FRUIT = { cam: "nuoc-ep-cam", dưa: "nuoc-ep-dua-hau", bưởi: "nuoc-ep-buoi", ổi: "nuoc-ep-oi", táo: "nuoc-ep-tao", lê: "nuoc-ep-le", lựu: "nuoc-ep-luu", dứa: "nuoc-ep-dua", dừa: "nuoc-dua", xoài: "sinh-to-xoai", bơ: "sinh-to-bo", chuối: "sinh-to-chuoi", "việt quất": "sinh-to-viet-quat" };

/** Các món khách nhắc tới, theo thứ tự trong câu. Gõ có dấu thì so có dấu trước, để không lẫn dưa, dừa, dứa. */
function dishesIn(question, menu) {
  const spelled = words(question);
  const bare = words(plain(question));
  const hasMarks = spelled !== bare;
  const found = [];
  for (const item of menu) {
    const slug = slugOf(item);
    const name = item.name.toLowerCase();
    const names = [name, ...(slug.startsWith("nuoc-ep-") ? [name.replace(/^nước /, "")] : [])];
    const marked = names.find((text) => spelled.includes(words(text)));
    const unmarked = names.map(plain).concat(NICKNAMES[slug] ?? []).find((text) => bare.includes(` ${text} `));
    if (marked) found.push({ item, slug, at: spelled.indexOf(words(marked)), size: marked.length + 100 });
    else if (unmarked && (!hasMarks || !/dua/.test(slug) || NICKNAMES[slug]?.includes(unmarked))) found.push({ item, slug, at: bare.indexOf(` ${unmarked} `), size: unmarked.length });
  }
  // "Nước ép dưa hấu" không kéo theo "Nước ép dứa": tên nằm lọt trong tên dài hơn ở cùng chỗ thì bỏ.
  const kept = found.filter((a) => !found.some((b) => b !== a && b.size > a.size && b.at <= a.at && b.at + (b.size % 100) >= a.at + (a.size % 100)));
  if (!kept.length) {
    for (const [fruit, slug] of Object.entries(BARE_FRUIT)) {
      const item = menu.find((dish) => slugOf(dish) === slug);
      if (item && spelled.includes(` ${fruit} `)) kept.push({ item, slug, at: spelled.indexOf(` ${fruit} `) });
    }
  }
  return kept.sort((a, b) => a.at - b.at).map(({ item }) => item);
}

// ---------- nói về một món ----------
const ASKS = {
  price: /bao nhieu tien|nhieu tien|\bgia\b|bao nhieu\s*$|bao nhieu (vay|the|a|nhi)/,
  brew: /\bpha\b|cong thuc|cach lam|\blam\b.*(sao|the nao|gi)|nguyen lieu|\bgom\b|thanh phan|co (nhung )?gi\b|\bu\b (bao|may)|tu gi/,
  caffeine: /caffeine|cafein|mat ngu|kho ngu|tinh tao|tinh nguoi|buon ngu|buoi toi|ban dem/,
  health: /tot (khong|cho)|co tot|co hai|cong dung|loi ich|tac dung|suc khoe|calo|\bbeo phi|tang can|giam can|vitamin|\btri\b|chua (duoc )?benh|\bbenh\b/,
  warm: /uong nong|\bnong\b.*(khong|duoc)|nong hay|uong (lanh|da)\b|\bco da\b/,
  sweet: /it (ngot|duong|sua)|khong duong|bot (ngot|duong)|goi (sao|the nao|ra sao)|dan (gi|sao|the nao)/,
  similar: /giong|tuong tu|mon khac|thay (bang|the)/,
  taste: /\bvi\b|ngon|the nao|ra sao|la gi|mon gi|co (chua|ngot|dang|cay|beo|chat)|gioi thieu/,
};

function aboutChips(item, skip) {
  const { name } = item;
  const all = {
    taste: say("Vị thế nào?", `${name} vị thế nào?`),
    brew: say("Pha thế nào?", `${name} pha thế nào?`),
    caffeine: say("Có caffeine không?", `${name} có caffeine không?`),
    similar: say("Món tương tự", `${name} giống món nào?`),
  };
  return [addChip(item), ...Object.entries(all).filter(([key]) => key !== skip).map(([, chip]) => chip)];
}

function soldOut(item) {
  return { about: item.name, text: `${item.name} vừa hết mất rồi. Bạn xem món khác cùng nhóm nhé?`, chips: [say(getMenuCategoryLabel(item.category), `Nhóm ${getMenuCategoryLabel(item.category)}`), say("Gợi ý món")] };
}

function aboutDish(item, ask, menu) {
  const slug = slugOf(item);
  const guide = GUIDES[slug] ?? { lead: "", about: [], similar: [] };
  const part = (pattern) => guide.about.find(([title]) => pattern.test(title))?.[1];
  const answer = (text, chips = aboutChips(item, ask)) => ({ about: item.name, text, chips });
  if (item.status === "soldout" && (!ask || ask === "price")) return soldOut(item);

  if (ask === "brew" && BREWING[slug]) return answer(`${item.name} ${BREWING[slug]} Quán có thể làm khác một chút, bạn hỏi ở quầy nhé.`);
  if (ask === "caffeine" && CAFFEINE[slug]) return answer(`${item.name}: ${CAFFEINE[slug][0].toLowerCase()}${CAFFEINE[slug].slice(1)}`);
  if (ask === "health") {
    const care = guide.about.map(([, text]) => text).find((text) => /bác sĩ|dị ứng|thuốc/.test(text));
    return answer(`${care ? `${care} ` : ""}Mình không thay bác sĩ được, nên phần thành phần và công dụng bạn đọc trong bài viết của quán, có ghi nguồn đầy đủ.`, [{ label: `Đọc bài về ${item.name}`, link: articleOf(slug) }, ...aboutChips(item)]);
  }
  if (ask === "warm") return answer(`${item.name}: ${guide.about.map(([, text]) => text).find((text) => /nóng|lạnh|đá/.test(text)) ?? guide.lead} Bạn nói nóng hay đá ngay khi gọi, đặt trên web thì viết vào phần ghi chú.`);
  if (ask === "sweet") return answer(`${item.name}: ${part(/gọi (ra sao|cho hợp|món)|ngọt|dặn trước/i) ?? "bạn dặn ít đường hoặc không đường khi gọi."} Đặt trên web thì bạn viết vào phần ghi chú của đơn.`);
  if (ask === "similar") {
    const others = guide.similar.map((other) => menu.find((dish) => slugOf(dish) === other)).filter((dish) => dish && dish.status !== "soldout");
    if (others.length) return answer(`Thích ${item.name} thì bạn thử thêm:`, others.map(dishChip).concat(addChip(item)));
  }
  if (ask === "taste") return answer(`${item.name}: ${part(/^vị/i) ? `${firstSentence(guide.lead)} ${part(/^vị/i)}` : guide.lead}`);
  return answer(`${item.name} giá ${formatPrice(item.price)}. ${guide.lead}`);
}

function compare(a, b) {
  const [one, two] = [slugOf(a), slugOf(b)];
  const known = PAIRS.find(([pair]) => pair.includes(one) && pair.includes(two))?.[1];
  const line = (item) => `${item.name} (${formatPrice(item.price)}): ${firstSentence(GUIDES[slugOf(item)]?.lead ?? "")}`;
  return { text: known ? `${known} ${a.name} ${formatPrice(a.price)}, ${b.name} ${formatPrice(b.price)}.` : `${line(a)} ${line(b)}`, chips: [dishChip(a), dishChip(b), say("Gợi ý món")] };
}

// ---------- nói về nhiều món ----------
/** Số tiền trong câu: "25k", "25.000đ", "25 nghìn", "dưới 25". */
function moneyIn(text) {
  const found = /(\d+)\s*(k|nghin|ngan|000)?/.exec(text.replace(/(\d)[.,](\d{3})/g, "$1$2"));
  if (!found) return 0;
  const amount = Number(found[1]);
  return amount < 1000 ? amount * 1000 : amount;
}

function originOf(text) {
  const key = GROUPS.find(([, pattern]) => pattern.test(text))?.[0] ?? "coffee";
  const story = STORIES[key];
  const [title, detail] = (/viet nam|nuoc ta|vao viet/.test(text) && story.origin.find(([place]) => /Việt Nam/.test(place))) || story.origin[0];
  const others = BEVERAGE_CATEGORIES.filter(({ value }) => value !== key).map(({ label }) => say(`Nguồn gốc ${label.toLowerCase()}`, `Nguồn gốc nhóm ${label}`));
  return { text: `${title}: ${detail}`, chips: [...others, say("Kể chuyện khác đi")] };
}

/**
 * question: câu của khách. menu: danh sách món từ /api/menu. last: món vừa nói tới, để khách hỏi tiếp mà không cần nhắc tên.
 * turn: số thứ tự lượt nói, để chuyện vui không lặp lại.
 * Trả về { text, chips, about?, action? }; chip có say (hỏi tiếp), add và count (thêm món vào giỏ) hoặc link (mở trang).
 */
export function robotReply(question, { menu, isOpenNow, last, me = null, turn = 0, now = Date.now() }) {
  const text = flatten(question);
  const onSale = menu.filter((item) => item.status !== "soldout" && BEVERAGE_CATEGORIES.some(({ value }) => value === item.category));
  const pick = (slugs) => slugs.map((slug) => onSale.find((item) => slugOf(item) === slug)).filter(Boolean).map(dishChip);
  const has = (pattern) => pattern.test(text);
  if (!text) return GREETING;

  // Việc nhờ robot làm.
  if (has(/dung lai|dung day|o lai|dung o|dung di theo/)) return { text: "Vâng, mình đứng đây. Cần gì bạn gọi nhé.", chips: [say("Đi theo mình"), say("Gợi ý món")], action: { follow: false } };
  if (has(/di theo|\btheo (minh|toi|em|anh|chi|to)\b|di cung/)) return { text: "Mình đi theo bạn đây!", chips: [say("Đứng lại đây"), say("Gợi ý món")], action: { follow: true } };
  // "Mở cửa tới mấy giờ" là hỏi giờ, không phải nhờ dẫn ra cửa.
  if (has(/\b(dan|dua)\b/) || (has(/\b(di|len|xuong|ra|toi|qua|ve)\b/) && !has(/\b(mo|dong) cua\b/))) {
    const place = PLACES.find(([name, pattern]) => has(pattern) && (name !== "photo" || isFestive(now)));
    if (place) return { text: `Mời bạn đi cùng mình ${place[2]}.`, chips: [say("Gợi ý món"), say("Dẫn mình ra ban công"), say("Dẫn mình ra cửa")], action: { lead: place[0] } };
  }

  const teach = (lesson) => {
    const at = LESSONS.indexOf(lesson);
    const more = [1, 2, 3].map((step) => LESSONS[(at + step) % LESSONS.length].ask);
    return { text: lesson.text, chips: [...(lesson.post ? [post(lesson.post)] : []), ...more.map((ask) => say(ask))] };
  };
  // Bấm đúng một gợi ý có sẵn thì trả lời đúng gợi ý đó, dù đang nói dở về món nào.
  const picked = LESSONS.find(({ ask }) => flatten(ask) === text);
  if (picked) return teach(picked);
  if (has(/chuyen pha che|hoi.*pha che|day pha|hoc pha/)) return { text: "Mình biết kha khá chuyện pha chế. Bạn muốn nghe gì trước?", chips: LESSONS.slice(0, 8).map(({ ask }) => say(ask)) };

  // Món quen: lấy từ đơn cũ trong hồ sơ, không đoán.
  if (has(/\b(minh|toi|em|anh|chi|to) hay (goi|uong|mua|dat)\b|mon quen|nhu moi khi/)) {
    if (!me) return { text: "Bạn đăng nhập thì mình mới nhớ được món bạn hay gọi. Đơn đặt lúc đã đăng nhập sẽ nằm trong hồ sơ riêng của bạn.", chips: [{ label: "Đăng nhập", link: "/login" }, say("Gợi ý món")] };
    const usual = me.favourites.map((name) => onSale.find((item) => item.name === name)).filter(Boolean);
    if (!usual.length) return { text: "Mình chưa thấy món nào trong hồ sơ của bạn. Bạn đặt vài lần khi đã đăng nhập thì mình sẽ nhớ.", chips: [say("Gợi ý món"), { label: "Mở hồ sơ", link: "/ho-so" }] };
    return { text: `Bạn hay gọi ${usual.map(({ name }) => name).join(", ")}. Hôm nay vẫn vậy chứ?`, chips: [...usual.map(dishChip), { label: "Mở hồ sơ", link: "/ho-so" }] };
  }

  const groupNamed = /^nhom /.test(text) && BEVERAGE_CATEGORIES.find(({ label }) => text === `nhom ${flatten(label)}`);
  const isOrigin = has(/nguon goc|tu khi nao|lich su|bat nguon|xuat xu|co tu bao gio/);
  const mentioned = groupNamed || isOrigin ? [] : dishesIn(question, menu);
  const intent = Object.keys(ASKS).find((key) => has(ASKS[key]));
  const isShort = text.split(" ").length <= 7;
  const lastDish = last && !groupNamed && !isOrigin && !mentioned.length && menu.find(({ name }) => name === last);

  // Gọi món theo số lượng: "2 ly bạc xỉu", "lấy hai ly".
  const amount = /\b(\d{1,2}|mot|hai|ba|bon|nam|sau) (ly|coc|phan|tach|cai|dia)\b/.exec(text);
  const count = amount ? Math.min(20, Math.max(1, Number(amount[1]) || NUMBERS[amount[1]] || 1)) : 1;
  const wants = has(/^(cho|lay|goi|dat|them|mua|order)\b|\b(lay|goi|dat|cho) (minh|toi|em|anh|chi|to|them)\b/) && !has(/\bgi\b|\bhoi\b|\bnao\b|\bsao\b/);
  // Không nhắc tên món thì chỉ hiểu là gọi món vừa nói tới khi cả câu đúng là câu gọi món: "lấy 2 ly", "thêm một ly nữa nhé".
  const plainOrder = has(/^((cho|lay|goi|dat|them|mua|order|minh|toi|em|anh|chi|to|\d{1,2}|mot|hai|ba|bon|nam|sau|ly|coc|phan|tach|cai|dia|mon|no|nay|do|nua|luon|vao|gio|hang|di|nhe|nha|a|nao)( |$))+$/);
  const ordered = mentioned.length === 1 ? mentioned[0] : (amount || wants) && plainOrder && !mentioned.length ? lastDish : null;
  if (ordered && (amount || wants) && (!intent || intent === "price")) {
    if (ordered.status === "soldout") return soldOut(ordered);
    return {
      about: ordered.name,
      text: count > 1 ? `${count} phần ${ordered.name} là ${formatPrice(ordered.price * count)}. Mình thêm vào giỏ nhé?` : `${ordered.name} giá ${formatPrice(ordered.price)}. Mình thêm vào giỏ cho bạn nhé?`,
      chips: [addChip(ordered, count), ...aboutChips(ordered).slice(1)],
    };
  }
  if (mentioned.length > 1) return compare(mentioned[0], mentioned[1]);
  if (mentioned.length === 1) return aboutDish(mentioned[0], intent, menu);
  if (lastDish && intent && (intent === "similar" || has(/\b(no|mon (nay|do|kia)|ly (nay|do))\b/) || (isShort && !GROUPS.some(([, pattern]) => has(pattern)) && !has(/\bquan\b|uong gi|mon (gi|nao)|goi gi|cho (nguoi|be|ai)|ke chuyen|dat (mon|truoc|hang)|thanh toan|tra tien|giao hang|topping|\bngoi\b|may gio|mo cua|o dau/)))) return aboutDish(lastDish, intent, menu);

  if (isOrigin) return originOf(text);

  // Thông tin quán.
  // Lịch Tết Nguyên đán chủ quán chưa cho biết, nên không trả lời bằng giờ mở cửa hằng ngày.
  if (has(/\btet\b|am lich/)) return { text: `Lịch nghỉ và giờ mở cửa dịp Tết Nguyên đán mình chưa có thông tin. Bạn gọi hotline ${PHONE} hỏi quán nhé.`, chips: [say("Quán mở mấy giờ?"), say("Gợi ý món")] };
  if (isFestive(now) && has(/giao thua|nam moi|2027|31 ?\/? ?12|trang tri|(goc|cho|phong) (chup|nen)|check ?in/)) {
    const hours = isNewYear(now) ? "" : `Đêm 31/12 quán vẫn đóng cửa lúc ${CLOSES} như mọi ngày.`;
    const decor = "Trong mô hình, quán đang trang trí đón năm mới 2027: góc chụp ảnh cạnh cửa, tầng 2 có bàn tiệc cạnh cây hoa đào, ban công treo đèn lồng.";
    const asksHours = has(/may gio|gio mo|mo cua|dong cua|con mo|mo (toi|den|khong)|khuya|qua dem/);
    return { text: (asksHours && hours ? [hours] : [decor, hours]).filter(Boolean).join(" "), chips: [say("Dẫn mình tới góc chụp ảnh"), say("Dẫn mình tới cây hoa đào"), say("Dẫn mình ra ban công")] };
  }
  if (has(/tang/) && has(/may tang|bao nhieu tang/)) return { text: "Căn nhà có bốn tầng. Khách ngồi ở tầng 1 và tầng 2, tầng 3 và tầng 4 là khu riêng của quán.", chips: [say("Dẫn mình lên tầng 2"), say("Dẫn mình tới quầy bar"), say("Ngồi chỗ nào hợp?")] };
  const floor = /tang ([1-4])/.exec(text)?.[1];
  if (floor) return { text: FLOORS[floor].text, chips: [say(FLOORS[floor].go), say("Ngồi chỗ nào hợp?")] };
  if (has(/may gio|gio mo|mo cua|dong cua|con mo|gio lam|hom nay.*\bmo\b|\bmo khong/)) {
    return { text: `Quán mở ${HOURS_LABEL} mỗi ngày. ${isOpenNow ? `Bây giờ quán đang mở, đóng cửa lúc ${CLOSES}.` : `Bây giờ quán đang nghỉ, mở lại lúc ${OPENS}.`}`, chips: [say("Quán ở đâu?"), say("Gợi ý món")] };
  }
  if (has(/(lay|mua|nhap).*(ca phe|\bhat\b|trai cay|hoa qua)|(ca phe|\bhat\b|trai cay|hoa qua).*(lay|mua|nhap|tu dau|o dau)|nguon hang/)) {
    const fruit = has(/trai cay|hoa qua/);
    const both = has(/nguon hang/);
    return { text: both ? `${STORIES.coffee.sourcing} ${STORIES.juice.sourcing}` : fruit ? STORIES.juice.sourcing : STORIES.coffee.sourcing, chips: [say(fruit ? "Quán lấy cà phê ở đâu?" : "Trái cây quán mua ở đâu?"), say("Nguồn gốc cà phê", "Nguồn gốc nhóm Cà phê"), say("Gợi ý món")] };
  }
  const people = Number(/(\d+) (nguoi|ban|ng)\b/.exec(text)?.[1] ?? 0);
  const isGroup = people > 2 || has(/\bnhom\b|dong nguoi/);
  if (!groupNamed && isGroup && has(/goi gi|uong gi|nham nhi|goi mon/)) {
    return { text: "Đi nhóm thì mỗi người một ly theo vị mình thích, thêm một phần hướng dương đặt giữa bàn để nhâm nhi. Chưa biết gọi gì thì trà đào cam sả và bạc xỉu dễ chiều nhất.", chips: [...pick(["huong-duong", "tra-dao-cam-sa", "bac-xiu", "sinh-to-xoai"]), post(["Nhóm 4 người gọi gì?", "goi-mon-cho-nhom-4-nguoi-tay-son"]), say("Đi nhóm ngồi đâu?")] };
  }
  if (!groupNamed && (isGroup || people || has(/ngoi|goc nao|cho nao|mot minh|1 minh|hoc bai|lam viec/))) {
    if (has(/mot minh|1 minh/) || people === 1) return { text: "Đi một mình thì quầy bar tầng 1 hợp nhất: có ghế ngồi quầy, xem được pha chế.", chips: [say("Dẫn mình tới quầy bar"), say("Dẫn mình ra ban công")] };
    if (isGroup) return { text: "Đi nhóm thì lên tầng 2: có sofa xanh và bàn dài, ngồi lâu thoải mái hơn.", chips: [say("Dẫn mình lên tầng 2"), say("Dẫn mình ra ban công"), say("Nhóm mình nên gọi gì?")] };
    return { text: "Ghé nhanh hoặc đi một mình thì ngồi quầy bar, bàn cao ở tầng 1. Đi nhóm hay ngồi lâu thì lên sofa tầng 2. Thích nhìn phố thì ra ban công.", chips: [say("Dẫn mình tới quầy bar"), say("Dẫn mình lên tầng 2"), say("Dẫn mình ra ban công")] };
  }
  if (has(/o dau|dia chi|chi duong|duong (toi|den)|ban do/)) return { text: `Quán ở ${ADDRESS}. Bạn tìm biển gỗ sáng đèn nhé.`, chips: [{ label: "Xem đường đi", link: "/visit" }, say("Quán mở mấy giờ?")] };
  if (has(/dien thoai|hotline|lien he|goi quan|so quan/)) return { text: `Hotline của quán là ${PHONE}.`, chips: [say("Quán mở mấy giờ?"), say("Quán ở đâu?")] };
  if (has(/topping/)) return { text: `Mỗi phần topping thêm ${formatPrice(TOPPING_PRICE)}. Đặt trên web thì bạn chọn số phần ngay trong giỏ hàng, muốn loại nào thì ghi vào ghi chú.`, chips: [say("Gợi ý món"), say("Đặt món thế nào?")] };
  if (has(/(it|nhieu|khong|bot) da\b|ghi chu/)) return { text: "Được chứ. Bạn dặn ít đá, ít đường ngay khi gọi ở quầy. Đặt trên web thì viết vào phần ghi chú của đơn.", chips: [say("Món nào ít ngọt?"), say("Gợi ý món")] };
  if (has(/dat (mon|truoc|hang|do)|cach dat|thanh toan|tra tien|tinh tien|chuyen khoan|giao (hang|tan)|ship/)) return { text: "Bạn chọn món trên web, để lại tên và số điện thoại, rồi ghé quán nhận món và trả tiền ở quầy. Web chưa có giao tận nơi.", chips: [say("Gợi ý món"), { label: "Cách đặt và nhận món", link: "/chinh-sach" }] };
  if (has(/ke (chuyen|gi|minh|toi)|chuyen (hay|vui|khac)|co biet|thu vi/)) return { text: FACTS[turn % FACTS.length], chips: [say("Kể chuyện khác đi"), say("Nguồn gốc cà phê", "Nguồn gốc nhóm Cà phê"), say("Nguồn gốc trà", "Nguồn gốc nhóm Trà")] };

  // Điều quán chưa công bố.
  if (has(/wifi|\bdo xe\b|gui xe|o to|xe may|o cam|\bsac\b|dieu hoa|thu cung|\bcho\b.*\bmeo\b|hut thuoc|dat tiec|sinh nhat|tuyen dung|tuyen nhan vien/)) return { text: `Chuyện này mình chưa có thông tin. Bạn gọi quán theo số ${PHONE} để hỏi cho chắc nhé.`, chips: FIRST_CHIPS };

  // Kiến thức pha chế.
  const lesson = !groupNamed && LESSONS.find(({ when, unless }) => has(when) && !(unless && has(unless)));
  if (lesson) return teach(lesson);
  const missing = !groupNamed && NOT_SOLD.find(([pattern]) => has(pattern));
  if (missing) return { text: `Menu hiện chưa có ${missing[1]}. ${missing[2]}`, chips: [...pick(missing[3]), say("Gợi ý món")] };

  // Tìm món theo nhu cầu, theo tiền, theo nhóm.
  if (has(/chua (duoc )?benh|\btri\b|cong dung|tot cho|suc khoe|chua duoc/)) return { text: "Đồ uống là để thưởng thức, không thay thuốc hay bác sĩ. Quán có loạt bài về thành phần từng món, có ghi nguồn, bạn đọc thêm nhé.", chips: [post(["Vitamin C trong nước ép", "vitamin-c-trong-nuoc-ep"]), post(["Caffeine trong trà và cà phê", "caffeine-trong-tra-va-ca-phe"]), say("Gợi ý món")] };
  const need = !groupNamed && NEEDS.find(({ when }) => has(when));
  if (need) return { text: need.text, chips: [...pick(need.dishes), ...(need.post ? [post(need.post)] : []), say("Gợi ý món")] };

  const group = groupNamed || BEVERAGE_CATEGORIES.find(({ value }) => value === GROUPS.find(([, pattern]) => has(pattern))?.[0]);
  const isCheap = has(/duoi|khong qua|toi da|\bre\b|re nhat|tam \d|khoang \d/);
  const isDear = has(/dat nhat|mac nhat/);
  if (!onSale.length && (group || isCheap || isDear || has(/mon|menu|uong|goi y/))) return NO_MENU;
  if (isCheap || isDear) {
    const prices = onSale.map(({ price }) => Number(price));
    if (isDear) {
      const top = onSale.filter(({ price }) => Number(price) === Math.max(...prices));
      return { text: `Món giá cao nhất là ${formatPrice(Math.max(...prices))}, có ${top.length} món:`, chips: top.slice(0, 7).map(dishChip) };
    }
    const limit = moneyIn(text) || Math.min(...prices);
    const fits = onSale.filter((item) => Number(item.price) <= limit && (!group || item.category === group.value)).sort((a, b) => b.price - a.price);
    if (!fits.length) return { text: `Quán chưa có món nào từ ${formatPrice(limit)} trở xuống. Món rẻ nhất là ${formatPrice(Math.min(...prices))}.`, chips: groupChips() };
    return { text: `Từ ${formatPrice(limit)} trở xuống quán có ${fits.length} món. Bạn chọn thử nhé:`, chips: fits.slice(0, 7).map(dishChip) };
  }
  if (group) {
    const dishes = onSale.filter((item) => item.category === group.value);
    // Nhóm nhiều món thì mời mỗi khẩu vị một món trước, đủ để chọn mà không ngợp.
    const varied = guideOf(group, dishes).pick.map(({ items }) => items[0]);
    const shown = [...new Set([...(dishes.length > 8 ? varied : []), ...dishes])].slice(0, 8);
    if (dishes.length) return { text: `${guideOf(group, dishes).lead} Nhóm này có ${dishes.length} món${dishes.length > 8 ? ", vài món dễ chọn" : ""}:`, chips: shown.map(dishChip) };
  }
  if (has(/quan.*dac biet|quan.*co gi (hay|dep)|dac biet.*quan/)) return { text: "Đáng xem nhất là cây hoa đào giữa tầng 2, kệ búp bê lật đật cạnh quầy bar, và ban công nhìn xuống phố Tây Sơn.", chips: [say("Dẫn mình tới cây hoa đào"), say("Dẫn mình tới quầy bar"), say("Dẫn mình ra ban công"), say("Gợi ý món")] };
  if (has(/ban chay|noi tieng|dac biet nhat|hot nhat/)) return { text: "Quán chưa công bố món bán chạy nhất nên mình không đoán. Bạn cho mình biết thích vị gì, mình gợi ý cho đúng hơn.", chips: [say("Thích ngọt béo", "Mình thích béo"), say("Thích chua mát", "Mình thích uống chua"), say("Thích đậm đắng", "Mình thích đắng đậm"), ...groupChips().slice(0, 4)] };
  if (has(/ngon|goi y|uong gi|nen uong|goi gi|menu|thuc don|mon gi|mon nao|co gi|mon khac|may mon|bao nhieu mon|chon gi/)) {
    const chips = [...groupChips(), say("Cần tỉnh táo"), say("Buổi tối dễ ngủ"), say("Món dưới 30k")];
    // Đúng câu "Gợi ý món" thì mở luôn màn hình gọi món, giống nút Đặt món ở đầu trang.
    if (text === "goi y mon") return { text: `Mình mở menu ${onSale.length} món cho bạn rồi. Bấm dấu + để thêm món vào đơn, đóng lại là về đây với mình. Chưa biết chọn gì thì kể mình nghe bạn đang cần gì.`, chips, action: { menu: true } };
    return { text: `Menu có ${onSale.length} món. Bạn đang thích uống loại nào, hay kể mình nghe bạn đang cần gì?`, chips };
  }

  // Chuyện trò.
  if (has(/cam on|thank|tam biet|\bbye\b|hen gap/)) return { text: "Cảm ơn bạn. Hẹn gặp bạn ở quán nhé!", chips: FIRST_CHIPS };
  if (has(/lam duoc gi|giup (duoc )?gi|biet (lam )?gi|co the lam/)) return { text: `Mình trả lời được về ${menu.length || "các"} món, giá, cách pha chế, caffeine, giờ mở cửa và chỗ ngồi. Mình còn thêm món vào giỏ và dẫn bạn đi khắp quán.`, chips: FIRST_CHIPS };
  if (has(/nguoi yeu|co vo|co chong|doc than|yeu (minh|toi|em|anh)/)) return { text: "Mình chỉ mê mỗi tiếng máy xay cà phê thôi. Bạn đi hai người thì ban công tầng 2 ngồi hợp lắm.", chips: [say("Dẫn mình ra ban công"), say("Gợi ý món")] };
  if (has(/troi dep|dep troi/)) return { text: "Trời đẹp thì ra ban công tầng 2 nhìn xuống phố là thích nhất. Để mình dẫn bạn đi nhé?", chips: [say("Dẫn mình ra ban công"), say("Gợi ý món")] };
  if (has(/\bbuon\b|\bchan\b|stress|cang thang|ap luc/)) return { text: "Vậy bạn ngồi nghỉ một lát đã. Chọn một ly mình thích, lên sofa tầng 2, uống chậm thôi.", chips: [...pick(["tra-hoa-cuc", "bac-xiu", "sinh-to-xoai"]), say("Dẫn mình lên tầng 2")] };
  if (has(/haha|hihi|\bkk+\b|vui qua|gioi qua|thong minh|de thuong/)) return { text: "Cảm ơn bạn, mình vui lắm. Bạn muốn nghe thêm chuyện gì nữa không?", chips: [say("Kể chuyện khác đi"), say("Hỏi chuyện pha chế"), say("Gợi ý món")] };
  if (has(/chao|hello|\bhi\b|\balo\b|(ban|em|may|robot) (la ai|ten (la )?gi)|ten (cua )?(ban|em)|robot/)) return GREETING;
  // Chưa có menu thì không nhận ra tên món nào cả, nên đừng nói là không hiểu khách.
  if (!menu.length) return NO_MENU;
  return { text: `Mình chưa hiểu ý bạn. Bạn hỏi tên món, cách pha hay chỗ ngồi thì mình rành hơn, còn chuyện khác thì gọi quán ${PHONE} nhé.`, chips: FIRST_CHIPS };
}
