/** Khoá riêng của mỗi đơn: gửi lại cùng khoá thì quán chỉ nhận một đơn. */
// crypto.randomUUID chỉ có trên HTTPS; bản chạy thử qua địa chỉ mạng nội bộ dùng cách này.
export function createClientKey() {
  if (window.crypto.randomUUID) return window.crypto.randomUUID();
  const hex = [...window.crypto.getRandomValues(new Uint8Array(16))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
