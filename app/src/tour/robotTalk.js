// Lời của robot. Chỉ dùng menu và thông tin thật của quán; điều quán chưa công bố thì nói chưa biết và đưa số điện thoại.
import { ADDRESS, CLOSES, HOURS_LABEL, OPENS, PHONE } from "../cafe.js";
import { formatPrice } from "../format.js";
import { BEVERAGE_CATEGORIES, getMenuCategoryLabel } from "../menuCategories.js";
import { plain } from "../plainText.js";

const say = (text) => ({ label: text, say: text });
export const FIRST_CHIPS = [say("Gợi ý món"), say("Ngồi chỗ nào hợp?"), say("Quán mở mấy giờ?"), say("Dẫn mình lên tầng 2"), say("Đi theo mình")];
export const GREETING = { text: "Chào bạn, mình là robot của Cafe 448. Bạn muốn hỏi món, tìm chỗ ngồi hay để mình dẫn đi một vòng?", chips: FIRST_CHIPS };

const GROUPS = [
  ["juice", /nuoc ep|trai cay|hoa qua/],
  ["smoothie", /sinh to/],
  ["yogurt", /sua chua|nham nhi|an vat|do an|huong duong/],
  ["coffee", /ca phe|cafe|\bcf\b/],
  ["tea", /\btra\b/],
];
const PLACES = [
  ["balcony", /ban cong/, "ra ban công tầng 2"],
  ["blossom", /hoa dao|cay dao/, "tới cây hoa đào ở tầng 2"],
  ["bar", /quay bar|quay pha che|\bquay\b/, "tới quầy bar"],
  ["door", /\bcua\b|loi ra/, "ra cửa chính"],
  ["sofa", /sofa|tang 2|tang hai/, "lên tầng 2"],
  ["tables", /tang 1|tang mot|ban cao/, "về bàn cao ở tầng 1"],
  ["third", /tang 3|tang ba/, "lên tầng 3. Ngoài đời đây là khu riêng của quán nhé"],
  ["fourth", /tang 4|tang tu|tang bon/, "lên tầng 4. Ngoài đời đây là kho của quán nhé"],
];
const FLOORS = {
  1: { text: "Tầng 1 có quầy bar và bàn cao, hợp khi bạn ghé nhanh hoặc đi một mình.", go: "Dẫn mình tới quầy bar" },
  2: { text: "Tầng 2 có tường gạch, sofa xanh, bàn dài, cây hoa đào và ban công nhìn xuống phố Tây Sơn.", go: "Dẫn mình lên tầng 2" },
  3: { text: "Tầng 3 là khu riêng của quán, không phải chỗ ngồi cho khách. Trong mô hình này bạn vẫn lên xem được.", go: "Dẫn mình lên tầng 3" },
  4: { text: "Tầng 4 là kho của quán, không phải chỗ ngồi cho khách. Trong mô hình này bạn vẫn lên xem được.", go: "Dẫn mình lên tầng 4" },
};
const NO_MENU = { text: "Mình chưa lấy được menu lúc này. Bạn mở trang Menu của quán giúp mình nhé.", chips: FIRST_CHIPS };

const dishChip = (item) => ({ label: `${item.name} · ${formatPrice(item.price)}`, say: item.name });
const groupChips = () => BEVERAGE_CATEGORIES.map(({ label }) => say(label));

function aboutDish(item) {
  if (item.status === "soldout") {
    return { text: `${item.name} vừa hết mất rồi. Bạn xem món khác cùng nhóm nhé?`, chips: [say(getMenuCategoryLabel(item.category)), say("Gợi ý món")] };
  }
  return {
    text: `${item.name} giá ${formatPrice(item.price)}. Mình thêm vào giỏ cho bạn nhé?`,
    chips: [{ label: "Thêm vào giỏ", add: item }, say(getMenuCategoryLabel(item.category)), say("Gợi ý món")],
  };
}

/** Số tiền trong câu: "25k", "25.000đ", "25 nghìn", "dưới 25". */
function moneyIn(text) {
  const found = /(\d+)\s*(k|nghin|ngan|000)?/.exec(text.replace(/(\d)[.,](\d{3})/g, "$1$2"));
  if (!found) return 0;
  const amount = Number(found[1]);
  return amount < 1000 ? amount * 1000 : amount;
}

/** menu: danh sách món từ /api/menu. Trả về { text, chips, action? }; chip có say (hỏi tiếp) hoặc add (thêm món vào giỏ). */
export function robotReply(question, { menu, isOpenNow }) {
  const text = plain(question).replace(/[^a-z0-9.,\s]/g, " ").replace(/\s+/g, " ").trim();
  const onSale = menu.filter((item) => item.status !== "soldout" && BEVERAGE_CATEGORIES.some(({ value }) => value === item.category));
  if (!text) return GREETING;

  if (/dung lai|dung day|o lai|dung o|dung di theo/.test(text)) return { text: "Vâng, mình đứng đây. Cần gì bạn gọi nhé.", chips: [say("Đi theo mình"), say("Gợi ý món")], action: { follow: false } };
  if (/di theo|\btheo (minh|toi|em|anh|chi|to)\b|di cung/.test(text)) return { text: "Mình đi theo bạn đây!", chips: [say("Đứng lại đây"), say("Gợi ý món")], action: { follow: true } };

  if (/\b(dan|dua|di|len|xuong|ra|toi|qua|ve)\b/.test(text)) {
    const place = PLACES.find(([, pattern]) => pattern.test(text));
    if (place) return { text: `Mời bạn đi cùng mình ${place[2]}.`, chips: [say("Gợi ý món"), say("Dẫn mình ra ban công"), say("Dẫn mình ra cửa")], action: { lead: place[0] } };
  }
  const floor = /tang ([1-4])/.exec(text)?.[1];
  if (floor) return { text: FLOORS[floor].text, chips: [say(FLOORS[floor].go), say("Ngồi chỗ nào hợp?")] };

  if (/may gio|gio mo|mo cua|dong cua|con mo|gio lam/.test(text)) {
    return { text: `Quán mở ${HOURS_LABEL} mỗi ngày. ${isOpenNow ? `Bây giờ quán đang mở, đóng cửa lúc ${CLOSES}.` : `Bây giờ quán đang nghỉ, mở lại lúc ${OPENS}.`}`, chips: [say("Quán ở đâu?"), say("Gợi ý món")] };
  }
  const people = Number(/(\d+) (nguoi|ban|ng)\b/.exec(text)?.[1] ?? 0);
  if (/ngoi|goc nao|cho nao|mot minh|1 minh|\bnhom\b|hop nhom|hoc bai|lam viec|dong nguoi/.test(text) || people) {
    if (/mot minh|1 minh/.test(text) || people === 1) return { text: "Đi một mình thì quầy bar tầng 1 hợp nhất: có ghế ngồi quầy, xem được pha chế.", chips: [say("Dẫn mình tới quầy bar"), say("Dẫn mình ra ban công")] };
    if (/nhom|dong nguoi|hop/.test(text) && !/hop\?|nao hop/.test(text) || people > 2) return { text: "Đi nhóm thì lên tầng 2: có sofa xanh và bàn dài, ngồi lâu thoải mái hơn.", chips: [say("Dẫn mình lên tầng 2"), say("Dẫn mình ra ban công")] };
    return { text: "Ghé nhanh hoặc đi một mình thì ngồi quầy bar, bàn cao ở tầng 1. Đi nhóm hay ngồi lâu thì lên sofa tầng 2. Thích nhìn phố thì ra ban công.", chips: [say("Dẫn mình tới quầy bar"), say("Dẫn mình lên tầng 2"), say("Dẫn mình ra ban công")] };
  }
  if (/o dau|dia chi|chi duong|duong (toi|den)|ban do/.test(text)) return { text: `Quán ở ${ADDRESS}. Bạn tìm biển gỗ sáng đèn nhé.`, chips: [{ label: "Xem đường đi", link: "/visit" }, say("Quán mở mấy giờ?")] };
  if (/dien thoai|hotline|lien he|goi quan|so quan/.test(text)) return { text: `Hotline của quán là ${PHONE}.`, chips: [say("Quán mở mấy giờ?"), say("Quán ở đâu?")] };
  if (/dat (mon|truoc|hang|do)|cach dat|thanh toan|tra tien|giao hang|ship/.test(text)) return { text: "Bạn chọn món trên web, để lại tên và số điện thoại, rồi ghé quán nhận món và trả tiền ở quầy. Web chưa có giao tận nơi.", chips: [say("Gợi ý món"), { label: "Cách đặt và nhận món", link: "/chinh-sach" }] };

  const wantsMenu = GROUPS.find(([, pattern]) => pattern.test(text))?.[0];
  const isCheap = /duoi|khong qua|toi da|\bre\b|re nhat|tam \d|khoang \d/.test(text);
  const dish = menu.filter(({ name }) => plain(name).split(/\s+/).every((word) => ` ${text} `.includes(` ${word} `))).sort((a, b) => b.name.length - a.name.length)[0];
  if (dish) return aboutDish(dish);
  const group = BEVERAGE_CATEGORIES.find(({ value }) => value === wantsMenu);
  if (!onSale.length && (group || isCheap || /mon|menu|uong|goi y/.test(text))) return NO_MENU;
  if (isCheap) {
    const limit = moneyIn(text) || Math.min(...onSale.map(({ price }) => Number(price)));
    const fits = onSale.filter((item) => Number(item.price) <= limit && (!group || item.category === group.value)).sort((a, b) => b.price - a.price);
    if (!fits.length) return { text: `Quán chưa có món nào từ ${formatPrice(limit)} trở xuống. Món rẻ nhất là ${formatPrice(Math.min(...onSale.map(({ price }) => Number(price))))}.`, chips: groupChips() };
    return { text: `Từ ${formatPrice(limit)} trở xuống quán có ${fits.length} món. Bạn chọn thử nhé:`, chips: fits.slice(0, 6).map(dishChip) };
  }
  if (group) {
    const dishes = onSale.filter((item) => item.category === group.value);
    if (dishes.length) return { text: `Nhóm ${group.label} đang có ${dishes.length} món:`, chips: dishes.slice(0, 8).map(dishChip) };
  }
  if (/ngon|goi y|uong gi|nen uong|menu|thuc don|mon gi|mon nao|co gi|mon khac/.test(text)) {
    return { text: `Menu có ${onSale.length} món. Bạn đang thích uống loại nào?`, chips: [...groupChips(), say("Món dưới 30k")] };
  }
  if (/cam on|thank|tam biet|bye/.test(text)) return { text: "Cảm ơn bạn. Hẹn gặp bạn ở quán nhé!", chips: FIRST_CHIPS };
  if (/chao|hello|\bhi\b|alo|ban la ai|ten gi/.test(text)) return GREETING;
  return { text: `Chuyện này mình chưa có thông tin. Bạn gọi quán theo số ${PHONE} để hỏi cho chắc nhé.`, chips: FIRST_CHIPS };
}
