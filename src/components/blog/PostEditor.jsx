// Trình soạn thảo bài viết: kéo thả, dán hoặc chọn ảnh và video; nhúng YouTube. Máy chủ lọc lại HTML khi lưu.
import { useRef, useState } from "react";
import { mergeAttributes, Node } from "@tiptap/core";
import CharacterCount from "@tiptap/extension-character-count";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import Youtube from "@tiptap/extension-youtube";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { fetchApi, uploadMedia } from "../../api.js";
import { toWebImage } from "../../utils/shrinkImage.js";

const IMAGE_TYPES = "image/jpeg,image/png,image/webp,image/gif,image/avif";
const VIDEO_TYPES = "video/mp4,video/webm";

const Video = Node.create({
  name: "video",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({ src: { default: null }, poster: { default: null } }),
  parseHTML: () => [{ tag: "video[src]" }],
  renderHTML: ({ HTMLAttributes }) =>
    ["video", mergeAttributes(HTMLAttributes, { controls: "", playsinline: "", preload: "metadata" })],
});

const EXTENSIONS = [
  StarterKit.configure({ heading: { levels: [2, 3] } }),
  Underline,
  Link.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener", target: null } }),
  Image.configure({ inline: false }),
  Video,
  Youtube.configure({ nocookie: true, width: 640, height: 360 }),
  Placeholder.configure({ placeholder: "Viết nội dung bài ở đây. Kéo thả hoặc dán ảnh vào để chèn." }),
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  CharacterCount,
];

const ICONS = {
  bold: "M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z",
  italic: "M10 5h8M6 19h8M14 5l-4 14",
  underline: "M7 4v7a5 5 0 0 0 10 0V4M5 20h14",
  strike: "M5 12h14M16 6.5A4 3 0 0 0 8 7c0 4 9 3 9 7a4 3 0 0 1-9 .5",
  bullet: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  ordered: "M10 6h10M10 12h10M10 18h10M4 5l1.5-1v5M3.5 14.5a1.5 1.5 0 1 1 2.5 1L3.5 19H6.5",
  quote: "M6 17c-1.5-1-2-3-2-5 0-3 2-5 5-6M14 17c-1.5-1-2-3-2-5 0-3 2-5 5-6",
  rule: "M3 12h18",
  left: "M4 6h16M4 10h10M4 14h16M4 18h10",
  center: "M4 6h16M7 10h10M4 14h16M7 18h10",
  right: "M4 6h16M10 10h10M4 14h16M10 18h10",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  image: "M4 5h16v14H4zM4 15l4-4 5 5 3-3 4 4M15 9.5h.01",
  video: "M4 6h11v12H4zM15 10l5-3v10l-5-3",
  youtube: "M3 8.5a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM10 9v6l5-3z",
  library: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  redo: "M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
};

const altFromName = (name) => name.replace(/\.\w+$/, "").replace(/[-_\s]+/g, " ").trim().slice(0, 120);

function Library({ onPick, onClose }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  function open(dialog) {
    if (!dialog || dialog.open) return;
    dialog.showModal();
    fetchApi("/admin/cms/media").then(setItems).catch((problem) => setError(problem.message));
  }
  return (
    <dialog className="post-library" ref={open} onClose={onClose} aria-label="Thư viện ảnh và video">
      <header>
        <strong>Thư viện ảnh và video</strong>
        <button type="button" onClick={onClose} aria-label="Đóng">×</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {!items && !error && <p>Đang tải…</p>}
      {items?.length === 0 && <p>Chưa có ảnh nào. Kéo thả ảnh vào bài để tải lên.</p>}
      <div className="post-library-grid">
        {items?.map((item) => (
          <button type="button" key={item.url} onClick={() => onPick(item)}>
            {item.video
              ? <video src={item.url} preload="metadata" muted aria-label="Video" />
              : <img src={item.url} alt="" loading="lazy" />}
          </button>
        ))}
      </div>
    </dialog>
  );
}

/** Ô hỏi nhanh ngay dưới thanh công cụ: liên kết, mô tả ảnh, đường dẫn YouTube. */
function QuickPrompt({ label, initial, placeholder, onSubmit, onClose }) {
  const [value, setValue] = useState(initial);
  // Thẻ form lồng trong form là không hợp lệ, nên bắt phím Enter ở đây.
  function onKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      onSubmit(value.trim());
    }
    if (event.key === "Escape") onClose();
  }
  return (
    <div className="post-editor-prompt">
      <label>
        <span>{label}</span>
        <input autoFocus value={value} placeholder={placeholder} maxLength={1000} onChange={(event) => setValue(event.target.value)} onKeyDown={onKeyDown} />
      </label>
      <button className="button button-small" type="button" onClick={() => onSubmit(value.trim())}>Xong</button>
      <button className="button button-outline button-small" type="button" onClick={onClose}>Thôi</button>
    </div>
  );
}

/** onChange(html, text) chạy mỗi khi nội dung đổi. */
export default function PostEditor({ initialHtml, onChange }) {
  const [notice, setNotice] = useState("");
  const [prompt, setPrompt] = useState(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const fileInput = useRef(null);
  const insertRef = useRef(null);

  function takeFiles(event, files) {
    if (!files?.length) return false;
    event.preventDefault();
    insertRef.current([...files]);
    return true;
  }

  const editor = useEditor({
    extensions: EXTENSIONS,
    content: initialHtml,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: { class: "blog-article-content post-editor-content", "aria-label": "Nội dung bài viết" },
      handleDrop: (_view, event, _slice, moved) => !moved && takeFiles(event, event.dataTransfer?.files),
      handlePaste: (_view, event) => takeFiles(event, event.clipboardData?.files),
    },
    onUpdate: ({ editor: current }) =>
      onChange(current.isEmpty ? "" : current.getHTML(), current.getText({ blockSeparator: " " })),
  });
  if (!editor) return null;

  const chain = () => editor.chain().focus();
  const insertMedia = ({ url, video }, alt = "") =>
    chain().insertContent(video ? { type: "video", attrs: { src: url } } : { type: "image", attrs: { src: url, alt } }).run();

  insertRef.current = async (files) => {
    for (const file of files) {
      const video = VIDEO_TYPES.split(",").includes(file.type);
      if (!video && !IMAGE_TYPES.split(",").includes(file.type)) {
        setNotice(`Không chèn được "${file.name}". Bài viết nhận ảnh JPG, PNG, WebP và video MP4, WebM.`);
        return;
      }
      try {
        setNotice(`Đang tải lên ${file.name}…`);
        const { url } = await uploadMedia(await toWebImage(file), (part) =>
          setNotice(`Đang tải lên ${file.name}… ${Math.round(part * 100)}%`));
        insertMedia({ url, video }, altFromName(file.name));
        setNotice("");
      } catch (error) {
        setNotice(error.message);
        return;
      }
    }
  };

  function pickFiles(accept) {
    fileInput.current.accept = accept;
    fileInput.current.click();
  }

  function askLink() {
    setPrompt({
      label: "Địa chỉ liên kết (để trống để bỏ liên kết)",
      initial: editor.getAttributes("link").href ?? "",
      placeholder: "https://… hoặc /menu",
      onSubmit(url) {
        if (url && !/^(https?:\/\/|\/|mailto:|tel:)/.test(url)) return setNotice("Liên kết phải bắt đầu bằng https:// hoặc /");
        const target = chain().extendMarkRange("link");
        (url ? target.setLink({ href: url }) : target.unsetLink()).run();
        setNotice("");
        setPrompt(null);
      },
    });
  }

  function askYoutube() {
    setPrompt({
      label: "Dán link YouTube",
      initial: "",
      placeholder: "https://www.youtube.com/watch?v=…",
      onSubmit(url) {
        if (url && !chain().setYoutubeVideo({ src: url }).run()) return setNotice("Link YouTube chưa đúng.");
        setNotice("");
        setPrompt(null);
      },
    });
  }

  function askAlt() {
    setPrompt({
      label: "Mô tả ngắn nội dung ảnh, cho Google và người khiếm thị",
      initial: editor.getAttributes("image").alt ?? "",
      placeholder: "Ví dụ: ly cà phê muối trên bàn gỗ",
      onSubmit(alt) {
        chain().updateAttributes("image", { alt: alt.slice(0, 160) }).run();
        setPrompt(null);
      },
    });
  }

  const tool = (icon, label, onClick, active = false) => (
    <button type="button" className={active ? "is-active" : ""} title={label} aria-label={label} aria-pressed={active} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[icon]} /></svg>
    </button>
  );
  const block = editor.isActive("heading", { level: 2 }) ? "2" : editor.isActive("heading", { level: 3 }) ? "3" : "";
  const words = editor.storage.characterCount.words();

  return (
    <div className="post-editor">
      <div className="post-editor-toolbar" role="toolbar" aria-label="Định dạng bài viết">
        <select
          aria-label="Kiểu đoạn"
          value={block}
          onChange={({ target }) => (target.value ? chain().setHeading({ level: Number(target.value) }) : chain().setParagraph()).run()}
        >
          <option value="">Đoạn văn</option>
          <option value="2">Tiêu đề lớn</option>
          <option value="3">Tiêu đề nhỏ</option>
        </select>
        {tool("bold", "In đậm (Ctrl+B)", () => chain().toggleBold().run(), editor.isActive("bold"))}
        {tool("italic", "In nghiêng (Ctrl+I)", () => chain().toggleItalic().run(), editor.isActive("italic"))}
        {tool("underline", "Gạch chân (Ctrl+U)", () => chain().toggleUnderline().run(), editor.isActive("underline"))}
        {tool("strike", "Gạch ngang", () => chain().toggleStrike().run(), editor.isActive("strike"))}
        {tool("link", "Chèn liên kết", askLink, editor.isActive("link"))}
        <span aria-hidden="true" />
        {tool("bullet", "Danh sách chấm", () => chain().toggleBulletList().run(), editor.isActive("bulletList"))}
        {tool("ordered", "Danh sách số", () => chain().toggleOrderedList().run(), editor.isActive("orderedList"))}
        {tool("quote", "Trích dẫn", () => chain().toggleBlockquote().run(), editor.isActive("blockquote"))}
        {tool("rule", "Đường kẻ ngang", () => chain().setHorizontalRule().run())}
        <span aria-hidden="true" />
        {tool("left", "Căn trái", () => chain().setTextAlign("left").run(), editor.isActive({ textAlign: "left" }))}
        {tool("center", "Căn giữa", () => chain().setTextAlign("center").run(), editor.isActive({ textAlign: "center" }))}
        {tool("right", "Căn phải", () => chain().setTextAlign("right").run(), editor.isActive({ textAlign: "right" }))}
        <span aria-hidden="true" />
        {tool("image", "Chèn ảnh", () => pickFiles(IMAGE_TYPES))}
        {tool("video", "Chèn video MP4 hoặc WebM, tối đa 80 MB", () => pickFiles(VIDEO_TYPES))}
        {tool("youtube", "Chèn video YouTube", askYoutube)}
        {tool("library", "Thư viện ảnh đã tải", () => setLibraryOpen(true))}
        {editor.isActive("image") && (
          <button type="button" className="post-editor-alt" onClick={askAlt}>Mô tả ảnh</button>
        )}
        <span aria-hidden="true" />
        {tool("undo", "Hoàn tác (Ctrl+Z)", () => chain().undo().run())}
        {tool("redo", "Làm lại (Ctrl+Y)", () => chain().redo().run())}
      </div>
      {prompt && <QuickPrompt key={prompt.label} {...prompt} onClose={() => setPrompt(null)} />}
      {notice && <p className="post-editor-notice" role="status">{notice}</p>}
      <EditorContent editor={editor} />
      <p className="post-editor-count">
        {words.toLocaleString("vi-VN")} từ · khoảng {Math.max(1, Math.round(words / 200))} phút đọc
      </p>
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={({ target }) => {
          insertRef.current([...target.files]);
          target.value = "";
        }}
      />
      {libraryOpen && (
        <Library
          onClose={() => setLibraryOpen(false)}
          onPick={(item) => {
            insertMedia(item);
            setLibraryOpen(false);
          }}
        />
      )}
    </div>
  );
}
