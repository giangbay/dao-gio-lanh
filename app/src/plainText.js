/** Bỏ dấu tiếng Việt để gõ "ca phe" vẫn tìm ra "Cà phê". */
export const plain = (value) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

/** Mọi từ trong ô tìm đều có trong đoạn chữ, không cần đúng thứ tự. */
export function matcher(query) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return (text) => {
    const target = plain(text);
    return words.every((word) => target.includes(word));
  };
}
