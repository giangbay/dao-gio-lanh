// Màn chào khi vừa tới mục 3D: đứng ngoài phố, cửa mở, robot ra đón. Không dùng three.

/** Lời robot, mỗi câu hiện cho tới khi hết giờ hoặc khách bấm Tiếp. */
export const introLines = (hours) => [
  "Chào bạn, mình là robot của Cafe 448. Mời bạn vào quán.",
  `Tầng 1 có quầy bar. Tầng 2 có sofa xanh, cây hoa đào và ban công nhìn xuống phố. Quán mở ${hours} mỗi ngày.`,
  "Cuộn hoặc chụm hai ngón là đi qua từng góc quán, kéo để ngó quanh. Muốn hỏi món thì gọi mình nhé.",
];

const LINE_TIME = [3.8, 5.6, 5.2];
const isTall = (aspect) => aspect < 0.8;

/** Các cảnh theo thứ tự. line: câu robot nói ở cảnh đó. */
export const INTRO_SCENES = [
  { time: 1.7, lag: 0.9, pose: (aspect) => ({ x: 0.05, y: 1.75, z: 3.8, radius: isTall(aspect) ? 11 : 8, theta: 0.1, phi: 1.44 }) },
  { time: 1.5, lag: 0.8, opensDoor: true, pose: (aspect) => ({ x: 0, y: 1.25, z: 3.4, radius: isTall(aspect) ? 6.4 : 5.2, theta: 0.05, phi: 1.42 }) },
  ...LINE_TIME.map((time, line) => ({
    time,
    lag: 1,
    line,
    pose: (aspect) => ({ x: 0, y: 0.95, z: 3.1, radius: (isTall(aspect) ? 4.9 : 4.3) - line * 0.15, theta: [0.12, -0.14, 0.08][line], phi: 1.38 }),
  })),
];
