// Các góc nhìn của mô hình 3D và lời giới thiệu từng tầng. Không dùng three, nên máy chủ cũng đọc được.
const view = (id, label, note, height, radius, theta, phi) => ({ id, label, note, target: [0, height, 0], radius, theta, phi });

export const TOUR_VIEWS = [
  view("all", "Toàn cảnh", "Căn nhà có bốn tầng. Khách ngồi ở tầng 1 và tầng 2.", 6.5, 25, -0.75, 1.15),
  view("1", "Tầng 1", "Quầy bar, bàn cao và lối lên tầng 2.", 1.6, 11.5, -0.95, 1.32),
  view("2", "Tầng 2", "Tường gạch, sofa xanh, cây hoa đào và ban công nhìn xuống phố.", 4.9, 11.5, -0.95, 1.25),
  view("3", "Tầng 3", "Khu riêng của quán, không phải chỗ ngồi cho khách.", 8.2, 11.5, -0.95, 1.28),
  view("4", "Tầng 4", "Kho của quán, không phải chỗ ngồi cho khách.", 11.5, 11.5, -0.95, 1.28),
];

// Góc nhìn được canh cho khung ngang từ tỉ lệ này trở lên.
const DESIGN_ASPECT = 1.4;

/** Khoảng cách máy quay cho khung có tỉ lệ ngang/dọc này. Khung hẹp thì lùi ra để thấy đủ bề ngang. */
export function viewRadius({ radius, id }, aspect) {
  if (aspect >= DESIGN_ASPECT) return radius;
  // Toàn cảnh là khối cao và hẹp, nên khung dọc gần như đã vừa.
  const reach = id === "all" ? 0.35 : 0.75;
  return radius * (1 + (DESIGN_ASPECT / aspect - 1) * reach);
}
