// Trình soạn thảo bài viết cho /quan-tri, dựng trên TipTap (ProseMirror).
// Ảnh: kéo thả, dán, hoặc chọn file; tự thu nhỏ còn tối đa 1600px và đổi sang WebP trước khi tải lên.
// Video: file MP4/WebM tải lên máy chủ, hoặc link YouTube (nhúng bằng youtube-nocookie).
// Máy chủ lọc lại HTML khi lưu (content.js), nên trình soạn thảo chỉ cần tạo HTML gọn.
import { Editor, Node, mergeAttributes } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Youtube from '@tiptap/extension-youtube';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import CharacterCount from '@tiptap/extension-character-count';
import './editor.css';

const Video = Node.create({
  name: 'video', group: 'block', atom: true, draggable: true,
  addAttributes() { return { src: { default: null }, poster: { default: null } }; },
  parseHTML() { return [{ tag: 'video[src]' }]; },
  renderHTML({ HTMLAttributes }) { return ['video', mergeAttributes(HTMLAttributes, { controls: '', playsinline: '', preload: 'metadata' })]; },
  addCommands() { return { setVideo: attrs => ({ commands }) => commands.insertContent({ type: this.name, attrs }) }; },
});

const ICON = {
  bold: 'M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z',
  italic: 'M10 5h8M6 19h8M14 5l-4 14',
  underline: 'M7 4v7a5 5 0 0 0 10 0V4M5 20h14',
  strike: 'M5 12h14M16 6.5A4 3 0 0 0 8 7c0 4 9 3 9 7a4 3 0 0 1-9 .5',
  bullet: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  ordered: 'M10 6h10M10 12h10M10 18h10M4 5l1.5-1v5M3.5 14.5a1.5 1.5 0 1 1 2.5 1L3.5 19H6.5',
  quote: 'M6 17c-1.5-1-2-3-2-5 0-3 2-5 5-6M14 17c-1.5-1-2-3-2-5 0-3 2-5 5-6',
  hr: 'M3 12h18',
  left: 'M4 6h16M4 10h10M4 14h16M4 18h10', center: 'M4 6h16M7 10h10M4 14h16M7 18h10', right: 'M4 6h16M10 10h10M4 14h16M10 18h10',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  image: 'M4 5h16v14H4zM4 15l4-4 5 5 3-3 4 4M15 9.5h.01',
  video: 'M4 6h11v12H4zM15 10l5-3v10l-5-3',
  youtube: 'M3 8.5a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM10 9v6l5-3z',
  library: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  alt: 'M4 6h16M4 12h10M4 18h7M17 15l3 3-3 3',
};
const svg = d => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (html) e.innerHTML = html; return e; };

// Thu nhỏ ảnh còn tối đa 1600px và đổi sang WebP (GIF giữ nguyên để không mất chuyển động)
export async function prepareImage(file, max = 1600) {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.84));
    if (!blob || (k === 1 && blob.size >= file.size && /webp|jpeg/.test(file.type))) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' });
  } catch { return file; }
}
const altFromName = n => n.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

export function create(host, opts) {
  const { html = '', upload, listMedia, onChange } = opts;
  host.classList.add('pe');
  const bar = el('div', { class: 'pe-bar', role: 'toolbar', 'aria-label': 'Định dạng bài viết' });
  const body = el('div', { class: 'pe-body' });
  const foot = el('div', { class: 'pe-foot' });
  const busy = el('div', { class: 'pe-busy hidden', role: 'status' });
  host.replaceChildren(bar, body, foot, busy);

  const editor = new Editor({
    element: body,
    content: html,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Underline,
      Link.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener', target: null } }),
      Image.configure({ inline: false }),
      Video,
      Youtube.configure({ nocookie: true, width: 640, height: 360, controls: true }),
      Placeholder.configure({ placeholder: 'Viết nội dung bài ở đây… Kéo thả hoặc dán ảnh vào để chèn.' }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      CharacterCount,
    ],
    editorProps: {
      attributes: { class: 'pe-content', 'aria-label': 'Nội dung bài viết' },
      handleDrop: (view, e, _s, moved) => { if (moved || !e.dataTransfer?.files?.length) return false; e.preventDefault(); insertFiles([...e.dataTransfer.files]); return true; },
      handlePaste: (view, e) => { const f = [...(e.clipboardData?.files || [])]; if (!f.length) return false; e.preventDefault(); insertFiles(f); return true; },
    },
    onUpdate: () => { refresh(); onChange && onChange(); },
    onSelectionUpdate: () => refresh(),
  });

  // ---- tải file ----
  async function insertFiles(files) {
    for (const f of files) {
      if (/^image\//.test(f.type)) {
        const file = await prepareImage(f);
        const r = await send(file); if (!r) continue;
        editor.chain().focus().setImage({ src: r.url, alt: altFromName(f.name) }).run();
      } else if (/^video\/(mp4|webm)$/.test(f.type)) {
        const r = await send(f); if (!r) continue;
        editor.chain().focus().setVideo({ src: r.url }).run();
      } else toast('Chỉ chèn được ảnh hoặc video MP4, WebM.');
    }
  }
  async function send(file) {
    busy.textContent = `Đang tải lên ${file.name}…`; busy.classList.remove('hidden');
    try { return await upload(file, p => { busy.textContent = `Đang tải lên ${file.name}… ${Math.round(p * 100)}%`; }); }
    catch (e) { toast(e.message || 'Tải lên thất bại.'); return null; }
    finally { busy.classList.add('hidden'); }
  }
  const pick = accept => new Promise(res => { const i = el('input', { type: 'file', accept, multiple: '' }); i.onchange = () => res([...i.files]); i.click(); });
  function toast(t) { busy.textContent = t; busy.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => busy.classList.add('hidden'), 3000); }

  // ---- thư viện ảnh đã tải ----
  async function library() {
    const items = (await listMedia().catch(() => [])) || [];
    const dlg = el('dialog', { class: 'pe-lib' });
    const grid = el('div', { class: 'pe-lib-grid' });
    dlg.append(el('header', {}, '<b>Thư viện ảnh và video</b><button type="button" class="pe-x" aria-label="Đóng">✕</button>'), grid);
    if (!items.length) grid.append(el('p', { class: 'pe-empty' }, 'Chưa có ảnh nào. Bấm nút ảnh hoặc kéo thả ảnh vào bài để tải lên.'));
    for (const it of items) {
      const b = el('button', { type: 'button', class: 'pe-lib-item', title: it.url });
      b.innerHTML = it.video ? `<video src="${it.url}" preload="metadata" muted></video><span>Video</span>` : `<img src="${it.url}" alt="" loading="lazy">`;
      b.onclick = () => { if (it.video) editor.chain().focus().setVideo({ src: it.url }).run(); else editor.chain().focus().setImage({ src: it.url, alt: '' }).run(); dlg.close(); };
      grid.append(b);
    }
    dlg.querySelector('.pe-x').onclick = () => dlg.close();
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg); dlg.showModal();
  }

  // ---- thanh công cụ ----
  const B = [];
  const btn = (name, title, run, active) => { const b = el('button', { type: 'button', class: 'pe-btn', title, 'aria-label': title }, svg(ICON[name])); b.onclick = () => run(); B.push([b, active]); bar.append(b); return b; };
  const sep = () => bar.append(el('span', { class: 'pe-sep' }));
  const block = el('select', { class: 'pe-select', 'aria-label': 'Kiểu đoạn' });
  block.innerHTML = '<option value="p">Đoạn văn</option><option value="h2">Tiêu đề lớn</option><option value="h3">Tiêu đề nhỏ</option>';
  block.onchange = () => { const c = editor.chain().focus(); if (block.value === 'p') c.setParagraph().run(); else c.toggleHeading({ level: block.value === 'h2' ? 2 : 3 }).run(); };
  bar.append(block); sep();
  const ch = () => editor.chain().focus();
  btn('bold', 'In đậm (Ctrl+B)', () => ch().toggleBold().run(), () => editor.isActive('bold'));
  btn('italic', 'In nghiêng (Ctrl+I)', () => ch().toggleItalic().run(), () => editor.isActive('italic'));
  btn('underline', 'Gạch chân (Ctrl+U)', () => ch().toggleUnderline().run(), () => editor.isActive('underline'));
  btn('strike', 'Gạch ngang', () => ch().toggleStrike().run(), () => editor.isActive('strike'));
  btn('link', 'Chèn liên kết', () => {
    const prev = editor.getAttributes('link').href || '';
    const url = window.prompt('Địa chỉ liên kết (để trống để bỏ liên kết):', prev || 'https://');
    if (url === null) return;
    if (!url.trim() || url.trim() === 'https://') return ch().extendMarkRange('link').unsetLink().run();
    const u = url.trim();
    if (!/^(https?:\/\/|\/|mailto:|tel:)/.test(u)) return toast('Liên kết phải bắt đầu bằng https://, / , mailto: hoặc tel:');
    ch().extendMarkRange('link').setLink({ href: u }).run();
  }, () => editor.isActive('link'));
  sep();
  btn('bullet', 'Danh sách chấm', () => ch().toggleBulletList().run(), () => editor.isActive('bulletList'));
  btn('ordered', 'Danh sách số', () => ch().toggleOrderedList().run(), () => editor.isActive('orderedList'));
  btn('quote', 'Trích dẫn', () => ch().toggleBlockquote().run(), () => editor.isActive('blockquote'));
  btn('hr', 'Đường kẻ ngang', () => ch().setHorizontalRule().run());
  sep();
  btn('left', 'Căn trái', () => ch().setTextAlign('left').run(), () => editor.isActive({ textAlign: 'left' }));
  btn('center', 'Căn giữa', () => ch().setTextAlign('center').run(), () => editor.isActive({ textAlign: 'center' }));
  btn('right', 'Căn phải', () => ch().setTextAlign('right').run(), () => editor.isActive({ textAlign: 'right' }));
  sep();
  btn('image', 'Chèn ảnh (tự nén sang WebP)', async () => insertFiles(await pick('image/jpeg,image/png,image/webp,image/gif,image/avif')));
  const altBtn = btn('alt', 'Mô tả ảnh đang chọn (cho Google và người khiếm thị)', () => {
    const cur = editor.getAttributes('image').alt || '';
    const v = window.prompt('Mô tả ngắn nội dung ảnh:', cur); if (v !== null) ch().updateAttributes('image', { alt: v.slice(0, 160) }).run();
  });
  btn('video', 'Chèn video MP4 hoặc WebM (tối đa 80 MB)', async () => insertFiles(await pick('video/mp4,video/webm')));
  btn('youtube', 'Chèn video YouTube', () => {
    const url = window.prompt('Dán link YouTube:'); if (!url) return;
    if (!ch().setYoutubeVideo({ src: url.trim() }).run()) toast('Link YouTube không hợp lệ.');
  });
  btn('library', 'Thư viện ảnh đã tải', library);
  sep();
  btn('undo', 'Hoàn tác (Ctrl+Z)', () => ch().undo().run());
  btn('redo', 'Làm lại (Ctrl+Y)', () => ch().redo().run());

  function refresh() {
    for (const [b, active] of B) if (active) b.classList.toggle('on', !!active());
    altBtn.disabled = !editor.isActive('image');
    block.value = editor.isActive('heading', { level: 2 }) ? 'h2' : editor.isActive('heading', { level: 3 }) ? 'h3' : 'p';
    const words = editor.storage.characterCount.words();
    foot.textContent = `${words.toLocaleString('vi-VN')} từ · khoảng ${Math.max(1, Math.round(words / 200))} phút đọc`;
  }
  refresh();

  return {
    getHTML: () => (editor.isEmpty ? '' : editor.getHTML()),
    setHTML: h => editor.commands.setContent(h || ''),
    isEmpty: () => editor.isEmpty,
    words: () => editor.storage.characterCount.words(),
    focus: () => editor.commands.focus(),
    destroy: () => editor.destroy(),
  };
}
