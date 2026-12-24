// Các góc nhìn của mô hình 3D và lời giới thiệu từng tầng. Không dùng three, nên máy chủ cũng đọc được.
/** closed: tạm thời chỉ hiện mờ, chưa vào xem được. */
export const FLOORS = [
  { id: 1, label: "Tầng 1", note: "Quầy bar, bàn cao và lối lên tầng 2." },
  { id: 2, label: "Tầng 2", note: "Tường gạch, sofa xanh, cây hoa đào và ban công nhìn xuống phố." },
  { id: 3, label: "Tầng 3", note: "Khu riêng của quán, không phải chỗ ngồi cho khách.", closed: true },
  { id: 4, label: "Tầng 4", note: "Kho của quán, không phải chỗ ngồi cho khách.", closed: true },
];

// Năm mặt của căn nhà, trừ mặt đất. theta: hướng đứng quanh nhà; phi: 0 là nhìn thẳng từ trên xuống.
export const SIDES = [
  { id: "front", label: "Trước", theta: 0, phi: 1.36 },
  { id: "right", label: "Phải", theta: Math.PI / 2, phi: 1.3 },
  { id: "back", label: "Sau", theta: Math.PI, phi: 1.3 },
  { id: "left", label: "Trái", theta: -Math.PI / 2, phi: 1.3 },
  { id: "top", label: "Trên", theta: 0, phi: 0.06 },
];

export const WALL_MODES = [
  { id: "auto", label: "Tự ẩn" },
  { id: "all", label: "Hiện đủ" },
  { id: "none", label: "Ẩn hết" },
];

const TILT = Math.tan((40 / 2) * (Math.PI / 180)); // nửa góc nhìn của máy quay 40 độ

/** Khoảng cách máy quay để thấy trọn một khối cao 2 × tall, rộng 2 × wide trong khung có tỉ lệ ngang/dọc aspect. */
export const fitRadius = (tall, wide, aspect) => Math.max(tall / TILT, wide / (TILT * aspect)) + 3;

/** Góc nhìn mở đầu: cả căn nhà, chếch từ phía phố. */
export const wholeHouse = (aspect) => ({ x: 0, y: 3.7, z: 0, radius: fitRadius(5.2, 3.9, aspect), theta: -0.75, phi: 1.14 });
/** Góc nhìn khi mục 3D chưa cuộn tới: đứng xa, căn nhà còn đóng kín. */
export const farAway = (aspect) => ({ ...wholeHouse(aspect), radius: fitRadius(7.3, 3.9, aspect) * 1.5, theta: 0.6, phi: 1.36 });
/** Nhìn vào một tầng, các tầng trên đã nhấc đi. */
export const intoFloor = (id, aspect) => ({ x: 0, y: (id - 1) * 3.3 + 1, z: 0, radius: fitRadius(2.6, 3.5, aspect), theta: -0.75, phi: 0.86 });
/** Một trong năm mặt, vừa khít phần nhà đang hiện (từ độ cao low tới high). */
export function fromSide({ theta, phi, id }, aspect, low = 0, high = 6.6) {
  const tall = (high - low) / 2 + 1.5;
  if (id === "top") return { x: 0, y: high - 1.5, z: 0, radius: fitRadius(5.4, 2.7, aspect), theta, phi };
  return { x: 0, y: (low + high) / 2, z: 0, radius: fitRadius(tall, id === "front" ? 2.9 : 5, aspect), theta, phi };
}
