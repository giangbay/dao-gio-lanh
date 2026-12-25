// Tiêu đề, mô tả và dữ liệu có cấu trúc của từng trang. Máy chủ và trình duyệt dùng chung file này.
import { ADDRESS, CAFE, CLOSES, FACEBOOK_URL, HOURS_LABEL, MAPS_URL, OPENS, PHONE, PHONE_TEL, SITE_NAME, SITE_URL } from "../data/cafe.js";
import { BEVERAGE_CATEGORIES, getMenuCategory, isIllustration, isShopCategory } from "../menuCategories.js";
import { guideOf } from "../data/menuGuides.js";
import { getMenuItemPath } from "../menuSlug.js";
import { hasStory, productGuide } from "../data/productGuides.js";
import { stockSrc } from "../data/stockPhotos.js";

const DEFAULT_IMAGE = "/og-image.jpg";
export const absoluteUrl = (path) => (/^https?:\/\//.test(path) ? path : `${SITE_URL}${path}`);

const STATIC_PAGES = {
  "/": {
    title: "Cafe 448 · Cà phê, nước ép, sinh tố ở 448 Tây Sơn, Đống Đa",
    description: `Cafe 448 ở số 448 phố Tây Sơn, Đống Đa, Hà Nội. Xem menu và giá, đặt món trước trên web. Mở cửa ${HOURS_LABEL} mỗi ngày, hotline ${PHONE}.`,
  },
  "/menu": {
    title: "Menu và bảng giá Cafe 448 · Đặt món trên web",
    description: "Đủ món và giá tại Cafe 448, 448 Tây Sơn: cà phê, nước ép trái cây, sinh tố, trà và sữa chua. Đặt trước trên web, ghé quán nhận.",
  },
  "/space": {
    title: "Không gian Cafe 448 · Hai tầng và ban công ở 448 Tây Sơn",
    description: "Tầng 1 có quầy bar chữ U, tầng 2 có sofa, bàn dài cho nhóm và ban công nhìn xuống phố Tây Sơn. Xem ảnh thật và tham quan quán bằng mô hình 3D.",
    image: "/photos/tang-2-sofa-ban-cong.jpg",
  },
  "/story": {
    title: "Về Cafe 448 · Quán hai tầng trên phố Tây Sơn",
    description: "Cafe 448 là quán nhỏ hai tầng ở số 448 Tây Sơn, Đống Đa, Hà Nội. Quán có gì, ngồi đâu và uống gì.",
    image: "/photos/mat-tien-448-tay-son.jpg",
  },
  "/visit": {
    title: "Đường đến Cafe 448 · 448 Tây Sơn, Đống Đa, Hà Nội",
    description: `Địa chỉ, bản đồ và giờ mở cửa của Cafe 448: ${ADDRESS}, mở ${HOURS_LABEL} mỗi ngày. Hotline ${PHONE}.`,
    image: "/photos/mat-tien-448-tay-son.jpg",
  },
  "/blog": {
    title: "Blog Cafe 448 · Đồ uống, menu và góc ngồi ở 448 Tây Sơn",
    description: "Bài viết của Cafe 448 về cà phê, nước ép, sinh tố, trà và những chỗ ngồi trong quán ở 448 Tây Sơn, Đống Đa.",
  },
  "/chinh-sach": {
    title: "Cách đặt món và nhận tại quán · Cafe 448",
    description: `Đặt món trên web Cafe 448 từ ${OPENS} đến ${CLOSES}, nhận và trả tiền tại quán ở ${ADDRESS}.`,
  },
  "/shop": {
    title: "Cửa hàng Cafe 448 · Đặt trước, nhận tại quán",
    description: "Sản phẩm mang về của Cafe 448. Đặt trước trên web, nhận và trả tiền tại 448 Tây Sơn.",
  },
  "/gop-y": {
    title: "Góp ý cho Cafe 448",
    description: "Gửi góp ý cho Cafe 448 về đồ uống, chỗ ngồi hay cách phục vụ.",
    noindex: true,
  },
};
const PRIVATE_TITLES = [
  [/^\/admin(\/|$)/, "Quản trị Cafe 448"],
  [/^\/login$/, "Đăng nhập · Cafe 448"],
  [/^\/reset-password$/, "Đặt lại mật khẩu · Cafe 448"],
  [/^\/ho-so$/, "Hồ sơ của bạn · Cafe 448"],
  [/^\/chat$/, "Cộng đồng Cafe 448"],
  [/^\/(shifts|payroll)$/, "Ca làm · Cafe 448"],
  [/^\/dat-mon$/, "Gọi món · Cafe 448"],
  [/^\/tai-ban$/, "Thực đơn tại bàn · Cafe 448"],
  [/^\/hoa-don\/[\w-]+$/, "Hoá đơn · Cafe 448"],
  [/^\/orders$/, "Đơn hàng · Cafe 448"],
  [/^\/orders\/\d+\/edit$/, "Sửa đơn · Cafe 448"],
  [/^\/orders\/new$/, "Tạo đơn tại quầy · Cafe 448"],
];
export const INDEXABLE_PAGES = Object.keys(STATIC_PAGES).filter((path) => !STATIC_PAGES[path].noindex);
export const groupOfPath = (path) => BEVERAGE_CATEGORIES.find((category) => category.path === path);

const finish = (path, page) => ({
  title: page.title,
  description: page.description ?? STATIC_PAGES["/"].description,
  url: absoluteUrl(path),
  image: absoluteUrl(page.image ?? DEFAULT_IMAGE),
  type: page.type ?? "website",
  noindex: Boolean(page.noindex),
  ld: page.ld ?? [],
});

function menuLd(items) {
  return {
    "@type": "Menu",
    name: `Menu ${SITE_NAME}`,
    inLanguage: "vi",
    hasMenuSection: BEVERAGE_CATEGORIES.map((category) => ({
      "@type": "MenuSection",
      name: category.label,
      hasMenuItem: items
        .filter((item) => item.category === category.value)
        .map((item) => ({
          "@type": "MenuItem",
          name: item.name,
          url: absoluteUrl(getMenuItemPath(item)),
          offers: { "@type": "Offer", price: item.price, priceCurrency: "VND" },
        })),
    })).filter((section) => section.hasMenuItem.length > 0),
  };
}

/** Trang của một nhóm món, ví dụ /menu/tra: tiêu đề và mô tả ghi giá thật của các món đang bán. */
function menuGroupMeta(category, menu) {
  const items = menu.filter((item) => item.category === category.value);
  const name = category.label.toLowerCase();
  const short = (price) => `${price / 1000}k`;
  const prices = items.map((item) => item.price);
  const [low, high] = [Math.min(...prices), Math.max(...prices)];
  const cost = items.length === 0 ? "" : low === high ? `đồng giá ${short(low)}` : `từ ${short(low)} đến ${short(high)}`;
  const names = items.map((item) => item.name.toLowerCase()).join(", ");
  return finish(category.path, {
    title: items.length ? `${category.label} ở 448 Tây Sơn: ${items.length} món ${cost} · Cafe 448` : `${category.label} · Cafe 448`,
    description: items.length
      ? `${items.length} món ${name} tại Cafe 448, ${ADDRESS}, ${cost}: ${names}. Xem vị từng ly, đặt trước trên web.`
      : `Các món ${name} tại Cafe 448, ${ADDRESS}.`,
    image: stockSrc(category.headPhoto, 1200),
    noindex: items.length === 0,
    ld: [
      { "@context": "https://schema.org", ...menuLd(items), name: `${category.label} ở ${SITE_NAME}`, url: absoluteUrl(category.path), image: absoluteUrl(stockSrc(category.headPhoto, 1200)) },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: guideOf(category, items).faq.map(([question, answer]) => ({
          "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      },
      breadcrumbLd([["Trang chủ", "/"], ["Menu", "/menu"], [category.label, category.path]]),
    ],
  });
}

export function cafeLd(items = []) {
  const drinks = items.filter((item) => !isShopCategory(item.category));
  const prices = drinks.map((item) => item.price);
  return {
    "@context": "https://schema.org",
    "@type": "CafeOrCoffeeShop",
    "@id": `${SITE_URL}/#quan`,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    image: CAFE.photos.map((photo) => absoluteUrl(photo.src)),
    telephone: `+84${PHONE_TEL.slice(1)}`,
    address: {
      "@type": "PostalAddress",
      streetAddress: CAFE.address.street,
      addressLocality: CAFE.address.district,
      addressRegion: CAFE.address.city,
      addressCountry: "VN",
    },
    openingHoursSpecification: {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
      opens: OPENS,
      closes: CLOSES,
    },
    hasMap: MAPS_URL,
    sameAs: [FACEBOOK_URL],
    currenciesAccepted: "VND",
    ...(prices.length
      ? { priceRange: `${Math.min(...prices).toLocaleString("vi-VN")}đ - ${Math.max(...prices).toLocaleString("vi-VN")}đ`, hasMenu: menuLd(drinks) }
      : {}),
  };
}

export function breadcrumbLd(entries) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: entries.map(([name, path], index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: absoluteUrl(path),
    })),
  };
}

export function menuItemMeta(item) {
  const path = getMenuItemPath(item);
  const isShop = isShopCategory(item.category);
  const price = `${item.price.toLocaleString("vi-VN")}đ`;
  const hasPhoto = !isIllustration(item.image);
  const about = item.description || productGuide(item)?.lead;
  const summary = about ? `${about.replace(/\.?$/, ".")} ` : "";
  return finish(path, {
    title: `${item.name} ${price} · Cafe 448`,
    description: `${summary}${item.name} giá ${price} tại Cafe 448, ${ADDRESS}. Đặt trước trên web, ghé quán nhận.`,
    image: hasPhoto ? item.image : undefined,
    type: "product",
    // Trang món chưa có gì để đọc thì chưa mời Google lập chỉ mục.
    noindex: !hasStory(item),
    ld: [
      {
        "@context": "https://schema.org",
        "@type": isShop ? "Product" : "MenuItem",
        name: item.name,
        ...(about ? { description: about } : {}),
        ...(hasPhoto ? { image: item.galleryImages.map((image) => absoluteUrl(image.url)) } : {}),
        offers: {
          "@type": "Offer",
          price: item.price,
          priceCurrency: "VND",
          availability: `https://schema.org/${item.status === "soldout" ? "OutOfStock" : "InStock"}`,
          url: absoluteUrl(path),
        },
      },
      breadcrumbLd([
        ["Trang chủ", "/"],
        ...(isShop ? [["Cửa hàng", "/shop"]] : [["Menu", "/menu"], [getMenuCategory(item.category).label, getMenuCategory(item.category).path]]),
        [item.name, path],
      ]),
    ],
  });
}

export function postMeta(post) {
  const path = `/blog/${post.slug}`;
  return finish(path, {
    title: `${post.seoTitle || post.title} · Cafe 448`,
    description: post.seoDescription || post.description,
    image: post.shareImage,
    type: "article",
    ld: [
      {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: post.title,
        description: post.description,
        inLanguage: "vi",
        datePublished: post.date,
        dateModified: post.updated || post.date,
        image: absoluteUrl(post.shareImage ?? DEFAULT_IMAGE),
        mainEntityOfPage: absoluteUrl(path),
        author: { "@type": "Organization", name: SITE_NAME, url: `${SITE_URL}/` },
        publisher: { "@id": `${SITE_URL}/#quan`, "@type": "CafeOrCoffeeShop", name: SITE_NAME },
      },
      breadcrumbLd([["Trang chủ", "/"], ["Blog", "/blog"], [post.title, path]]),
    ],
  });
}

export const notFoundMeta = (path) =>
  finish(path, { title: "Không tìm thấy trang · Cafe 448", noindex: true });

/** data: dữ liệu theo đường dẫn API, giống dữ liệu nhúng trong HTML. Trả null khi trang tự khai báo (món, bài viết). */
export function pageMeta(path, data = {}) {
  const page = STATIC_PAGES[path];
  if (page) {
    const items = data["/menu"] ?? [];
    const emptyShop = path === "/shop" && !items.some((item) => isShopCategory(item.category));
    const crumbs = path === "/" ? [] : [breadcrumbLd([["Trang chủ", "/"], [page.title.split(" · ")[0], path]])];
    return finish(path, {
      ...page,
      noindex: page.noindex || emptyShop,
      ld: ["/", "/menu", "/visit"].includes(path) ? [cafeLd(items), ...crumbs] : crumbs,
    });
  }
  const group = groupOfPath(path);
  if (group) return menuGroupMeta(group, data["/menu"] ?? []);
  const privatePage = PRIVATE_TITLES.find(([pattern]) => pattern.test(path));
  if (privatePage) return finish(path, { title: privatePage[1], noindex: true });
  return /^\/(menu|shop|blog)\/[^/]+$/.test(path) ? null : notFoundMeta(path);
}
