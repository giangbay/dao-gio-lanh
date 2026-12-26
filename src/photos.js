// Ảnh thật của Cafe 448. Ảnh gốc ở public/photos, các cỡ dùng trên web do scripts/make-photos.sh cắt ra.
// Thêm ảnh mới: chép ảnh vào public/photos, thêm một dòng ở script và một mục ở đây.
const photo = (name, width, height, widths, alt) => ({ key: name, width, height, widths, alt });

export const PHOTOS = {
  front: photo("mat-tien", 800, 1031, [480, 800], "Mặt tiền Cafe 448 ở số 448 Tây Sơn buổi tối, dây đèn vàng trước cửa kính"),
  sign: photo("bien-hieu", 800, 558, [480, 800], "Biển gỗ Café 448 Tây Sơn sáng đèn, bên cạnh là biển số nhà 448"),
  floorOne: photo("tang-1", 1200, 1500, [480, 800, 1200], "Tầng 1 Cafe 448: tường gỗ, sàn gỗ sáng, bàn ghế cao và quầy bar trắng phía trong"),
  bar: photo("quay-pha-che", 1200, 1200, [480, 800, 1200], "Quầy pha chế Cafe 448: máy xay cà phê, máy pha và tủ mát trái cây"),
  barCorner: photo("quay-bar", 1200, 1212, [480, 800, 1200], "Góc quầy bar Cafe 448 với kệ búp bê lật đật và tủ mát trái cây"),
  grinder: photo("may-xay", 800, 1000, [480, 800], "Máy xay cà phê đặt trên quầy bar của Cafe 448"),
  dolls: photo("lat-dat", 480, 411, [480], "Kệ búp bê lật đật và búp bê Nga trên tường gỗ của quán"),
  floorTwo: photo("tang-2", 1200, 1340, [480, 800, 1200], "Tầng 2 Cafe 448: sofa xanh, tường gạch, cây hoa đào và cửa kính lùa ra ban công"),
  floorTwoWide: photo("tang-2-ngang", 1200, 772, [480, 800, 1200], "Tầng 2 Cafe 448 nhìn ngang: cây hoa đào, tường gạch, sofa xanh và bàn ghế gỗ"),
  blossom: photo("hoa-dao", 800, 983, [480, 800], "Cây hoa đào trang trí giữa tầng 2, cạnh tường gạch"),
  sofa: photo("sofa", 800, 737, [480, 800], "Sofa xanh và bàn ghế gỗ ở tầng 2 Cafe 448"),
};

export function photoSrc(photoItem, width = 1200) {
  const size = photoItem.widths.find((candidate) => candidate >= width) ?? photoItem.widths.at(-1);
  return `/photos/web/${photoItem.key}-${size}.webp`;
}

export function photoSrcSet(photoItem) {
  return photoItem.widths
    .map((width) => `/photos/web/${photoItem.key}-${width}.webp ${width}w`)
    .join(", ");
}
