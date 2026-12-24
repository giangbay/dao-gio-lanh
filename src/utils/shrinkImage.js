/** Thu ảnh về cạnh dài tối đa 1600px ngay trên máy người dùng để gửi nhanh. Trả về canvas. */
export async function shrinkImage(file, maxSide = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Ảnh chụp từ điện thoại thành WebP nhẹ trước khi tải lên. Ảnh động và ảnh đã nhẹ thì giữ nguyên. */
export async function toWebImage(file) {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) return file;
  const canvas = await shrinkImage(file).catch(() => null);
  const blob = canvas && (await new Promise((done) => canvas.toBlob(done, "image/webp", 0.84)));
  // Trình duyệt không ghi được WebP sẽ trả PNG, thường nặng hơn ảnh gốc.
  return blob?.type === "image/webp" && blob.size < file.size ? blob : file;
}
