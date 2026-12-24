// Lọc HTML của bài viết và đổi Markdown sang HTML.
import { marked } from "marked";
import sanitizeHtml from "sanitize-html";

const YOUTUBE_HOSTS = ["www.youtube-nocookie.com", "www.youtube.com", "youtube.com"];
export const isLocalMedia = (url) =>
  /^\/uploads\/\d{4}-\d{2}\/[0-9a-f]{20}\.(?:webp|jpe?g|png|gif|avif|mp4|webm)$/.test(url);
const isSafeSource = (url) => isLocalMedia(url) || /^\/(?:photos|minh-hoa)\/[\w./-]+$/.test(url) || /^https:\/\/[^\s"'<>]+$/.test(url);
const textAlign = { "text-align": [/^(?:left|right|center|justify)$/] };

const OPTIONS = {
  allowedTags: ["p", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "mark", "code", "pre", "a", "ul", "ol", "li", "blockquote", "hr", "br",
    "img", "figure", "figcaption", "video", "source", "iframe", "div", "table", "thead", "tbody", "tr", "th", "td"],
  allowedAttributes: {
    a: ["href", "title", "target", "rel"],
    img: ["src", "alt", "title", "width", "height", "loading", "decoding"],
    video: ["src", "poster", "controls", "playsinline", "preload", "width", "height", "muted", "loop"],
    source: ["src", "type"],
    iframe: ["src", "title", "width", "height", "allowfullscreen", "loading", "allow", "frameborder"],
    div: ["data-youtube-video", "data-video"],
    th: ["colspan", "rowspan"], td: ["colspan", "rowspan"],
    p: ["style"], h2: ["style"], h3: ["style"], h4: ["style"],
  },
  allowedStyles: { "*": textAlign },
  allowedSchemes: ["https", "mailto", "tel"],
  allowedSchemesByTag: { a: ["https", "http", "mailto", "tel"] },
  allowProtocolRelative: false,
  allowedIframeHostnames: YOUTUBE_HOSTS,
  transformTags: {
    a: (_tag, attributes) => {
      const href = attributes.href || "";
      const next = { href };
      if (attributes.title) next.title = attributes.title;
      if (/^https?:\/\//.test(href) && !/^https:\/\/cafe448\.com(?:\/|$)/.test(href)) {
        next.target = "_blank";
        next.rel = "noopener nofollow";
      }
      return { tagName: "a", attribs: next };
    },
    img: (_tag, attributes) => ({ tagName: "img", attribs: { ...attributes, loading: "lazy", decoding: "async" } }),
    video: (_tag, attributes) => ({ tagName: "video", attribs: { ...attributes, controls: "", playsinline: "", preload: "metadata" } }),
    iframe: (_tag, attributes) => {
      // YouTube: luôn dùng tên miền không cookie.
      let src = "";
      try {
        const url = new URL(String(attributes.src || ""));
        if (YOUTUBE_HOSTS.includes(url.hostname)) {
          url.hostname = "www.youtube-nocookie.com";
          src = url.toString();
        }
      } catch {
        // Địa chỉ hỏng thì bỏ khung video.
      }
      return {
        tagName: "iframe",
        attribs: { src, title: attributes.title || "Video YouTube", loading: "lazy", allowfullscreen: "true", allow: "accelerometer; encrypted-media; gyroscope; picture-in-picture" },
      };
    },
  },
  exclusiveFilter: (frame) =>
    (["img", "video", "source"].includes(frame.tag) && frame.attribs.src !== undefined && !isSafeSource(frame.attribs.src)) ||
    (frame.tag === "iframe" && !frame.attribs.src),
};

export const cleanHtml = (html) => sanitizeHtml(String(html || ""), OPTIONS);
export const markdownToHtml = (markdown) =>
  cleanHtml(marked.parse(String(markdown || "").replace(/^# /gm, "## "), { gfm: true }));
export const textOf = (html) =>
  sanitizeHtml(String(html || ""), { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, " ").trim();
