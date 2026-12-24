import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useApiResource } from "../../api.js";
import { pageMeta } from "../../utils/seo.js";

function setTag(selector, tagName, attributes) {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = document.createElement(tagName);
    document.head.append(element);
  }
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
}

/** Cập nhật thẻ <head> khi chuyển trang trong trình duyệt. Lần tải đầu đã có sẵn từ máy chủ. */
export default function SeoMetadata({ meta }) {
  const serialized = JSON.stringify(meta);
  useEffect(() => {
    const page = JSON.parse(serialized);
    if (!page) return;
    document.title = page.title;
    for (const [name, content] of [
      ["description", page.description],
      ["robots", page.noindex ? "noindex, follow" : "index, follow, max-image-preview:large"],
      ["twitter:card", "summary_large_image"],
    ]) {
      setTag(`meta[name="${name}"]`, "meta", { name, content });
    }
    for (const [property, content] of [
      ["og:type", page.type],
      ["og:title", page.title],
      ["og:description", page.description],
      ["og:url", page.url],
      ["og:image", page.image],
    ]) {
      setTag(`meta[property="${property}"]`, "meta", { property, content });
    }
    setTag('link[rel="canonical"]', "link", { rel: "canonical", href: page.url });
    document.head.querySelectorAll('script[type="application/ld+json"]').forEach((node) => node.remove());
    for (const block of page.ld) {
      const script = document.createElement("script");
      script.type = "application/ld+json";
      script.textContent = JSON.stringify(block);
      document.head.append(script);
    }
  }, [serialized]);
  return null;
}

/** Các trang có tiêu đề cố định. Trang món và trang bài viết tự khai báo khi đã có dữ liệu. */
export function RouteMetadata() {
  const { pathname } = useLocation();
  const { data: items } = useApiResource("/menu");
  const path = pathname.replace(/(.)\/+$/, "$1");
  return <SeoMetadata meta={pageMeta(path, { "/menu": items })} />;
}
