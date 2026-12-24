'use strict';
// =============================================================
//  Thế Giới Mở Roleplay - server (Node.js + WebSocket)
// =============================================================
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const zlib = require('zlib');
const { WebSocketServer } = require('ws');
const { pathToFileURL } = require('url');
const content = require('./content.js');

const PORT = process.env.PORT || 3000;
// Game Đảo Gió Lành tạm tắt để tiết kiệm tài nguyên: máy chủ chỉ phục vụ website quán (site/) và trang /quan-tri.
// Bật lại: đặt biến môi trường GAME=1.
const GAME_ON = process.env.GAME === '1';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const SAVE_FILE = path.join(DATA_DIR, 'players.json');

// ---------------- Giới hạn bảo mật ----------------
const LIMIT = {
  dashMax: 5, dashCooldownMs: 650, // flash (nhấn đúp phím hướng): quãng đường cơ bản và thời gian hồi
  dashMaxCharged: 11, chargeMs: 1200, // giữ Space để tích lực: tích đầy sau chargeMs thì flash xa tối đa dashMaxCharged ô
  jumpCooldownMs: 380,       // nhảy (Space): giãn cách tối thiểu giữa hai lần nhảy
  maxPayload: 8 * 1024,      // byte tối đa mỗi gói tin WebSocket
  maxConnections: Number(process.env.MAX_CONNECTIONS) || 800, // tổng số kết nối cùng lúc
  maxConnPerIp: Number(process.env.MAX_CONN_PER_IP) || 40, // số kết nối cùng lúc từ một IP (khách dùng chung Wi-Fi quán chung một IP)
  msgPerSec: 30, msgBurst: 60, // tốc độ gửi gói tin (token bucket)
  maxStrikes: 40,            // số gói bị bỏ trước khi ngắt kết nối
  newCharsPerIpPerHour: Number(process.env.NEW_CHARS_PER_IP_HOUR) || 8, // số nhân vật mới mỗi IP mỗi giờ
  maxSaves: 50000,           // tổng số nhân vật được lưu
  moveBurst: 2.5,            // quãng đường (ô) tối đa được "dồn" khi mạng giật
  oocCooldownMs: 3000,       // giãn cách chat toàn server
  flySpeedMul: 3.2, flyMaxMs: 40000, flyCooldownMs: 2500, // bay lướt trên mây: nhân tốc độ, thời gian tối đa mỗi lần, hồi sau khi hạ cánh
  buildPerSec: 25,           // admin: số ô được sửa mỗi giây
};
// Đặt TRUST_PROXY=1 khi chạy sau reverse proxy (Nginx, Render...) để lấy đúng IP người chơi.
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
// Thêm các trang web khác được phép kết nối, cách nhau bằng dấu phẩy, VD: https://game.example.com
const ALLOWED_ORIGINS = new Set((process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean));
const W = 160, H = 160, SEED = 20261211;
const CX = 80, CY = 80;
const IX = 1000, RW = 12, RH = 9, RGAP = 60; // vùng nội thất trong nhà (xem phần "Nội thất")
const SPEED = 5;            // ô / giây
const DAY_MS = 10 * 60000;  // 1 ngày trong game = 10 phút
const START = Date.now();

const T = { WATER: 0, SAND: 1, GRASS: 2, TREE: 3, STUMP: 4, ROCK: 5, ROAD: 6, PLAZA: 7, WALL: 8, DOOR: 9, FLOWER: 10, BRIDGE: 11, MUSHROOM: 12, BUSH: 13, SHELL: 14, FLOOR: 15, FURN: 16, MAT: 17, STAIRS: 18, SOIL: 19 };
const SOLID = new Set([T.WATER, T.TREE, T.ROCK, T.WALL, T.DOOR, T.BUSH, T.FURN, T.STAIRS]);

// ---------------- Sinh bản đồ ----------------
function hash(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function noise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s) {
  let t = 0, amp = 1, f = 1, n = 0;
  for (let i = 0; i < 4; i++) { t += noise(x * f, y * f, s + i * 101) * amp; n += amp; amp *= 0.5; f *= 2; }
  return t / n;
}

const map = new Uint8Array(W * H);
const idx = (x, y) => y * W + x;
const tileAt = (x, y) => {
  if (x >= IX) { // trong nhà
    const r = roomAt(x); if (!r) return T.WATER;
    const lx = x - r.x0, ly = y - r.y0;
    return (lx < 0 || ly < 0 || lx >= r.w || ly >= r.h) ? T.WATER : r.grid[ly * r.w + lx];
  }
  return (x < 0 || y < 0 || x >= W || y >= H) ? T.WATER : map[idx(x, y)];
};

for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const dx = (x - CX) / (W / 2), dy = (y - CY) / (H / 2);
  const d = Math.sqrt(dx * dx + dy * dy);
  const h = fbm(x / 28, y / 28, SEED) + 0.45 - d * d * 0.9;
  let t = T.GRASS;
  if (h < 0.42) t = T.WATER;
  else if (h < 0.47) t = hash(x, y, SEED + 4) < 0.05 ? T.SHELL : T.SAND;
  else {
    const m = fbm(x / 18, y / 18, SEED + 50);
    const r = hash(x, y, SEED + 3);
    if (fbm(x / 12, y / 12, SEED + 7) > 0.66 && h > 0.55) t = T.ROCK;
    else if (m > 0.52 && r < 0.55) t = T.TREE;
    else if (r < 0.03) t = T.FLOWER;
    else if (r < 0.042 && m > 0.46) t = T.MUSHROOM;
    else if (r < 0.056) t = T.BUSH;
  }
  map[idx(x, y)] = t;
}

// Thị trấn ở trung tâm
for (let y = CY - 20; y <= CY + 21; y++) for (let x = CX - 20; x <= CX + 21; x++) {
  const d = Math.hypot(x - CX, y - CY);
  if (d < 20) map[idx(x, y)] = (hash(x, y, 9) < 0.04) ? T.FLOWER : T.GRASS;
}
for (let y = CY - 5; y <= CY + 6; y++) for (let x = CX - 5; x <= CX + 6; x++) map[idx(x, y)] = T.PLAZA;

// Đường lớn 4 hướng (bắc cầu qua nước ngắn)
function layRoad(sx, sy, dx, dy) {
  let x = sx, y = sy;
  while (x > 1 && y > 1 && x < W - 2 && y < H - 2) {
    let longWater = true;
    for (let k = 0; k < 10; k++) if (tileAt(x + dx * k, y + dy * k) !== T.WATER) { longWater = false; break; }
    if (longWater) break;
    for (const [ox, oy] of [[0, 0], [dy !== 0 ? 1 : 0, dx !== 0 ? 1 : 0]]) {
      const i = idx(x + ox, y + oy);
      map[i] = map[i] === T.WATER ? T.BRIDGE : T.ROAD;
    }
    x += dx; y += dy;
  }
}
layRoad(CX, CY + 7, 0, 1); layRoad(CX, CY - 6, 0, -1);
layRoad(CX + 7, CY, 1, 0); layRoad(CX - 6, CY, -1, 0);

// Nhà
const HOUSE_DEFS = [
  [-15, -15, 'Quán trọ Gió Lành', 'Tiếng cười nói rộn ràng vọng ra từ bên trong.'],
  [-8, -15, 'Lò rèn Búa Đỏ', 'Tiếng búa đập chan chát, hơi nóng phả ra cửa.'],
  [4, -15, 'Nhà thuốc Bách Thảo', 'Mùi thảo dược thơm dịu lan tỏa.'],
  [11, -15, 'Thư viện cổ', 'Những chồng sách bám bụi chất cao đến trần.'],
  [-15, 10, 'Nhà Trưởng làng', 'Một tấm biển ghi: "Có việc gì cứ gõ cửa".'],
  [-8, 10, 'Tiệm may Chỉ Hồng', 'Vải vóc đủ màu treo kín cửa sổ.'],
  [4, 10, 'Trạm lính gác', 'Vài thanh giáo dựng ngay ngắn bên tường.'],
  [11, 10, 'Nhà nghỉ Ven Đường', 'Cửa khép hờ, ánh đèn dầu leo lét.'],
  [-14, -6, 'Cafe 448', 'Mùi cà phê rang thơm lừng, tiếng máy xay lách cách và nhạc lo-fi khe khẽ.'],
];
const houses = HOUSE_DEFS.map(([ox, oy, name, desc]) => {
  const h = { x: CX + ox, y: CY + oy, w: 6, h: 4, name, desc };
  for (let y = h.y; y < h.y + h.h; y++) for (let x = h.x; x < h.x + h.w; x++) map[idx(x, y)] = T.WALL;
  h.doorX = h.x + 2; h.doorY = h.y + h.h - 1;
  map[idx(h.doorX, h.doorY)] = T.DOOR;
  map[idx(h.doorX, h.doorY + 1)] = T.ROAD;
  return h;
});

// ---------------- Nội thất trong nhà ----------------
// Mỗi căn nhà có một phòng riêng nằm ở "vùng nội thất" (x >= IX), rất xa đảo và cách xa nhau,
// nên mọi phép tính khoảng cách (chat, nói chuyện NPC, va chạm) tự tách biệt giữa trong và ngoài nhà.
// [loại, x, y, rộng, cao] tính trong phòng; sàn từ x=1..10, y=1..7; thảm cửa ở (6, 8) nên cột 6 phía dưới để trống
const ROOM_FURN = [
  [['shelf', 1, 1, 3, 1], ['counter', 1, 3, 3, 1], ['table', 8, 2, 2, 1], ['table', 8, 5, 2, 1], ['barrel', 10, 1, 1, 1], ['barrel', 10, 7, 1, 1], ['plant', 1, 7, 1, 1]],
  [['furnace', 1, 1, 2, 1], ['anvil', 3, 3, 1, 1], ['rack', 8, 1, 3, 1], ['barrel', 10, 6, 1, 1], ['table', 1, 6, 2, 1]],
  [['potions', 1, 1, 4, 1], ['potions', 7, 1, 4, 1], ['counter', 2, 4, 3, 1], ['plant', 10, 7, 1, 1], ['plant', 1, 7, 1, 1]],
  [['books', 1, 1, 4, 1], ['books', 7, 1, 4, 1], ['books', 1, 4, 2, 1], ['desk', 8, 4, 2, 1], ['plant', 10, 7, 1, 1]],
  [['wardrobe', 1, 1, 1, 1], ['fireplace', 3, 1, 3, 1], ['bed', 10, 1, 1, 2], ['table', 2, 4, 2, 1], ['plant', 10, 7, 1, 1]],
  [['dummy', 2, 2, 1, 1], ['dummy', 4, 2, 1, 1], ['table', 8, 2, 2, 1], ['wardrobe', 10, 5, 1, 1], ['shelf', 1, 6, 2, 1]],
  [['rack', 1, 1, 3, 1], ['bed', 10, 1, 1, 2], ['bed', 10, 4, 1, 2], ['table', 2, 4, 2, 1], ['barrel', 1, 7, 1, 1]],
  // Nhà nghỉ Ven Đường (phòng rộng 16×11): quầy lễ tân, 3 giường có bình phong, góc sofa, hành lý
  [['reception', 1, 2, 4, 1], ['coatrack', 5, 1, 1, 1], ['clock', 6, 1, 1, 1],
    ['bed', 9, 1, 1, 2], ['nightstand', 10, 1, 1, 1], ['screen', 11, 1, 1, 2], ['bed', 12, 1, 1, 2], ['nightstand', 13, 1, 1, 1], ['bed', 14, 1, 1, 2],
    ['sofa', 1, 6, 3, 1], ['coffeetable', 1, 8, 3, 1], ['shelf', 12, 5, 3, 1], ['suitcase', 10, 8, 1, 1], ['suitcase', 11, 9, 1, 1],
    ['plant', 14, 9, 1, 1], ['plant', 5, 9, 1, 1]],
  // Cafe 448 tầng 1, dựng theo bản vẽ "Mặt bằng công năng tầng 1" (KTS. Nguyễn Duy Tưởng): 1 ô = 0,5 m,
  // lòng nhà 3,5 × 8,5 m = 7 × 17 ô (phòng 9 × 19 kể cả tường), mặt tiền kính xiên ở phía nam.
  // Cột 1: ghế tựa dọc tường trái · cột 2: 3 bàn tròn · cột 2-3: lối đi 1,06 m · cột 4: quầy bar (6 ghế quầy)
  // cột 5-6: lối pha chế · cột 7: tủ lạnh + quầy sau · cầu thang chữ L ở trong cùng, vách ngăn, bàn thờ góc trước phải.
  [['stairs', 1, 3, 2, 2, 's1'], ['stairs', 1, 1, 6, 2, 's2'], ['vach', 4, 4, 4, 1],
    ['fridge', 7, 5, 1, 3], ['backbar', 7, 8, 1, 7], ['bar', 4, 7, 1, 7], ['bar', 4, 14, 3, 1],
    ['bench', 1, 7, 1, 10], ['rtable', 2, 8, 1, 1], ['rtable', 2, 12, 1, 1], ['rtable', 2, 16, 1, 1], ['altar', 7, 15, 1, 1]],
];
const ROOM_SIZE = { 7: [16, 11], 8: [9, 19] }; // phòng có kích thước riêng (mặc định RW × RH)
const ROOM_THEME = { 7: 'motel', 8: 'cafe' };   // phòng có giao diện riêng ở client
const FURN_TEXT = {
  bed: 'Bạn ngả lưng một chút trên chiếc giường êm ái... 💤', table: 'Trên bàn có một ấm trà còn ấm.', shelf: 'Kệ gỗ xếp đầy đồ lặt vặt dễ thương.',
  counter: 'Một chiếc quầy gỗ bóng loáng.', barrel: 'Thùng gỗ thơm mùi táo.', plant: 'Chậu cây xanh mướt, ai đó tưới rất chăm.',
  furnace: 'Lò rèn đỏ rực, nóng hừng hực! 🔥', anvil: 'Cái đe nặng trịch, đầy vết búa.', rack: 'Giá treo giáo mác ngay ngắn.',
  potions: 'Những lọ thuốc đủ màu lấp lánh ✨', books: 'Bạn rút một cuốn sách: "Truyền thuyết Đảo Gió Lành, tập 3" 📖',
  desk: 'Bàn viết có lọ mực và chiếc lông ngỗng.', wardrobe: 'Tủ quần áo khép hờ.', fireplace: 'Lửa lò sưởi tí tách, ấm áp quá 🔥',
  dummy: 'Ma-nơ-canh đang mặc dở một bộ váy hồng.',
  reception: 'Bạn bấm chuông lễ tân: "Kính coong!" 🛎️ Sổ khách ghi đầy tên lữ khách khắp nơi.', coatrack: 'Giá treo áo có một chiếc khăn len và một cây ô hồng.',
  clock: 'Đồng hồ quả lắc kêu tích tắc... tích tắc... 🕰️', nightstand: 'Ngọn đèn ngủ toả ánh vàng dịu.', screen: 'Bình phong vẽ hoa anh đào, che cho khách ngủ ngon.',
  sofa: 'Bạn ngồi phịch xuống sofa êm ái. Dễ chịu quá!',
  beans: 'Những túi hạt Robusta Đắk Lắk và Arabica Cầu Đất, rang mộc mỗi tuần ☕',
  pastry: 'Tủ bánh: croissant bơ, bánh flan, tiramisu... thơm phức 🥐',
  bench: 'Dãy ghế tựa dọc tường, đệm da nâu: ngồi đây nhìn barista pha chế là vui nhất ☕', rtable: 'Bàn tròn nhỏ sát ghế tựa, có lọ hoa và ổ cắm sạc điện thoại.',
  fridge: 'Tủ mát inox: sữa tươi, cốt dừa, trái cây cho trà và sinh tố 🥛', backbar: 'Quầy sau: máy pha espresso hai vòi, máy xay hạt, ly tách xếp ngay ngắn. Quán dựng theo bản vẽ của KTS. Nguyễn Duy Tưởng 📐',
  altar: 'Bàn thờ Thần Tài - Thổ Địa, có đĩa trái cây và nén nhang thơm 🙏', banq: 'Sofa nệm dài dọc tường, êm và ấm, hợp ngồi làm việc cả buổi 💻',
  stable: 'Bàn vuông nhỏ cạnh sofa, đủ chỗ cho một ly cà phê và chiếc laptop.', chair: 'Ghế tròn bọc nệm, ngồi xoay nhẹ được.',
  ltable: 'Bàn dài bốn ghế, hợp nhóm bạn tụ tập trò chuyện 🗣️', glass: 'Cửa kính lùa ra ban công, kéo nhẹ là mở.',
  ledge: 'Quầy tựa ngoài ban công: ngồi ngắm phố, gió thổi mát rượi 🌇',
  ctable: 'Bàn gỗ tròn có ổ cắm và một lọ hoa nhỏ. Wi-Fi: cafe448 / matkhau: chamlaimotchut 😄',
  csofa: 'Bạn lún sâu vào chiếc sofa da nâu, nghe nhạc lo-fi khe khẽ... thư thái quá ☕',  tvcab: 'Chiếc TV treo trên kệ gỗ sát tường đang chiếu bóng đá không tiếng 📺', wc: 'Cửa kính mờ của nhà vệ sinh, thụt vào trong góc.',
  vach: 'Vách ngăn gỗ chia khu ngồi riêng tư.', carton: 'Thùng carton xếp gọn, ghi chữ Nga viết tay: hàng của mẹ gửi 📦',
  coffeetable: 'Trên bàn có đĩa bánh quy và tờ báo "Tin Đảo Gió Lành".', suitcase: 'Va li của một lữ khách, dán đầy tem các bến cảng.',
};
const INN_PRICE = 2; // giá một giấc ngủ ở nhà nghỉ
const rooms = houses.map((h, r) => {
  const [w, hh] = ROOM_SIZE[r] || [RW, RH], x0 = IX + r * RGAP, y0 = 0, grid = new Uint8Array(w * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) grid[y * w + x] = (x === 0 || y === 0 || x === w - 1 || y === hh - 1) ? T.WALL : T.FLOOR;
  const furn = ROOM_FURN[r % ROOM_FURN.length];
  for (const [, fx, fy, fw, fh] of furn) for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) grid[y * w + x] = T.FURN;
  const mx = Math.floor(w / 2), my = hh - 1;
  grid[my * w + mx] = T.MAT;
  h.room = r; h.theme = ROOM_THEME[r] || null;
  return { x0, y0, w, h: hh, name: h.name, desc: h.desc, theme: ROOM_THEME[r] || null, grid, furn, mat: [x0 + mx, y0 + my], door: [h.doorX, h.doorY] };
});
// Cafe 448: tầng 2 (phòng phụ, không gắn với ngôi nhà nào) theo "Mặt bằng công năng tầng 2"; cầu thang là các ô T.STAIRS, nối bằng r.stairs
{
  const base = rooms.find(r => r.theme === 'cafe'), W9 = base.w, H19 = base.h;
  // mặt tiền tầng 1 xiên: bên phải nông hơn bên trái (7,5 m so với 8,5 m) => các ô góc trước phải là tường kính
  for (const [x, y] of [[7, 16], [5, 17], [6, 17], [7, 17]]) base.grid[y * W9 + x] = T.WALL;
  const mk = (floor, furn, name) => {
    const idx = rooms.length, x0 = IX + idx * RGAP, grid = new Uint8Array(W9 * H19);
    for (let y = 0; y < H19; y++) for (let x = 0; x < W9; x++) grid[y * W9 + x] = (x === 0 || y === 0 || x === W9 - 1 || y === H19 - 1) ? T.WALL : T.FLOOR;
    for (const [, fx, fy, fw, fh] of furn) for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) grid[y * W9 + x] = T.FURN;
    const r = { x0, y0: 0, w: W9, h: H19, name: 'Cafe 448 · ' + name, desc: 'Cầu thang gỗ dẫn lên xuống các tầng.', theme: 'cafe', grid, furn, mat: [x0 + 1, 1], door: base.door, floor, stairs: [] };
    rooms.push(r); return r;
  };
  // Tầng 2: lỗ cầu thang + vách ngăn trong cùng; sofa dọc tường trái với 4 bàn vuông nhỏ và ghế tròn;
  // 2 bàn dài 4 ghế bên phải; lối đi giữa (cột 4); cửa kính lùa ra ban công, quầy tựa 5 ghế nhìn ra phố.
  const f2 = mk(2, [['vach', 4, 2, 3, 1],
    ['banq', 1, 3, 1, 3], ['banq', 1, 6, 1, 3], ['banq', 1, 9, 1, 3], ['banq', 1, 12, 1, 3],
    ['stable', 2, 3, 1, 2], ['stable', 2, 6, 1, 2], ['stable', 2, 10, 1, 1], ['stable', 2, 13, 1, 1],
    ['chair', 3, 3, 1, 1], ['chair', 3, 4, 1, 1], ['chair', 3, 6, 1, 1], ['chair', 3, 7, 1, 1], ['chair', 3, 10, 1, 1], ['chair', 3, 13, 1, 1],
    ['ltable', 5, 5, 3, 2], ['chair', 5, 4, 1, 1], ['chair', 6, 4, 1, 1], ['chair', 5, 7, 1, 1], ['chair', 6, 7, 1, 1],
    ['ltable', 5, 9, 3, 2], ['chair', 5, 8, 1, 1], ['chair', 6, 8, 1, 1], ['chair', 5, 11, 1, 1], ['chair', 6, 11, 1, 1],
    ['glass', 1, 15, 2, 1], ['glass', 5, 15, 3, 1], ['ledge', 1, 17, 7, 1]], 'Tầng 2 · Ban công');
  base.floor = 1; base.stairs = [];
  // Cầu thang đi bộ được: mỗi đoạn là một dốc (ramp) [trục, p0, p1, cao0, cao1] tính theo ô trong phòng.
  // Đi tới cuối đoạn có "to" (>= 90% chiều dốc) thì sang tầng kia, xuất hiện ở (ex, ey).
  const link = (a, f, ramp, b, ex, ey) => {
    const [, ax, ay, w, h] = f;
    for (let y = ay; y < ay + h; y++) for (let x = ax; x < ax + w; x++) a.grid[y * a.w + x] = T.STAIRS;
    if (!a.furn.includes(f)) a.furn = a.furn.concat([f]);
    const [axis, p0, p1, h0, h1] = ramp, o = axis === 'x' ? a.x0 : a.y0;
    const st = { x: a.x0 + ax, y: a.y0 + ay, w, h, ramp: [axis, o + p0, o + p1, h0, h1], up: h1 > h0 };
    if (b) Object.assign(st, { to: rooms.indexOf(b), ax: b.x0 + ex, ay: b.y0 + ey });
    a.stairs.push(st);
  };
  const s1 = base.furn.find(f => f[5] === 's1'), s2 = base.furn.find(f => f[5] === 's2');
  link(base, s1, ['y', 5, 3, 0, 1.4]);                        // vế dưới: từ chân cầu thang (y = 5) đi lên chiếu nghỉ
  link(base, s2, ['x', 3, 7, 1.4, 3.0], f2, 4.6, 1.7);         // chiếu nghỉ + vế trên đi về phía đông, hết bậc là lên tầng 2
  link(f2, ['stairs', 1, 1, 3, 2, 'down'], ['x', 4, 1, 0, -1.4], base, 2, 5.75); // tầng 2: đi vào lỗ cầu thang về phía tây là xuống tầng 1
}
// Độ cao (m) của mặt bậc thang tại (x, y) - dùng y - 0.15 (chân nhân vật) như mọi phép thử ô khác; ngoài cầu thang = 0
function stairAt(x, y) {
  const r = roomAt(x); if (!r || !r.stairs) return null;
  for (const s of r.stairs) if (x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) return s;
  return null;
}
const rampT = (s, x, y) => { const [axis, p0, p1] = s.ramp, p = axis === 'x' ? x : y; return Math.max(0, Math.min(1, (p - p0) / (p1 - p0))); };
const stairH = (x, y) => { const s = stairAt(x, y); return s ? s.ramp[3] + (s.ramp[4] - s.ramp[3]) * rampT(s, x, y) : 0; };
const STEP_MAX = 0.45; // chênh độ cao tối đa cho một bước nhỏ: không trèo từ sàn lên bậc cao qua lan can
function roomAt(x) { if (!(x >= IX)) return null; return rooms[Math.floor((x - IX) / RGAP)] || null; }

// ---------------- Cafe 448: menu thật của quán 448 Tây Sơn, Đống Đa, Hà Nội (menu giấy Giang gửi 16/12/2026) ----------------
// Giá tính bằng nghìn đồng (k), đúng như menu ở quán; trong game quy ra vàng: 10k = 10.000₫ (làm tròn lên).
// Mã nhóm (id) và thứ tự món tạo nên mã đồ uống trong túi đồ (drink_<id>_<số>): thêm món mới thì thêm vào cuối nhóm.
// Thông tin và menu quán dùng chung với website React (web/): sửa ở cafe-data.json
const CAFE = require('../content/cafe-data.json');
const cafeGold = k => Math.ceil(k / 10);
// Tiền lẻ: số dư = vàng × 10k + d.change (0-9k). Món ở Cafe 448 tính đúng giá trên menu (25k là 25.000₫), tiền thừa giữ ở d.change.
const balK = c => (c.d.gold | 0) * 10 + (c.d.change | 0);
function payK(c, k) { const b = balK(c) - k; if (b < 0) return false; c.d.gold = Math.floor(b / 10); c.d.change = b % 10; return true; }
const vndK = k => (Math.round(k) * 1000).toLocaleString('vi-VN') + '₫';
const vnd = g => (Math.round(g) * 10000).toLocaleString('vi-VN') + '₫'; // 1 vàng trong game = 10.000₫
// Tham số Cafe 448 trong game. Giá trị mặc định ở đây; quản trị viên chỉnh trực tiếp ở /quan-tri/object (cms.js gọi
// applyGameConfig lúc khởi động và mỗi lần lưu), có hiệu lực ngay không cần khởi động lại máy chủ.
const GAME = { cafeOpen: true, cafeMaxQty: 6, cafePrepSec: 7, phoneFee: 1, startGold: 10, welcome: '' };
function applyGameConfig(v) {
  if (!v || typeof v !== 'object') return;
  for (const k of Object.keys(GAME)) if (k in v && typeof v[k] === typeof GAME[k]) GAME[k] = v[k];
}
const CAFE_CLOSED_MSG = 'Cafe 448 đang tạm nghỉ một chút, bạn quay lại sau nha! 🙏';
const cafeRoom = () => rooms.find(r => r.theme === 'cafe');
const cafeHouse = () => houses.find(h => h.theme === 'cafe');
const lamps = [[CX - 5, CY - 5], [CX + 6, CY - 5], [CX - 5, CY + 6], [CX + 6, CY + 6]].map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));

function walkableBox(x, y, stairs = false) { // stairs = true: được bước lên bậc thang (người chơi, nhân viên quán)
  const pts = [[x - 0.3, y - 0.3], [x + 0.3, y - 0.3], [x - 0.3, y - 0.02], [x + 0.3, y - 0.02]];
  for (const [px, py] of pts) { const t = tileAt(Math.floor(px), Math.floor(py)); if (SOLID.has(t) && !(stairs && t === T.STAIRS)) return false; }
  return true;
}

// Kiểm tra cả đoạn đường đi, không chỉ điểm đến (chống đi xuyên tường bằng một bước nhảy dài)
function pathClear(x0, y0, x1, y1) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.2));
  let h = stairH(x0, y0 - 0.15);
  for (let i = 1; i <= steps; i++) {
    const x = x0 + (x1 - x0) * i / steps, y = y0 + (y1 - y0) * i / steps;
    if (!walkableBox(x, y, true)) return false;
    const nh = stairH(x, y - 0.15); if (Math.abs(nh - h) > STEP_MAX) return false; h = nh; // bậc thang chỉ lên/xuống được theo đúng lối
  }
  return true;
}

// Chỗ xuất hiện ở quảng trường: rải quanh tâm (vòng tròn bán kính 1.5-4 ô), tránh đứng chồng lên người đang online
function plazaSpot() {
  let best = [CX + 3.5, CY + 3.5], bestGap = -1;
  for (let i = 0; i < 24; i++) {
    const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 2.5, x = CX + 0.5 + Math.cos(a) * r, y = CY + 0.5 + Math.sin(a) * r;
    if (tileAt(Math.floor(x), Math.floor(y)) !== T.PLAZA || !walkableBox(x, y)) continue;
    let gap = 9; for (const o of online.values()) gap = Math.min(gap, Math.hypot(o.d.x - x, o.d.y - y));
    if (gap > bestGap) { best = [Math.round(x * 100) / 100, Math.round(y * 100) / 100]; bestGap = gap; }
    if (gap > 1.4) break;
  }
  return best;
}

// ---------------- Kinh tế ----------------
const ITEMS = {
  wood: { name: 'Gỗ', icon: '🪵', price: 2 }, stone: { name: 'Đá', icon: '🪨', price: 3 },
  fish: { name: 'Cá', icon: '🐟', price: 5 }, flower: { name: 'Hoa', icon: '🌸', price: 1 },
  apple: { name: 'Táo', icon: '🍎', price: 3 }, berry: { name: 'Dâu rừng', icon: '🍓', price: 2 },
  mushroom: { name: 'Nấm', icon: '🍄', price: 4 }, shell: { name: 'Vỏ sò', icon: '🐚', price: 6 },
  gem: { name: 'Ngọc', icon: '💎', price: 25 }, goldfish: { name: 'Cá vàng', icon: '🐠', price: 40 },
  // Ruộng đồng: hạt giống mua ở Bác Nông (bán lại chỉ được 1 vàng), nông sản thu hoạch bán cho Bà Tư
  seed_rice: { name: 'Hạt lúa giống', icon: '🌱', price: 1 }, seed_carrot: { name: 'Hạt cà rốt', icon: '🌱', price: 1 }, seed_melon: { name: 'Hạt dưa hấu', icon: '🌱', price: 1 },
  rice: { name: 'Bó lúa', icon: '🌾', price: 6 }, carrot: { name: 'Cà rốt', icon: '🥕', price: 9 }, melon: { name: 'Dưa hấu', icon: '🍉', price: 24 },
};
// Đồ uống Cafe 448 nằm trong túi đồ sau khi nhân viên mang ra (không bán lại cho Bà Tư); chạm vào để uống
const drinkKey = (ci, i) => `drink_${CAFE.menu[ci].id}_${i}`;
CAFE.menu.forEach((cat, ci) => cat.items.forEach((it, i) => { ITEMS[drinkKey(ci, i)] = { name: it[0], icon: cat.icon, price: 0, drink: true }; }));
// Cây trồng: giá hạt, thời gian từ lúc gieo tới lúc chín (tưới nước mỗi giai đoạn rút ngắn 30% phần còn lại), số nông sản thu được
const CROPS = {
  rice: { name: 'Lúa', seed: 'seed_rice', cost: 2, ms: 3 * 60000, yield: [2, 3] },
  carrot: { name: 'Cà rốt', seed: 'seed_carrot', cost: 4, ms: 5 * 60000, yield: [1, 3] },
  melon: { name: 'Dưa hấu', seed: 'seed_melon', cost: 10, ms: 9 * 60000, yield: [1, 2] },
};
// Thú cưng: mua ở Bác Nông, đi theo chủ, vuốt ve hoặc cho ăn để tăng độ thân thiết (0-100)
const PETS = {
  cat: { name: 'Mèo con', icon: '🐱', price: 40, food: ['fish', 'goldfish'] },
  dog: { name: 'Cún con', icon: '🐶', price: 50, food: ['fish', 'carrot', 'apple'] },
  chick: { name: 'Gà con', icon: '🐥', price: 20, food: ['rice', 'berry'] },
  bunny: { name: 'Thỏ trắng', icon: '🐰', price: 35, food: ['carrot', 'berry', 'flower'] },
};
const HATS = {
  none: { name: 'Không đội', price: 0 }, cap: { name: 'Mũ lưỡi trai', price: 15 },
  straw: { name: 'Nón lá', price: 20 }, flower: { name: 'Vòng hoa', price: 30 },
  wizard: { name: 'Mũ phù thủy', price: 60 }, crown: { name: 'Vương miện', price: 300 },
  ribbon: { name: 'Nơ hồng', price: 18 }, cat: { name: 'Tai mèo', price: 25 }, bunny: { name: 'Tai thỏ', price: 25 },
  bear: { name: 'Tai gấu', price: 30 }, star: { name: 'Kẹp ngôi sao', price: 40 },
};

// ---------------- NPC ----------------
const npcs = [
  { id: 'n1', name: 'Bà Tư', role: 'Thương nhân', x: CX - 2.5, y: CY - 2.2, home: [CX - 2.5, CY - 2.2], wander: 0, shop: true,
    look: { skin: '#e8b98f', hair: '#bbbbbb', shirt: '#7a3e9d', pants: '#40304a', hat: 'straw' },
    lines: ['Gỗ, đá, cá, hoa... cái gì bà cũng mua hết!', 'Nón lá mới về đây cháu ơi, đội vào xinh lắm.', 'Buôn có bạn, bán có phường mà.'] },
  { id: 'n2', name: 'Lính gác Dũng', role: 'Lính gác', x: CX + 2, y: CY + 9, home: [CX + 1, CY + 9], wander: 7,
    look: { skin: '#d9a273', hair: '#222222', shirt: '#46607a', pants: '#2a2a2a', hat: 'cap' },
    lines: ['Đêm xuống thì đừng đi quá xa thị trấn.', 'Phía bắc có rừng rậm, gỗ tốt lắm.', 'Ta canh gác nơi này đã mười năm rồi.'] },
  { id: 'n3', name: 'Cụ Đồ', role: 'Người kể chuyện', x: CX + 12, y: CY - 3, home: [CX + 12, CY - 3], wander: 5,
    look: { skin: '#f0c9a0', hair: '#eeeeee', shirt: '#9a8a6a', pants: '#5a4a3a', hat: 'none' },
    lines: ['Ngày xưa, hòn đảo này chỉ là biển cả mênh mông...', 'Mỗi người đến đây đều mang theo một câu chuyện riêng.', 'Ai câu được cá vàng sẽ gặp may cả năm, haha.'] },
  { id: 'n4', name: 'Bé Na', role: 'Trẻ con', x: CX - 10, y: CY + 4, home: [CX - 10, CY + 3], wander: 9,
    look: { skin: '#f5d0b0', hair: '#5a3218', shirt: '#e0607e', pants: '#334488', hat: 'flower' },
    lines: ['Anh chị chơi đuổi bắt với em không?', 'Em hái hoa tặng mẹ nè!', 'Hôm qua em thấy con cá to lắm ở hồ!'] },
  { id: 'n5', name: 'Ông Chài', role: 'Ngư dân', x: CX + 4, y: CY + 18, home: [CX + 4, CY + 18], wander: 6,
    look: { skin: '#c68a5a', hair: '#555555', shirt: '#3a7a6a', pants: '#2c3e50', hat: 'straw' },
    lines: ['Đứng sát mép nước, nhìn xuống rồi nhấn E để câu.', 'Câu cá cần kiên nhẫn, chàng trai à.', 'Cá bán được giá nhất ở chỗ Bà Tư đấy.'] },
  { id: 'n6', name: 'Tiểu Thố', role: 'Thợ làm bánh', x: CX + 4, y: CY - 3, home: [CX + 4, CY - 3], wander: 4,
    look: { skin: '#ffe0cc', hair: '#fff3e0', shirt: '#ff9ec4', pants: '#8a6fd1', hat: 'bunny' },
    lines: ['Bánh ngọt mới ra lò đây! Tiếc là hôm nay chưa bán, hihi.', 'Dâu rừng với táo là nguyên liệu xịn nhất đó nha~', 'Ai tìm được nấm đỏ chấm trắng thì mang lại cho tớ nhé!'] },
  { id: 'n7', name: 'Mèo Mướp', role: 'Nhà thám hiểm', x: CX - 4, y: CY + 2.5, home: [CX - 4, CY + 2.5], wander: 5,
    look: { skin: '#f6d2b0', hair: '#ff9f43', shirt: '#4dd0c8', pants: '#3b4a7a', hat: 'cat' },
    lines: ['Meo! Trên bãi biển có vỏ sò xinh lắm đó.', 'Đập đá đôi khi ra cả ngọc quý, tin mình đi!', 'Cá vàng cực hiếm, câu được là phát tài luôn.'] },
];
{ // Cô Mận - chủ Nhà nghỉ Ven Đường, đứng sau quầy lễ tân
  const r = rooms.find(r => r.theme === 'motel');
  if (r) npcs.push({ id: 'n8', name: 'Cô Mận', role: 'Chủ nhà nghỉ', x: r.x0 + 2.5, y: r.y0 + 1.7, home: [r.x0 + 2.5, r.y0 + 1.7], wander: 1.4,
    look: { skin: '#f6d2b0', hair: '#6b3f5a', shirt: '#4dbfa8', pants: '#5b4a7a', hat: 'ribbon' },
    lines: [`Chào mừng đến Nhà nghỉ Ven Đường! Một giấc ngủ chỉ ${vnd(INN_PRICE)} thôi, cứ chọn giường nào trống nhé.`,
      'Ghế sofa bên kia ai cũng được ngồi, bánh quy trên bàn là của nhà mời!', 'Đồng hồ quả lắc kia là của bà cô để lại, chưa trễ một phút nào đâu.',
      'Lữ khách hôm qua kể ngoài biển có cá vàng to bằng cánh tay đấy!'] });
}
{ // Linh - trợ lý riêng của người chơi, làm quản lý ở Cafe 448 (đứng sau quầy bar); liên lạc qua điện thoại trong game
  const r = cafeRoom();
  if (r) npcs.push({ id: 'n9', name: 'Linh', role: 'Trợ lý · Cafe 448', x: r.x0 + 6, y: r.y0 + 10.5, home: [r.x0 + 6, r.y0 + 10.5], wander: 0.9, cafe: true,
    look: { skin: '#f6d6b8', hair: '#3b2a20', shirt: '#c8874a', pants: '#4e392c', hat: 'star' },
    lines: ['Chào bạn! Em là Linh, trợ lý của bạn đây. Có gì cứ nhắn em qua điện thoại nhé (phím P hoặc nút 📱).',
      'Hôm nay quán có Cold Brew Cam Vàng mới, bạn thử không? Bấm "Xem menu" để gọi món nha.',
      'Hạt cà phê ở đây rang mộc mỗi tuần đó. Robusta Đắk Lắk với Arabica Cầu Đất!',
      'Đang đi xa mà thèm cà phê thì nhắn em "đặt cà phê nâu", em nhờ shipper mang tới tận nơi.'] });
}
{ // Tú - nhân viên phục vụ Cafe 448: mang đồ uống từ quầy ra tận chỗ khách ngồi (di chuyển do tickCafe điều khiển)
  const r = cafeRoom();
  if (r) npcs.push({ id: 'n10', name: 'Tú', role: 'Phục vụ · Cafe 448', x: r.x0 + 5.5, y: r.y0 + 12.6, home: [r.x0 + 5.5, r.y0 + 12.6], wander: 0, waiter: true,
    look: { skin: '#f1c9a5', hair: '#1f1a17', shirt: '#2f2f35', pants: '#1d1d22', hat: 'cap' },
    lines: ['Dạ em là Tú, phục vụ của quán. Bạn gọi món ở quầy, trả tiền xong cứ chọn chỗ ngồi, em mang ra tận bàn ạ!',
      'Tầng 2 có sofa với ban công mát lắm, ngồi đó em cũng mang lên được nha.', 'Đồ uống em mang ra sẽ nằm trong túi đồ của bạn, chạm vào là uống ạ ☕'] });
}
for (const n of npcs) { n.dir = 'down'; n.moving = false; n.target = null; n.wait = 0; }

function tickNpcs(dt) {
  for (const n of npcs) {
    if (!n.wander) continue;
    if (n.wait > 0) { n.wait -= dt; n.moving = false; continue; }
    if (!n.target) {
      const tx = n.home[0] + (Math.random() * 2 - 1) * n.wander, ty = n.home[1] + (Math.random() * 2 - 1) * n.wander;
      if (walkableBox(tx, ty)) n.target = [tx, ty];
      continue;
    }
    const dx = n.target[0] - n.x, dy = n.target[1] - n.y, d = Math.hypot(dx, dy);
    if (d < 0.1) { n.target = null; n.wait = 1 + Math.random() * 4; n.moving = false; continue; }
    const step = Math.min(d, 1.6 * dt);
    const nx = n.x + dx / d * step, ny = n.y + dy / d * step;
    if (!walkableBox(nx, ny)) { n.target = null; n.wait = 1; continue; }
    let blocked = false; // va chạm: NPC không đi xuyên người chơi, đứng chờ một chút
    for (const o of online.values()) if (Math.abs(o.d.x - nx) < 0.65 && Math.abs(o.d.y - ny) < 0.65 && Math.hypot(o.d.x - nx, o.d.y - ny) < 0.62) { blocked = true; break; }
    if (blocked) { n.moving = false; n.wait = 0.6; continue; }
    n.x = nx; n.y = ny; n.moving = true;
    n.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  }
}

// ---------------- Lưu trữ: cơ sở dữ liệu SQLite ----------------
// Dữ liệu nằm trong data/game.db trên chính máy chạy server (bảng players và accounts).
// Dùng SQLite có sẵn trong Node (>= 22.13), không cần cài thêm gì. Nếu không mở được thì tự lùi về file JSON.
const TOKEN_RE = /^[0-9a-f]{32}$/;
const DB_FILE = path.join(DATA_DIR, 'game.db');
let db = null;
try {
  const { DatabaseSync } = require('node:sqlite');
  fs.mkdirSync(DATA_DIR, { recursive: true });
  db = new DatabaseSync(DB_FILE);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
    CREATE TABLE IF NOT EXISTS players (token TEXT PRIMARY KEY, name TEXT, gold INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL, last_seen INTEGER);
    CREATE TABLE IF NOT EXISTS accounts (user_key TEXT PRIMARY KEY, user TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, token TEXT, created INTEGER);
    CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, token TEXT, created INTEGER, last_seen INTEGER);`);
} catch (e) { db = null; console.warn('⚠️  Không mở được SQLite, dùng file JSON thay thế:', e && e.message); }
const parseJSON = s => { try { return JSON.parse(s); } catch { return null; } };

// ---------------- Quản trị viên & chỉnh sửa công trình ----------------
// Admin = tài khoản có tên trong ADMIN_USERS (cách nhau bằng dấu phẩy), hoặc người gõ /admin <ADMIN_KEY> trong game.
// Admin được đặt/xoá ô trên đảo (xây tường, trồng cây, lát đường...). Các chỉnh sửa lưu trong SQLite (bảng edits) và phát cho mọi người.
const ADMIN_USERS = new Set(String(process.env.ADMIN_USERS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean));
const BUILD_TILES = new Set([T.WATER, T.SAND, T.GRASS, T.TREE, T.ROCK, T.ROAD, T.PLAZA, T.WALL, T.FLOWER, T.BRIDGE, T.BUSH, T.FLOOR, T.MUSHROOM]);
const BASE_MAP = map.slice(); // bản đồ gốc trước mọi chỉnh sửa: kỹ sư lập kế hoạch thi công từ đây
const EDITS_FILE = path.join(DATA_DIR, 'edits.json');
const edits = new Map(); // chỉ số ô -> loại ô do admin đặt
function houseTile(x, y) { return houses.some(h => x >= h.x - 1 && x < h.x + h.w + 1 && y >= h.y - 1 && y < h.y + h.h + 2); } // nền nhà + 1 ô viền: không được sửa
try {
  if (db) db.exec('CREATE TABLE IF NOT EXISTS edits (i INTEGER PRIMARY KEY, v INTEGER NOT NULL)');
  const rows = db ? db.prepare('SELECT i, v FROM edits').all() : (fs.existsSync(EDITS_FILE) ? (parseJSON(fs.readFileSync(EDITS_FILE, 'utf8')) || []) : []);
  for (const { i, v } of rows) if (Number.isInteger(i) && i >= 0 && i < W * H && BUILD_TILES.has(v) && !houseTile(i % W, (i / W) | 0)) { edits.set(i, v); map[i] = v; }
} catch (e) { console.warn('Không đọc được chỉnh sửa công trình:', e && e.message); }
function saveEdit(i, v) {
  edits.set(i, v);
  try {
    if (db) db.prepare('INSERT INTO edits (i, v) VALUES (?, ?) ON CONFLICT(i) DO UPDATE SET v = excluded.v').run(i, v);
    else if (fs.renameSync) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(EDITS_FILE + '.tmp', JSON.stringify([...edits].map(([i2, v2]) => ({ i: i2, v: v2 })))); fs.renameSync(EDITS_FILE + '.tmp', EDITS_FILE); }
  } catch (e) { console.error('Lưu chỉnh sửa thất bại', e); }
}

// Dùng object không có prototype: khóa như "__proto__" hay "constructor" không trỏ vào Object.prototype
let saves = Object.create(null);
let migrated = false;
{
  let raw = {};
  if (db) {
    const rows = db.prepare('SELECT token, data FROM players').all();
    for (const r of rows) raw[r.token] = parseJSON(r.data);
    if (!rows.length && fs.existsSync(SAVE_FILE)) { raw = parseJSON(fs.readFileSync(SAVE_FILE, 'utf8')) || {}; migrated = true; } // chuyển dữ liệu cũ sang database
  } else raw = parseJSON(fs.existsSync(SAVE_FILE) ? fs.readFileSync(SAVE_FILE, 'utf8') : '{}') || {};
  const stale = Date.now() - 30 * 24 * 3600 * 1000, removed = [];
  for (const [k, v] of Object.entries(raw)) {
    if (!TOKEN_RE.test(k) || !v || typeof v !== 'object') { removed.push(k); continue; }
    if (!v.lastSeen) v.lastSeen = Date.now(); // dữ liệu cũ chưa ghi lần vào cuối: bắt đầu tính 30 ngày từ hôm nay, không coi là bỏ hoang
    // Dọn nhân vật bỏ hoang: không vào game 30 ngày và chưa có tiến trình gì
    const empty = (v.gold | 0) <= 10 && !Object.values(v.inv || {}).some(n => n > 0) && (v.hats || []).length <= 1;
    if (empty && (v.lastSeen || 0) < stale) { removed.push(k); continue; }
    saves[k] = v;
  }
  if (db && removed.length && !migrated) { const del = db.prepare('DELETE FROM players WHERE token = ?'); for (const k of removed) del.run(k); }
  // Đồ uống mua theo menu cũ (trước khi đổi sang menu thật) vẫn nằm trong túi đồ: giữ lại để người chơi vẫn uống được
  for (const v of Object.values(saves)) for (const k of Object.keys(v.inv || {})) {
    if (/^drink_[a-z]+_\d+$/.test(k) && !Object.prototype.hasOwnProperty.call(ITEMS, k)) ITEMS[k] = { name: 'Đồ uống Cafe 448 (menu cũ)', icon: '🥤', price: 0, drink: true };
  }
}
let dirty = false;
const dirtyTokens = new Set(); // nhân vật đã rời game nhưng còn thay đổi chưa ghi
const UPSERT_PLAYER = db && db.prepare(`INSERT INTO players (token, name, gold, data, last_seen) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(token) DO UPDATE SET name = excluded.name, gold = excluded.gold, data = excluded.data, last_seen = excluded.last_seen`);
function persist(all = false) {
  if (!dirty && !all) return;
  dirty = false;
  try {
    if (db) {
      const list = all ? Object.keys(saves) : [...new Set([...dirtyTokens, ...[...online.values()].map(c => c.d.token)])];
      dirtyTokens.clear();
      db.exec('BEGIN');
      try {
        for (const t of list) { const d = saves[t]; if (d) UPSERT_PLAYER.run(t, d.name || null, d.gold | 0, JSON.stringify(d), d.lastSeen || 0); }
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      return;
    }
    fs.mkdirSync(path.dirname(SAVE_FILE), { recursive: true });
    // Ghi ra file tạm rồi đổi tên để file lưu không bị hỏng nếu server tắt giữa chừng
    const tmp = SAVE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(saves));
    if (fs.renameSync) fs.renameSync(tmp, SAVE_FILE);
  } catch (e) { console.error('Lưu thất bại', e); }
}
setInterval(persist, 15000);

// ---------------- Tài khoản (đăng nhập bằng tên + mật khẩu) ----------------
// Mật khẩu không bao giờ lưu nguyên văn: chỉ lưu muối + băm scrypt.
const ACC_FILE = path.join(DATA_DIR, 'accounts.json');
const USER_RE = /^[A-Za-z0-9_]{3,20}$/;
const accounts = new Map(); // tên đăng nhập (viết thường) -> { user, salt, hash, token }
// Token nhân vật đang thuộc một tài khoản: chỉ vào được bằng mật khẩu, không vào được bằng token kiểu khách.
const accountTokens = new Set();
const isAccountToken = t => typeof t === 'string' && accountTokens.has(t);
{
  const valid = a => a && USER_RE.test(a.user) && /^[0-9a-f]{32}$/.test(a.salt) && /^[0-9a-f]{64}$/.test(a.hash);
  let list = db ? db.prepare('SELECT user, salt, hash, token, created FROM accounts').all() : [];
  let fromFile = false;
  if (!list.length && fs.existsSync(ACC_FILE)) { list = parseJSON(fs.readFileSync(ACC_FILE, 'utf8')) || []; fromFile = !!db; }
  for (const a of list) if (valid(a)) accounts.set(a.user.toLowerCase(), { user: a.user, salt: a.salt, hash: a.hash, token: a.token || null, created: a.created || Date.now() });
  for (const a of accounts.values()) if (a.token) accountTokens.add(a.token);
  if (fromFile) for (const a of accounts.values()) saveAccount(a);
}
function saveAccount(a) {
  if (a.token) accountTokens.add(a.token);
  try {
    if (db) {
      db.prepare(`INSERT INTO accounts (user_key, user, salt, hash, token, created) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_key) DO UPDATE SET user = excluded.user, salt = excluded.salt, hash = excluded.hash, token = excluded.token`)
        .run(a.user.toLowerCase(), a.user, a.salt, a.hash, a.token || null, a.created || Date.now());
      return;
    }
    fs.mkdirSync(path.dirname(ACC_FILE), { recursive: true });
    const tmp = ACC_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify([...accounts.values()]), { mode: 0o600 });
    fs.renameSync(tmp, ACC_FILE);
  } catch (e) { console.error('Lưu tài khoản thất bại', e); }
}
const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 32, (e, k) => (e ? rej(e) : res(k))));
const DUMMY_SALT = crypto.randomBytes(16).toString('hex'); // băm giả khi tên không tồn tại, để thời gian phản hồi không lộ tên nào có thật
const authFails = new Map(); // ip -> [thời điểm đăng nhập sai]
const authRecent = ip => { const t = Date.now(), l = (authFails.get(ip) || []).filter(x => t - x < 600000); if (l.length) authFails.set(ip, l); else authFails.delete(ip); return l; };
const authBlocked = ip => authRecent(ip).length >= 10;
const authFail = ip => { const l = authRecent(ip); l.push(Date.now()); authFails.set(ip, l); };

// ---------------- Phiên truy cập (cookie) ----------------
// Mỗi trình duyệt vào trang được cấp cookie dgl_sid (HttpOnly, ngẫu nhiên 128 bit). Server nhớ phiên đó đang giữ
// nhân vật khách nào, nên xoá localStorage hay mở lại trình duyệt vẫn vào đúng nhân vật cũ. Trình duyệt khác = phiên khác.
const SESSION_FILE = path.join(DATA_DIR, 'sessions.json');
const SID_RE = /^[0-9a-f]{32}$/;
const sessions = new Map(); // sid -> { token, created, seen }
{
  const list = db ? db.prepare('SELECT sid, token, created, last_seen FROM sessions').all()
    : (fs.existsSync && fs.existsSync(SESSION_FILE) ? parseJSON(fs.readFileSync(SESSION_FILE, 'utf8')) || [] : []);
  for (const r of list) if (r && SID_RE.test(r.sid)) sessions.set(r.sid, { token: TOKEN_RE.test(r.token || '') ? r.token : null, created: r.created || Date.now(), seen: r.last_seen || r.seen || 0 });
}
const UPSERT_SESSION = db && db.prepare(`INSERT INTO sessions (sid, token, created, last_seen) VALUES (?, ?, ?, ?)
  ON CONFLICT(sid) DO UPDATE SET token = excluded.token, last_seen = excluded.last_seen`);
function saveSession(sid) {
  const s = sessions.get(sid); if (!s) return;
  try {
    if (db) return void UPSERT_SESSION.run(sid, s.token, s.created, s.seen);
    if (!fs.renameSync) return; // bản chơi thử chạy trong trình duyệt: không có cookie phiên, không ghi file
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SESSION_FILE + '.tmp', JSON.stringify([...sessions].map(([k, v]) => ({ sid: k, ...v }))));
    fs.renameSync(SESSION_FILE + '.tmp', SESSION_FILE);
  } catch (e) { console.error('Lưu phiên thất bại', e); }
}
function cookieSid(req) {
  const m = req && req.headers && /(?:^|;\s*)dgl_sid=([0-9a-f]{32})(?:;|$)/.exec(String(req.headers.cookie || ''));
  return m ? m[1] : null;
}
const isHttps = req => !!(req.socket && req.socket.encrypted) || (TRUST_PROXY && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https');
// Trả về header Set-Cookie khi trình duyệt chưa có phiên (hoặc phiên giả mạo không có trên server)
function sessionCookie(req) {
  const sid = cookieSid(req);
  if (sid && sessions.has(sid)) return null;
  const nsid = crypto.randomBytes(16).toString('hex');
  sessions.set(nsid, { token: null, created: Date.now(), seen: Date.now() });
  if (sessions.size > LIMIT.maxSaves * 4) { // dọn phiên rỗng cũ nhất để bảng không phình mãi
    for (const [k, v] of sessions) { if (!v.token) { sessions.delete(k); if (db) db.prepare('DELETE FROM sessions WHERE sid = ?').run(k); } if (sessions.size <= LIMIT.maxSaves * 3) break; }
  }
  return `dgl_sid=${nsid}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${isHttps(req) ? '; Secure' : ''}`;
}

// ---------------- Mạng ----------------
const MIME = { '.svg': 'image/svg+xml', '.json': 'application/manifest+json', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
// Website quán bằng React (web/), xuất sẵn HTML vào site/ (cd web && npm run build). Có thư mục này thì trang chủ, /blog dùng nó.
const SITE_DIR = path.join(__dirname, 'site') + path.sep;
const HAS_SITE = fs.existsSync(path.join(SITE_DIR, 'index.html'));
const PUBLIC_DIR = path.join(__dirname, 'public') + path.sep;
const HOST_RE = /^(?:[a-z0-9.-]+|\[[0-9a-f:.]+\])(?::\d{1,5})?$/i;
function securityHeaders(req) {
  const host = HOST_RE.test(req.headers.host || '') ? req.headers.host : '';
  const csp = [
    "default-src 'self'",
    "script-src 'self' https://cdn.jsdelivr.net https://cdn.ckeditor.com",
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com",
    "font-src 'self' data: https://cdn.jsdelivr.net https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "frame-src https://www.youtube-nocookie.com",
    `connect-src 'self'${host ? ` ws://${host} wss://${host}` : ''}`,
    "media-src 'self' blob: data:", "manifest-src 'self'", "worker-src 'self' blob:",
    "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
  ].join('; ');
  return {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
}
function sendJSON(res, req, obj) {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...securityHeaders(req) });
  res.end(req.method === 'HEAD' ? undefined : JSON.stringify(obj));
}
// Trang xem database: chỉ mở được từ chính máy chạy server (localhost), hoặc kèm ?key=ADMIN_KEY nếu có đặt biến môi trường.
const ADMIN_KEY = process.env.ADMIN_KEY || '';
// Sau reverse proxy (TRUST_PROXY=1, ví dụ Caddy cấp HTTPS) mọi yêu cầu từ Internet đều tới từ 127.0.0.1,
// nên lúc đó "máy chạy server" không còn nghĩa là an toàn: bắt buộc dùng ?key=ADMIN_KEY.
const isLoopback = req => !req.headers['x-forwarded-for'] && !req.headers.forwarded && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket && req.socket.remoteAddress);
function adminPage(req, res) {
  let key = '';
  try { key = new URL(req.url, 'http://localhost').searchParams.get('key') || ''; } catch { /* bỏ qua */ }
  const aip = ipOf(req);
  if (key && authBlocked(aip)) { res.writeHead(429, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Thử sai quá nhiều lần, hãy đợi vài phút.'); }
  const keyOk = ADMIN_KEY.length >= 12 && key.length === ADMIN_KEY.length && crypto.timingSafeEqual(Buffer.from(key), Buffer.from(ADMIN_KEY));
  if (key && !keyOk) authFail(aip);
  if (!isLoopback(req) && !keyOk) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Chỉ xem được từ máy chạy server.'); }
  const e = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const accOf = new Map([...accounts.values()].map(a => [a.token, a.user]));
  const onlineTok = new Set([...online.values()].map(c => c.d.token));
  const rows = Object.values(saves).sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0)).slice(0, 500).map(d => {
    const items = Object.values(d.inv || {}).reduce((s, n) => s + (n | 0), 0), r = roomAt(d.x);
    return `<tr><td>${onlineTok.has(d.token) ? '🟢' : '⚪'}</td><td>${e(d.name)}</td><td>${e(accOf.get(d.token) || '— khách —')}</td><td>${d.gold | 0}</td><td>${items}</td><td>${e((d.hats || []).length)}</td><td>${r ? '🏠 ' + e(r.name) : `${(+d.x).toFixed(1)}, ${(+d.y).toFixed(1)}`}</td><td>${d.lastSeen ? new Date(d.lastSeen).toLocaleString('vi-VN') : ''}</td></tr>`;
  }).join('');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...securityHeaders(req) });
  res.end(`<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="10"><title>Database · Đảo Gió Lành</title>
<style>body{font-family:system-ui,sans-serif;background:#fff6f9;color:#5b3a4a;margin:20px}h1{color:#d6336c}table{border-collapse:collapse;width:100%;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 10px #0001}th,td{padding:7px 10px;border-bottom:1px solid #ffe0ea;text-align:left;font-size:14px}th{background:#ffd1e0}.k{display:inline-block;background:#fff;border:2px solid #ffb3c9;border-radius:12px;padding:8px 14px;margin:0 8px 12px 0;font-weight:700}</style></head><body>
<h1>🏝️ Database Đảo Gió Lành</h1>
<div><span class="k">Kiểu lưu: ${db ? 'SQLite · ' + e(DB_FILE) : 'JSON'}</span><span class="k">Đang online: ${online.size}</span><span class="k">Nhân vật: ${Object.keys(saves).length}</span><span class="k">Tài khoản: ${accounts.size}</span></div>
<table><tr><th></th><th>Nhân vật</th><th>Tài khoản</th><th>Vàng</th><th>Đồ</th><th>Mũ</th><th>Vị trí</th><th>Lần cuối</th></tr>${rows || '<tr><td colspan="8">Chưa có ai.</td></tr>'}</table>
<p style="font-size:12px;opacity:.7">Trang tự làm mới mỗi 10 giây. Mật khẩu chỉ lưu dạng băm nên không hiển thị.</p></body></html>`);
}
let cms = null; // trang quản trị Cafe 448 (cms.js), khởi tạo ở cuối file khi mọi thứ đã sẵn sàng
let feedback = null; // góp ý của khách ở /gop-y (feedback.js)
const server = http.createServer((req, res) => {
  const fail = (code, text) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }); res.end(text); };
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { return fail(400, 'Bad request'); }
  if (p.includes('\0') || p.length > 200) return fail(400, 'Bad request');
  if (feedback && feedback.matches(p)) return void feedback.submit(req, res).catch(e => { console.error('Lỗi nhận góp ý', e); if (!res.headersSent) fail(500, 'Server error'); });
  if (cms && cms.matches(p)) return void cms.handle(req, res, p).catch(e => { console.error('Lỗi trang quản trị', e); if (!res.headersSent) fail(500, 'Server error'); });
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'Method not allowed');
  if (p === '/quan-tri' || p === '/quan-tri/') p = '/quan-tri.html';
  if (!GAME_ON && (p === '/dao-gio-lanh' || p === '/dao-gio-lanh/')) { res.writeHead(302, { Location: '/', 'Cache-Control': 'no-store' }); return res.end(); }
  if (p.startsWith('/uploads/')) return serveUpload(req, res, p);
  if (p === '/api/review/feed' || p === '/doi-noi-dung/duyet.json') return reviewFeedApi(req, res); // đường thứ hai: robots.txt chặn /api/ nên công cụ đọc web của đội không vào được
  if (ssr && isDynamicPage(p)) return serveDynamic(req, res, p);
  if (p === '/quan-tri/object' || p === '/quan-tri/object/' || p === '/object') p = '/quan-tri-object.html'; // tham số và cấu trúc database
  if (HAS_SITE && p !== '/quan-tri.html' && p !== '/quan-tri-object.html') {
    const r = siteRoute(p);
    if (r) return serveFile(req, res, r.file, r.status, true);
  }
  // Trang chủ là website quán Cafe 448 (public/cafe.html); game Đảo Gió Lành ở /dao-gio-lanh
  if (p === '/dao-gio-lanh/') { res.writeHead(301, { Location: '/dao-gio-lanh', 'Cache-Control': 'public, max-age=3600' }); return res.end(); }
  if (p === '/') p = CAFE_SITE ? '/cafe.html' : '/index.html';
  else if (p === '/dao-gio-lanh') p = '/index.html';
  if (p === '/api/stats') return sendJSON(res, req, { online: online.size, players: Object.keys(saves).length, accounts: accounts.size, storage: db ? 'sqlite' : 'json', builder: builderStatus() });
  if (p === '/admin') return adminPage(req, res);
  const seo = HAS_SITE ? null : seoFile(p, req);
  if (seo) { res.writeHead(200, { 'Content-Type': seo[0], 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' }); return res.end(req.method === 'HEAD' ? undefined : seo[1]); }
  if (p === '/api/session') { // trình duyệt hỏi: phiên này đang giữ nhân vật nào? (để điền sẵn màn hình vào game)
    const sid = cookieSid(req), s = sid && sessions.get(sid), d = s && s.token && saves[s.token];
    return sendJSON(res, req, { session: !!s, sid: s ? sid.slice(0, 6) : null, char: d && d.name ? { name: d.name, look: d.look, bio: d.bio || '' } : null });
  }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR)) return fail(403, 'Forbidden');
  serveFile(req, res, file, 200, false);
});

// ---- Website + bài đăng từ /quan-tri ----
// site/ là bản xuất sẵn lúc build (chỉ có bài trong repo). Khi có ssr/render.mjs, máy chủ tự dựng trang chủ, /blog,
// từng bài, sitemap và RSS lúc chạy, ghép bài trong repo với bài đã đăng ở /quan-tri; kết quả được giữ trong RAM
// tới khi có bài mới, sửa bài hay sang ngày mới (bài hẹn ngày tự lên).
const SSR_DIR = path.join(__dirname, 'ssr');
let ssr = null;
(async () => {
  try {
    if (!fs.existsSync(path.join(SSR_DIR, 'render.mjs'))) return;
    const mod = await import(pathToFileURL(path.join(SSR_DIR, 'render.mjs')).href);
    ssr = {
      mod, template: fs.readFileSync(path.join(SSR_DIR, 'template.html'), 'utf8'),
      head: fs.existsSync(path.join(SSR_DIR, 'head.html')) ? fs.readFileSync(path.join(SSR_DIR, 'head.html'), 'utf8') : '',
      repo: JSON.parse(fs.readFileSync(process.env.SSR_POSTS || path.join(SSR_DIR, 'posts.json'), 'utf8')), // SSR_POSTS: chỉ dùng khi kiểm thử
    };
  } catch (e) { console.warn('Không nạp được bản render website (ssr/):', e && e.message); ssr = null; }
})();
const todayVN = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
function allPosts() {
  const today = todayVN();
  // Bài của đội: chỉ bài đã qua quy trình duyệt (xem cms.js, reviewState) hoặc bài cũ không có status
  const repo = (ssr ? ssr.repo : []).filter(x => (cms ? cms.reviewState(x, today).live : !x.status && x.date <= today));
  const taken = new Set(repo.map(x => x.slug));
  const extra = (cms ? cms.posts() : []).map(x => content.cmsToPost(x, today)).filter(x => x && !taken.has(x.slug));
  return [...repo, ...extra].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}
const DYN_SLUG_RE = /^\/blog\/([^/]+)\/?$/;
const isDynamicPage = p => p === '/' || p === '/index.html' || p === '/blog' || p === '/blog/' || p === '/gop-y' || p === '/gop-y/' || p === '/sitemap.xml' || p === '/blog/rss.xml' || (DYN_SLUG_RE.test(p) && !p.includes('.'));
const DYN = new Map(); let dynSig = '';
function serveDynamic(req, res, p) {
  const cmsPosts = cms ? cms.posts() : [];
  const sig = todayVN() + '|' + cmsPosts.map(x => x.id + ':' + x.updated).join(',') + '|' + (cms ? cms.reviewFeed().map(x => x.slug + x.state).join(',') : '');
  if (sig !== dynSig) { DYN.clear(); dynSig = sig; }
  let key = p === '/index.html' ? '/' : p.replace(/\/$/, '') || '/';
  let hit = DYN.get(key);
  if (!hit) {
    let status = 200, type = 'text/html; charset=utf-8', body;
    const posts = allPosts();
    if (key === '/sitemap.xml') { type = 'application/xml; charset=utf-8'; body = ssr.mod.sitemapXml(posts, todayVN()); }
    else if (key === '/blog/rss.xml') { type = 'application/rss+xml; charset=utf-8'; body = ssr.mod.rssXml(posts); }
    else { const r = ssr.mod.renderPage(ssr.template, ssr.head, key, posts); status = r.status; body = r.html; }
    const buf = Buffer.from(body);
    hit = { status, type, data: buf, gz: zlib.gzipSync(buf, { level: 6 }), etag: '"' + crypto.createHash('sha1').update(buf).digest('base64url').slice(0, 20) + '"' };
    if (DYN.size > 500) DYN.clear();
    DYN.set(key, hit);
  }
  const head = { 'Content-Type': hit.type, Vary: 'Accept-Encoding', 'Cache-Control': 'public, max-age=0, must-revalidate', ETag: hit.etag, ...securityHeaders(req) };
  if (hit.status === 200 && req.headers['if-none-match'] === hit.etag) { res.writeHead(304, head); return res.end(); }
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  if (gz) head['Content-Encoding'] = 'gzip';
  head['Content-Length'] = (gz ? hit.gz : hit.data).length;
  res.writeHead(hit.status, head);
  res.end(req.method === 'HEAD' ? undefined : gz ? hit.gz : hit.data);
}

// Ảnh, video đã tải lên ở /quan-tri: DATA_DIR/uploads/<năm-tháng>/<tên ngẫu nhiên>. Tên không đổi nên lưu cache lâu;
// video hỗ trợ Range để tua được.
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads') + path.sep;
function serveUpload(req, res, p) {
  const notFound = () => { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }); res.end('Not found'); };
  if (!content.isLocalMedia(p)) return notFound();
  const file = path.join(UPLOAD_DIR, p.slice('/uploads/'.length));
  if (!file.startsWith(UPLOAD_DIR)) return notFound();
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return notFound();
    const type = MIME[path.extname(file)] || ({ '.mp4': 'video/mp4', '.webm': 'video/webm' })[path.extname(file)];
    if (!type) return notFound();
    const head = { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable', 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'", 'Cross-Origin-Resource-Policy': 'same-origin' };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2])), end = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...head, 'Content-Length': st.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

// Đội nội dung đọc kết quả duyệt bài ở /api/review/feed?t=<khoá>. Repo công khai nên chỉ lưu mã băm SHA-256
// của khoá trong ops/review-token.sha256; khoá thật nằm trong lời dặn của đội (tác vụ hẹn giờ), không nằm trong repo.
function reviewFeedApi(req, res) {
  const deny = code => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(code === 403 ? 'Forbidden' : 'Not ready'); };
  if (authBlocked(ipOf(req))) return deny(403);
  let t = '';
  try { t = new URL(req.url, 'http://x').searchParams.get('t') || ''; } catch { /* bỏ qua */ }
  let want = '';
  try { want = (process.env.REVIEW_TOKEN_SHA256 || fs.readFileSync(path.join(__dirname, '..', 'content', 'ops', 'review-token.sha256'), 'utf8')).trim(); } catch { /* chưa có */ }
  if (!/^[0-9a-f]{64}$/.test(want)) return deny(403);
  const got = crypto.createHash('sha256').update(t).digest('hex');
  if (t.length < 32 || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want))) { authFail(ipOf(req)); return deny(403); }
  if (!cms) return deny(503);
  const today = todayVN();
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...securityHeaders(req) });
  res.end(JSON.stringify({ today, rule: 'Bài chỉ lên web khi đã duyệt, status: scheduled, và ngày đăng cách ngày duyệt ít nhất 7 ngày.', posts: cms.reviewFeed().map(x => ({ ...x, comments: x.comments.map(c => ({ at: new Date(c.at + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' '), rev: c.rev, kind: c.kind, text: c.text })) })) }, null, 1));
}

// Mục "Lịch trình & kết nối" ở /quan-tri: ops/status.json (các đội cập nhật mỗi lượt) + tình trạng đo trực tiếp
function gitHead() {
  try {
    const head = fs.readFileSync(path.join(__dirname, '..', '.git', 'HEAD'), 'utf8').trim();
    if (!head.startsWith('ref: ')) return head.slice(0, 7);
    const ref = head.slice(5);
    const f = path.join(__dirname, '..', '.git', ref);
    if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim().slice(0, 7);
    const packed = fs.readFileSync(path.join(__dirname, '..', '.git', 'packed-refs'), 'utf8').split('\n').find(l => l.endsWith(' ' + ref));
    return packed ? packed.slice(0, 7) : '';
  } catch { return ''; }
}
function opsStatus() {
  let o = {};
  try { o = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'ops', 'status.json'), 'utf8')); } catch { /* chưa có */ }
  const today = todayVN(), published = allPosts();
  const scheduled = (ssr ? ssr.repo : []).filter(x => x.date > today).length + (cms ? cms.posts() : []).filter(x => x.status === 'published' && x.platform === 'web' && x.publishAt > today).length;
  return { ...o, site: { ok: true, commit: gitHead(), startedAt: START, game: GAME_ON }, posts: { published: published.length, scheduled } };
}

// Đường dẫn của website React trong site/: /, /blog, /blog/<bài>, file tĩnh (/assets/..., /og-image.jpg, sitemap.xml...).
// Không khớp gì thì trả trang 404 của website (trừ đường dẫn của game và quản trị, để public/ xử lý tiếp).
const SITE_SLUG_RE = /^\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/;
function siteRoute(p) {
  if (p === '/' || p === '/index.html') return { file: SITE_DIR + 'index.html' };
  if (p === '/blog' || p === '/blog/') return { file: SITE_DIR + 'blog/index.html' };
  if (p === '/gop-y' || p === '/gop-y/') return { file: SITE_DIR + 'gop-y/index.html' };
  const m = SITE_SLUG_RE.exec(p);
  if (m) { const f = SITE_DIR + 'blog/' + m[1] + '/index.html'; return fs.existsSync(f) ? { file: f } : { file: SITE_DIR + '404.html', status: 404 }; }
  if (p.endsWith('/') || p.includes('..')) return null;
  const f = path.normalize(path.join(SITE_DIR, p));
  if (f.startsWith(SITE_DIR) && !f.endsWith('.html') && fs.existsSync(f) && fs.statSync(f).isFile()) return { file: f };
  if (p.startsWith('/blog/') || p.startsWith('/assets/')) return { file: SITE_DIR + '404.html', status: 404 };
  return null;
}
function serveFile(req, res, file, status = 200, site = false) {
  const fail = (code, text) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }); res.end(text); };
  const type = Object.prototype.hasOwnProperty.call(MIME, path.extname(file)) ? MIME[path.extname(file)] : null;
  if (!type) return fail(404, 'Not found');
  staticFile(file, (err, f) => {
    if (err) return fail(404, 'Not found');
    const head = { 'Content-Type': type, Vary: 'Accept-Encoding', ...securityHeaders(req) };
    if (type.startsWith('text/html')) {
      if (site) head['Cache-Control'] = 'public, max-age=0, must-revalidate'; // trang website: không có cookie, trình duyệt hỏi lại mỗi lần
      else { const ck = sessionCookie(req); if (ck) head['Set-Cookie'] = ck; head['Cache-Control'] = 'no-store'; }
    }
    if (site && file.startsWith(SITE_DIR + 'assets' + path.sep)) head['Cache-Control'] = 'public, max-age=31536000, immutable'; // tên file có mã băm, đổi nội dung là đổi tên
    else if (!head['Cache-Control']) head['Cache-Control'] = site ? 'public, max-age=3600' : 'no-cache';
    if (!type.startsWith('text/html') || site) { // JS/CSS/hình: file không đổi => trả 304, không gửi lại nội dung
      head.ETag = f.etag;
      if (status === 200 && req.headers['if-none-match'] === f.etag) { res.writeHead(304, head); return res.end(); }
    }
    const gz = f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (gz) head['Content-Encoding'] = 'gzip';
    head['Content-Length'] = (gz ? f.gz : f.data).length;
    res.writeHead(status, head);
    res.end(req.method === 'HEAD' ? undefined : gz ? f.gz : f.data);
  });
}

// File tĩnh: giữ trong RAM kèm bản nén gzip; mỗi yêu cầu chỉ kiểm tra thời điểm sửa file
// (sửa code trong public/ vẫn có hiệu lực ngay, không cần khởi động lại server).
const STATIC = new Map();
// SEO: PUBLIC_URL là địa chỉ chính thức của web (vd https://mocnhien.vn). Có nó thì trang chủ được gắn canonical, og:url
// và ảnh chia sẻ dạng địa chỉ đầy đủ (Facebook, Zalo cần vậy); robots.txt / sitemap.xml cũng dùng nó.
const PUBLIC_URL = (() => { try { const u = new URL(process.env.PUBLIC_URL || ''); return /^https?:$/.test(u.protocol) ? u.origin : ''; } catch { return ''; } })();
function withPublicUrl(html) {
  const page = CAFE_SITE ? '/dao-gio-lanh' : '/'; // game nằm ở /dao-gio-lanh khi trang chủ là website quán
  return html.replace('content="og-image.png"', `content="${PUBLIC_URL}/og-image.png"`)
    .replace('</head>', `<link rel="canonical" href="${PUBLIC_URL}${page}">\n<meta property="og:url" content="${PUBLIC_URL}${page}">\n</head>`);
}
// Website quán (cafe-site.js): ghép menu thật trong hằng CAFE vào public/cafe.html. Thiếu file thì trang chủ vẫn là game.
let CAFE_SITE = null;
try { if (fs.existsSync && fs.existsSync(path.join(PUBLIC_DIR, 'cafe.html'))) CAFE_SITE = require('./cafe-site.js'); } catch { CAFE_SITE = null; }
function seoFile(p, req) {
  const base = PUBLIC_URL || (HOST_RE.test(req.headers.host || '') ? `http://${req.headers.host}` : '');
  if (p === '/robots.txt') return ['text/plain; charset=utf-8', `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /quan-tri\nDisallow: /object\nDisallow: /api/\n${base ? `Sitemap: ${base}/sitemap.xml\n` : ''}`];
  if (p === '/sitemap.xml') return ['application/xml; charset=utf-8', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>${CAFE_SITE ? `<url><loc>${base}/dao-gio-lanh</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>` : ''}</urlset>\n`];
  return null;
}
function staticFile(file, cb) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return cb(err || new Error('not a file'));
    const hit = STATIC.get(file);
    if (hit && hit.mtime === st.mtimeMs && hit.size === st.size) return cb(null, hit);
    fs.readFile(file, (e, data) => {
      if (e) return cb(e);
      if (PUBLIC_URL && file === PUBLIC_DIR + 'index.html') data = Buffer.from(withPublicUrl(data.toString('utf8')));
      if (CAFE_SITE && file === PUBLIC_DIR + 'cafe.html') data = Buffer.from(CAFE_SITE.renderCafePage(data.toString('utf8'), CAFE, PUBLIC_URL));
      const text = /\.(js|css|html|svg|json|xml|txt)$/.test(file);
      const f = { mtime: st.mtimeMs, size: st.size, data, gz: text && data.length > 1024 ? zlib.gzipSync(data, { level: 9 }) : null, etag: `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"` };
      if (STATIC.size > 200) STATIC.clear();
      STATIC.set(file, f); cb(null, f);
    });
  });
}

const ipOf = req => {
  if (!req) return 'local';
  const fwd = TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || (req.socket && req.socket.remoteAddress) || 'unknown';
};
const connPerIp = new Map();
const newCharLog = new Map(); // ip -> [thời điểm tạo nhân vật]
// Dọn định kỳ các bảng đếm theo IP để bộ nhớ không phình mãi khi có nhiều IP lạ ghé qua
setInterval(() => {
  const now = Date.now();
  for (const [ip, l] of newCharLog) { const k = l.filter(t => now - t < 3600000); if (k.length) newCharLog.set(ip, k); else newCharLog.delete(ip); }
  for (const ip of [...authFails.keys()]) authRecent(ip);
}, 300000).unref?.();
function originAllowed(origin, host) {
  if (!origin) return true; // công cụ không phải trình duyệt không gửi Origin; vẫn bị giới hạn tốc độ như mọi người
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}
const wss = new WebSocketServer({
  server, maxPayload: LIMIT.maxPayload, perMessageDeflate: false,
  verifyClient: ({ origin, req }, done) => {
    if (!GAME_ON) return done(false, 503, 'Game tạm đóng');
    if (!originAllowed(origin, req.headers.host)) return done(false, 403, 'Forbidden origin');
    if (wss.clients.size >= LIMIT.maxConnections) return done(false, 503, 'Server full');
    if ((connPerIp.get(ipOf(req)) || 0) >= LIMIT.maxConnPerIp) return done(false, 429, 'Too many connections');
    done(true);
  },
});

const online = new Map(); // id -> client
let nextId = 1;
const regrow = [];

// ---------------- Làm sạch dữ liệu người chơi gửi lên ----------------
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
// Ký tự điều khiển, ký tự vô hình và ký tự đảo chiều văn bản (dùng để giả mạo tên, phá giao diện).
// Giữ lại ZWJ (U+200D) và VS16 (U+FE0F) để emoji ghép vẫn hiển thị đúng.
const UNSAFE_CHARS = /[\p{Cc}\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb]/gu;
function cleanText(s, max) {
  if (typeof s !== 'string') return '';
  s = s.normalize('NFC').replace(UNSAFE_CHARS, '')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')  // chặn chữ "Zalgo" chồng dấu
    .replace(/\s+/g, ' ').trim();
  return Array.from(s).slice(0, max).join('').trim(); // cắt theo ký tự, không cắt đôi emoji
}
// Tên: chỉ chữ cái Latin (gồm tiếng Việt), số, khoảng trắng và _ . ' -
const NAME_RE = /^[\p{Script=Latin}\p{N}](?:[\p{Script=Latin}\p{M}\p{N}_.'-]| (?! ))*$/u;
const nameKey = n => n.toLocaleLowerCase('vi');
const looseKey = n => n.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');
const RESERVED = ['admin', 'administrator', 'moderator', 'mod', 'gm', 'hethong', 'system', 'server', 'npc', 'quantri'];
let npcNameKeys = null;
function validateName(raw) {
  if (!npcNameKeys) npcNameKeys = new Set(npcs.map(n => looseKey(n.name))); // không được đặt trùng tên NPC
  const name = cleanText(raw, 16);
  if (Array.from(name).length < 2) return { error: 'Tên phải có ít nhất 2 ký tự.' };
  if (!NAME_RE.test(name)) return { error: 'Tên chỉ được dùng chữ cái, số, khoảng trắng và các dấu _ . \' -' };
  const lk = looseKey(name);
  if (lk.length < 2 || RESERVED.some(r => lk === r || lk.startsWith(r)) || npcNameKeys.has(lk)) return { error: 'Tên này được dành riêng, hãy chọn tên khác.' };
  return { name };
}
const clean = cleanText;
// Tiểu sử (từ CKEditor): chỉ giữ thẻ định dạng cơ bản, không thuộc tính; mọi thứ khác bị thoát ký tự
const BIO_TAGS = /&lt;(\/?)(p|strong|em|b|i|u|ul|ol|li|blockquote|br)&gt;/g;
function cleanBio(s) {
  if (typeof s !== 'string') return '';
  s = s.normalize('NFC').replace(UNSAFE_CHARS, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/&nbsp;/g, ' ').slice(0, 3000);
  s = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  s = s.replace(BIO_TAGS, '<$1$2>').replace(/&amp;(amp|lt|gt|quot|#39);/g, '&$1;').trim();
  if ((s.match(/</g) || []).length > 120) return ''; // quá nhiều thẻ: coi như spam
  const text = s.replace(/<[^>]*>/g, '').trim();
  return text && text.length <= 1200 ? s : (text ? cleanBio('<p>' + text.slice(0, 1200) + '</p>') : '');
}
const isColor = c => /^#[0-9a-fA-F]{6}$/.test(c);
const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
const broadcast = (m, except) => { const s = JSON.stringify(m); for (const c of online.values()) if (c !== except && c.ws.readyState === 1) c.ws.send(s); };
const publicInfo = c => ({ id: c.id, name: c.d.name, look: c.d.look, bio: c.d.bio, status: c.d.status, title: c.d.title || '', role: c.d.role || 'player', pet: petOut(c), phone: c.d.phoneNo || '' });
const sendInv = c => send(c.ws, { t: 'inv', gold: c.d.gold, change: c.d.change | 0, inv: c.d.inv, hats: c.d.hats, hat: c.d.look.hat });
const sys = (c, text) => send(c.ws, { t: 'chat', k: 'sys', text });

function sendNear(c, radius, msg) {
  const s = JSON.stringify(msg);
  for (const o of online.values()) if (Math.hypot(o.d.x - c.d.x, o.d.y - c.d.y) <= radius && o.ws.readyState === 1) o.ws.send(s);
}

wss.on('connection', (ws, req) => {
  let c = null, joining = false;
  const ip = ipOf(req), sid = cookieSid(req);
  connPerIp.set(ip, (connPerIp.get(ip) || 0) + 1);
  // Token bucket: mỗi kết nối được gửi tối đa msgPerSec gói/giây (dồn được msgBurst)
  let tokens = LIMIT.msgBurst, lastRefill = Date.now(), strikes = 0;
  ws.on('error', () => {}); // lỗi giao thức (VD gói quá lớn): ws tự đóng kết nối, không để sập server
  ws.on('message', (raw, isBinary) => {
    const now = Date.now();
    tokens = Math.min(LIMIT.msgBurst, tokens + (now - lastRefill) / 1000 * LIMIT.msgPerSec); lastRefill = now;
    if (tokens < 1) { if (++strikes > LIMIT.maxStrikes) ws.close(1008, 'Rate limit'); return; }
    tokens -= 1;
    if (isBinary) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.t !== 'string') return;
    try {
      if (!c) {
        if (m.t !== 'join' || joining) return;
        if (typeof m.user === 'string') { // đăng nhập / đăng ký bằng tài khoản (băm mật khẩu chạy bất đồng bộ)
          joining = true;
          handleAccountJoin(ws, m, ip).then(r => { c = r; if (r && ws.readyState !== 1) leave(r); }) // kết nối đã đóng trong lúc xác thực
            .catch(e => console.error('Lỗi đăng nhập', e)).finally(() => { joining = false; });
        } else c = handleJoin(ws, m, ip, { sid });
        return;
      }
      handle(c, m);
    } catch (e) { console.error('Lỗi xử lý gói tin', e); }
  });
  ws.on('close', () => {
    const n = (connPerIp.get(ip) || 1) - 1;
    if (n > 0) connPerIp.set(ip, n); else connPerIp.delete(ip);
    if (c) leave(c);
  });
});
function leave(c) {
  online.delete(c.id);
  const o = c.cafeOrder; // đơn cafe đã trả tiền mà chưa kịp nhận: cất luôn vào túi đồ
  if (o && o.status !== 'done') { for (const x of o.items) c.d.inv[x.key] = (c.d.inv[x.key] || 0) + x.q; o.status = 'done'; const i = cafeQueue.indexOf(c.id); if (i >= 0) cafeQueue.splice(i, 1); }
  dirtyTokens.add(c.d.token);
  c.d.lastSeen = Date.now();
  dirty = true;
  broadcast({ t: 'pleave', id: c.id });
  broadcast({ t: 'chat', k: 'sys', text: `${c.d.name} đã rời thế giới.` });
}

async function handleAccountJoin(ws, m, ip) {
  const fail = text => { send(ws, { t: 'err', text }); return null; };
  const user = typeof m.user === 'string' ? m.user.trim() : '', pass = typeof m.pass === 'string' ? m.pass : '';
  if (!USER_RE.test(user)) return fail('Tên đăng nhập gồm 3-20 ký tự: chữ không dấu, số hoặc dấu gạch dưới.');
  if (pass.length < 6 || pass.length > 64) return fail('Mật khẩu phải từ 6 đến 64 ký tự.');
  if (authBlocked(ip)) return fail('Thử sai quá nhiều lần, hãy đợi vài phút rồi thử lại.');
  const key = user.toLowerCase();
  if (m.mode === 'register') {
    if (accounts.has(key)) return fail('Tên đăng nhập này đã có người dùng.');
    if (accounts.size >= LIMIT.maxSaves) return fail('Thế giới đã đầy, hãy quay lại sau.');
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = (await scrypt(pass, salt)).toString('hex');
    if (accounts.has(key)) return fail('Tên đăng nhập này đã có người dùng.'); // có người đăng ký trùng trong lúc đang băm
    // Gắn nhân vật khách đang chơi trên máy này vào tài khoản (nếu có và chưa thuộc tài khoản nào)
    const linked = typeof m.token === 'string' && TOKEN_RE.test(m.token) && own(saves, m.token) && !isAccountToken(m.token);
    const acc = { user, salt, hash, token: null, created: Date.now() };
    accounts.set(key, acc); // giữ chỗ tên trước, hoàn tác nếu tạo nhân vật thất bại
    const c = handleJoin(ws, { ...m, token: linked ? m.token : null }, ip, { account: user });
    if (!c) { accounts.delete(key); return null; }
    acc.token = c.d.token; saveAccount(acc);
    return c;
  }
  const acc = accounts.get(key);
  const hash = await scrypt(pass, acc ? acc.salt : DUMMY_SALT);
  const ok = !!acc && crypto.timingSafeEqual(hash, Buffer.from(acc.hash, 'hex'));
  if (!ok) { authFail(ip); return fail('Sai tên đăng nhập hoặc mật khẩu.'); }
  if (acc.token && own(saves, acc.token)) {
    const d = saves[acc.token];
    return handleJoin(ws, { token: acc.token, name: d.name, bio: d.bio, look: d.look }, ip, { account: acc.user, accountToken: acc.token, keep: true });
  }
  // Nhân vật cũ đã bị dọn (bỏ hoang lâu ngày): tạo lại với tên đăng nhập làm tên nhân vật
  const c = handleJoin(ws, { name: typeof m.name === 'string' && m.name ? m.name : user, bio: '', look: m.look }, ip, { account: acc.user });
  if (c) { acc.token = c.d.token; saveAccount(acc); }
  return c;
}


function handleJoin(ws, m, ip, opts = {}) {
  const v = validateName(m.name);
  if (v.error) { send(ws, { t: 'err', text: v.error }); return null; }
  const name = v.name;
  let token = typeof m.token === 'string' && TOKEN_RE.test(m.token) && own(saves, m.token) ? m.token : null;
  // Nhân vật của tài khoản chỉ mở bằng đúng tài khoản đó (đã kiểm tra mật khẩu), không mở bằng token gửi kiểu khách
  if (token && isAccountToken(token) && !(opts.account && opts.accountToken === token)) token = null;
  // Khách không gửi token (VD đã xoá dữ liệu trình duyệt): lấy lại nhân vật mà cookie phiên đang giữ.
  // fresh = người chơi bấm "Tạo nhân vật mới" nên bỏ qua nhân vật cũ của phiên.
  const sess = opts.sid && sessions.get(opts.sid);
  const sessTok = sess && sess.token && own(saves, sess.token) && !isAccountToken(sess.token) ? sess.token : null;
  if (!token && !opts.account && !m.fresh && sessTok) token = sessTok;
  // Tên là duy nhất: không trùng người đang online, cũng không trùng nhân vật đã lưu của người khác
  const key = nameKey(name);
  for (const t in saves) if (t !== token && saves[t].name && nameKey(saves[t].name) === key) {
    send(ws, { t: 'err', text: 'Tên này đã có người dùng, hãy chọn tên khác.' }); return null;
  }
  if (token) for (const o of online.values()) if (o.d.token === token) { o.ws.close(); }
  if (!token) {
    const now = Date.now(), log = (newCharLog.get(ip) || []).filter(t => now - t < 3600000);
    if (log.length >= LIMIT.newCharsPerIpPerHour) { send(ws, { t: 'err', text: 'Bạn đã tạo quá nhiều nhân vật mới, hãy thử lại sau ít phút.' }); return null; }
    if (Object.keys(saves).length >= LIMIT.maxSaves) { send(ws, { t: 'err', text: 'Thế giới đã đầy, hãy quay lại sau.' }); return null; }
    log.push(now); newCharLog.set(ip, log);
    token = crypto.randomBytes(16).toString('hex');
    saves[token] = { token, x: CX + 3.5, y: CY + 3.5, gold: GAME.startGold, inv: { wood: 0, stone: 0, fish: 0, flower: 0 }, hats: ['none'], status: 'Vừa đặt chân đến đảo' };
  }
  const d = saves[token];
  if (d.banned) { send(ws, { t: 'err', text: 'Nhân vật này đã bị khoá. Liên hệ Cafe 448 nếu bạn nghĩ đây là nhầm lẫn.' }); return null; }
  d.lastSeen = Date.now();
  const look = m.look || {};
  d.name = name;
  d.bio = opts.keep ? d.bio : cleanBio(m.bio); // đăng nhập lại: giữ nguyên tiểu sử đã lọc, tránh lọc hai lần
  d.look = {
    skin: isColor(look.skin) ? look.skin : '#e8b98f', hair: isColor(look.hair) ? look.hair : '#3a2a1a',
    shirt: isColor(look.shirt) ? look.shirt : '#3a7bd5', pants: isColor(look.pants) ? look.pants : '#333344',
    hat: (d.look && own(HATS, d.look.hat) && d.hats.includes(d.look.hat)) ? d.look.hat : 'none',
  };
  [d.x, d.y] = plazaSpot(); // mọi lượt vào game đều xuất hiện ở quảng trường, nơi mọi người tụ họp
  if (sess && !opts.account) { sess.token = token; }
  if (sess) { sess.seen = Date.now(); saveSession(opts.sid); }
  dirty = true;
  assignPhone(d);
  const c = { id: 'p' + (nextId++), ws, d, ip, account: opts.account || null, admin: !!(opts.account && ADMIN_USERS.has(opts.account.toLowerCase())), fly: false, dir: 'down', moving: false, lastMove: Date.now(), moveBudget: LIMIT.moveBurst, lastChat: 0, lastOoc: 0, lastAct: 0 };
  online.set(c.id, c);
  send(ws, {
    t: 'welcome', id: c.id, token, name: d.name, account: opts.account || null, phoneNo: d.phoneNo, w: W, h: H,
    map: Array.from(map, v => String.fromCharCode(65 + v)).join(''),
    houses, lamps, items: ITEMS, hats: HATS, speed: SPEED,
    cafe: { ...CAFE, menu: CAFE.menu.map(m => ({ ...m, items: m.items.map(it => [it[0], it[1], it[2], it[3] || '', cafeGold(it[1])]) })), fee: GAME.phoneFee, maxQty: GAME.cafeMaxQty, open: GAME.cafeOpen },
    rooms: rooms.map(roomOut),
    farm: farm ? { x: farm.x, y: farm.y, w: farm.w, h: farm.h, plots: [...plots].map(([i, p]) => plotOut(i, p)) } : null, crops: CROPS, pets: PETS,
    ix: IX, rgap: RGAP, dash: { max: LIMIT.dashMax, maxCharged: LIMIT.dashMaxCharged, chargeMs: LIMIT.chargeMs, cd: LIMIT.dashCooldownMs, jumpCd: LIMIT.jumpCooldownMs },
    session: sess ? opts.sid.slice(0, 6) : null, admin: !!c.admin,
    dayMs: DAY_MS, serverTime: Date.now(), start: START,
    me: { x: d.x, y: d.y },
    players: [...online.values()].map(publicInfo),
    npcs: npcs.map(n => ({ id: n.id, name: n.name, role: n.role, look: n.look })),
  });
  sendInv(c); sendPets(c);
  if (!Array.isArray(d.phone) || !d.phone.length) {
    d.phone = [{ f: 'a', t: `Chào ${d.name}! Em là Linh, trợ lý bạn vừa tuyển nè 🥰 Em làm ở Cafe 448 (phía tây bắc quảng trường). Cần gì cứ nhắn em: chỉ đường, gợi ý đồ uống, đặt món giao tận nơi... Gõ "giúp" để xem hết nha!`, at: Date.now() }];
  }
  sendQuests(c);
  if (GAME.welcome) sys(c, '📢 ' + GAME.welcome);
  send(ws, { t: 'phone', list: d.phone.filter(x => x && typeof x.t === 'string').slice(-PHONE_MAX) });
  send(ws, { t: 'dms', list: dmOut(d) });
  broadcast({ t: 'pjoin', p: publicInfo(c) }, c);
  broadcast({ t: 'chat', k: 'sys', text: `${name} đã xuất hiện ở quảng trường.` });
  return c;
}

function handle(c, m) {
  const now = Date.now();
  switch (m.t) {
    case 'move': {
      if (typeof m.x !== 'number' || typeof m.y !== 'number' || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
      const x = m.x, y = m.y;
      // "Ngân sách" quãng đường: hồi theo thời gian thực với tốc độ cho phép, không cộng dồn quá moveBurst.
      // Gửi dồn dập nhiều bước nhỏ không giúp đi nhanh hơn.
      if (c.fly && now > c.flyUntil) landFly(c, 'Hết sức bay, bạn hạ cánh nhẹ nhàng ☁️');
      const k = c.fly ? LIMIT.flySpeedMul : 1; // đang bay: được đi nhanh hơn và băng qua vật cản
      c.moveBudget = Math.min(LIMIT.moveBurst * k, c.moveBudget + SPEED * 1.2 * k * (now - c.lastMove) / 1000);
      c.lastMove = now;
      const dist = Math.hypot(x - c.d.x, y - c.d.y);
      const inAir = c.fly && x > 1.5 && y > 1.5 && x < W - 1.5 && y < H - 1.5;
      if (dist > c.moveBudget || !(inAir || pathClear(c.d.x, c.d.y, x, y))) {
        send(c.ws, { t: 'correct', x: c.d.x, y: c.d.y });
      } else { c.d.x = x; c.d.y = y; c.moveBudget -= dist; if (c.sit && dist > 0.05) { c.sit = false; send(c.ws, { t: 'sit', on: 0 }); } }
      c.dir = ['up', 'down', 'left', 'right'].includes(m.dir) ? m.dir : c.dir;
      c.moving = !!m.moving;
      break;
    }
    case 'charge': c.chargeAt = m.on ? now : 0; break; // bắt đầu / thôi giữ Space (tích lực cho flash)
    case 'jump': { // nhảy: chỉ là hiệu ứng cho người xung quanh thấy, vị trí vẫn đi theo gói 'move' như thường
      if (now - (c.lastJump || 0) < LIMIT.jumpCooldownMs) return;
      c.lastJump = now;
      sendNear(c, 30, { t: 'fx', k: 'jump', id: c.id });
      break;
    }
    case 'dash': { // flash: kiểm tra thời gian hồi, quãng đường (theo lực đã tích) và đường đi không xuyên vật cản
      if (c.fly) return;
      if (typeof m.x !== 'number' || typeof m.y !== 'number' || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
      const dist = Math.hypot(m.x - c.d.x, m.y - c.d.y);
      const power = c.chargeAt ? Math.min(1, (now - c.chargeAt) / LIMIT.chargeMs) : 0;
      const max = LIMIT.dashMax + (LIMIT.dashMaxCharged - LIMIT.dashMax) * power;
      if (now - (c.lastDash || 0) < LIMIT.dashCooldownMs || dist > max + 1 || !pathClear(c.d.x, c.d.y, m.x, m.y)) {
        send(c.ws, { t: 'correct', x: c.d.x, y: c.d.y }); return;
      }
      const x0 = c.d.x, y0 = c.d.y;
      c.d.x = m.x; c.d.y = m.y; c.lastDash = now; c.lastMove = now;
      if (c.chargeAt) c.chargeAt = now; // vẫn giữ Space: tích lại từ đầu cho cú flash tiếp theo
      sendNear(c, 30, { t: 'fx', k: 'dash', id: c.id, x: x0, y: y0, x1: m.x, y1: m.y, p: Math.round(power * 100) / 100 });
      break;
    }
    case 'fly': { // bay lướt trên mây: bật khi bấm nhảy 2 lần liền (client); server chỉ cho bay ngoài trời, có giới hạn thời gian
      if (m.on) {
        if (c.fly || c.d.x >= IX || now < (c.flyReady || 0)) return send(c.ws, { t: 'fx', k: 'fly', id: c.id, on: 0 }); // từ chối: báo client hạ cánh
        c.fly = true; c.flyUntil = now + LIMIT.flyMaxMs; c.moveBudget = LIMIT.moveBurst * LIMIT.flySpeedMul; c.lastMove = now;
        broadcast({ t: 'fx', k: 'fly', id: c.id, on: 1 });
      } else if (c.fly) landFly(c);
      break;
    }
    case 'build': { // admin đặt / xoá ô công trình ngoài đảo
      if (!c.admin) return;
      c.buildTok = Math.min(LIMIT.buildPerSec * 2, (c.buildTok ?? LIMIT.buildPerSec) + LIMIT.buildPerSec * (now - (c.buildAt || now)) / 1000); c.buildAt = now;
      if (c.buildTok < 1) return;
      if (!Number.isInteger(m.x) || !Number.isInteger(m.y) || !BUILD_TILES.has(m.v)) return;
      if (m.x < 2 || m.y < 2 || m.x >= W - 2 || m.y >= H - 2 || houseTile(m.x, m.y) || (farm && farm.tiles.has(idx(m.x, m.y)))) return send(c.ws, { t: 'tile', x: m.x, y: m.y, v: tileAt(m.x, m.y) });
      c.buildTok -= 1;
      const i = idx(m.x, m.y);
      if (map[i] === m.v) return;
      if (SOLID.has(m.v)) for (const o of online.values()) if (Math.floor(o.d.x) === m.x && Math.floor(o.d.y - 0.15) === m.y) return send(c.ws, { t: 'tile', x: m.x, y: m.y, v: map[i] }); // không xây đè lên người
      for (let k = regrow.length - 1; k >= 0; k--) if (regrow[k].x === m.x && regrow[k].y === m.y) regrow.splice(k, 1);
      map[i] = m.v; saveEdit(i, m.v); broadcast({ t: 'tile', x: m.x, y: m.y, v: m.v });
      break;
    }
    case 'exit': { // ra khỏi nhà: phải đứng trên/gần thảm cửa
      const r = roomAt(c.d.x);
      if (!r || Math.hypot(c.d.x - (r.mat[0] + 0.5), c.d.y - (r.mat[1] + 0.5)) > 1.6) return;
      teleport(c, r.door[0] + 0.5, r.door[1] + 1.65);
      break;
    }
    case 'stairs': { // đi hết bậc thang: sang tầng kia (server tự kiểm tra người chơi đang đứng ở cuối dốc)
      const st = stairAt(c.d.x, c.d.y - 0.15);
      if (!st || st.to == null || rampT(st, c.d.x, c.d.y - 0.15) < 0.75 || now - (c.lastStairs || 0) < 600) return;
      c.lastStairs = now; teleport(c, st.ax, st.ay);
      sys(c, st.up ? `⬆️ Bạn lên tới ${rooms[st.to].name}.` : `⬇️ Bạn xuống tới ${rooms[st.to].name}.`);
      break;
    }
    case 'chat': handleChat(c, cleanText(m.text, 220)); break;
    case 'act':
      if (!Number.isInteger(m.x) || !Number.isInteger(m.y)) return;
      handleAct(c, m.x, m.y, m.seed); break;
    case 'buypet': case 'buyseed': case 'petout': case 'petpat': case 'petfeed': handlePet(c, m, now); break;
    case 'talk': {
      const n = npcs.find(n => n.id === m.id);
      if (!n || Math.hypot(n.x - c.d.x, n.y - c.d.y) > 2.8) return;
      n.dir = Math.abs(c.d.x - n.x) > Math.abs(c.d.y - n.y) ? (c.d.x > n.x ? 'right' : 'left') : (c.d.y > n.y ? 'down' : 'up');
      n.wait = 4;
      send(c.ws, { t: 'dialog', id: n.id, name: `${n.name} · ${n.role}`, text: n.talk ? n.talk() : n.lines[Math.floor(Math.random() * n.lines.length)], shop: !!n.shop, cafe: !!n.cafe, farm: !!n.farm });
      break;
    }
    case 'order': { // gọi món Cafe 448: tại quán, hoặc qua điện thoại (có phí giao)
      if (!Number.isInteger(m.cat) || !Number.isInteger(m.i)) return;
      const cat = CAFE.menu[m.cat], it = cat && cat.items[m.i];
      if (!it || now - (c.lastOrder || 0) < 800) return;
      c.lastOrder = now;
      const r = roomAt(c.d.x), inCafe = !!(r && r.theme === 'cafe');
      if (inCafe) cafeCheckout(c, [[m.cat, m.i, 1]]); else placeOrder(c, it, true);
      break;
    }
    case 'checkout': { // gọi món tại quán: giỏ hàng [[nhóm, món, số lượng], ...] -> thanh toán -> pha chế -> mang ra bàn
      const r = roomAt(c.d.x);
      if (!r || r.theme !== 'cafe' || !Array.isArray(m.cart) || now - (c.lastOrder || 0) < 800) return;
      c.lastOrder = now; cafeCheckout(c, m.cart);
      break;
    }
    case 'use': { // uống một món trong túi đồ
      if (typeof m.item !== 'string' || !own(ITEMS, m.item) || !ITEMS[m.item].drink || !((c.d.inv[m.item] | 0) > 0) || now - (c.lastUse || 0) < 1500) return;
      c.lastUse = now; c.d.inv[m.item] -= 1; dirty = true; sendInv(c); questEvent(c, 'drink');
      const it = ITEMS[m.item];
      send(c.ws, { t: 'fx', x: Math.floor(c.d.x), y: Math.floor(c.d.y - 0.5), k: 'pop', i: it.icon });
      sendNear(c, 10, { t: 'chat', k: 'me', from: c.id, name: c.d.name, text: `${c.d.name} nhâm nhi ly ${it.name}... thơm quá!` });
      break;
    }
    case 'report': { // điện thoại của quản trị viên: báo cáo công việc & doanh thu
      if (!c.admin || now - (c.lastReport || 0) < 1000) return;
      c.lastReport = now;
      send(c.ws, { t: 'report', r: salesReport(now) });
      break;
    }
    case 'sms': { // nhắn tin cho trợ lý qua điện thoại trong game
      const text = cleanText(m.text, 220);
      if (!text || now - (c.lastSms || 0) < 700) return;
      c.lastSms = now;
      phonePush(c, 'm', text);
      const reply = assistantReply(c, text);
      const at = Math.max(now + 600 + Math.min(1400, reply.length * 12), (c.smsNext || 0) + 400); // trả lời lần lượt, đúng thứ tự
      c.smsNext = at;
      setTimeout(() => { if (online.get(c.id) === c) phonePush(c, 'a', reply); }, at - now);
      break;
    }
    case 'dm': { // nhắn tin cho người chơi khác theo số điện thoại trong game (người kia offline thì lưu lại, vào game sẽ thấy)
      const to = typeof m.to === 'string' ? m.to.replace(/\D/g, '') : '', text = cleanText(m.text, 220);
      if (!PHONE_RE.test(to) || !text || now - (c.lastDm || 0) < 1000) return;
      c.lastDm = now;
      const tok = phoneIndex.get(to), od = tok && saves[tok];
      if (!od || od.banned) return send(c.ws, { t: 'dmerr', no: to, text: 'Số máy này không tồn tại.' });
      if (od === c.d) return send(c.ws, { t: 'dmerr', no: to, text: 'Đây là số của chính bạn.' });
      const mine = assignPhone(c.d);
      dmPush(c.d, to, od.name, 'm', text, now); dmPush(od, mine, c.d.name, 'o', text, now);
      dirty = true; dirtyTokens.add(od.token);
      send(c.ws, { t: 'dm', no: to, n: od.name, m: { f: 'm', t: text, at: now } });
      for (const o of online.values()) if (o.d === od) send(o.ws, { t: 'dm', no: mine, n: c.d.name, m: { f: 'o', t: text, at: now } });
      break;
    }
    case 'sell': {
      if (!nearShop(c) || !own(ITEMS, m.item) || ITEMS[m.item].drink) return;
      const have = own(c.d.inv, m.item) && Number.isSafeInteger(c.d.inv[m.item]) ? c.d.inv[m.item] : 0;
      const q = Math.min(have, Math.max(1, Number.isSafeInteger(m.qty) ? m.qty : 1));
      if (q <= 0) return;
      c.d.inv[m.item] -= q; c.d.gold += q * ITEMS[m.item].price; dirty = true;
      sys(c, `Đã bán ${q} ${ITEMS[m.item].name} được ${vnd(q * ITEMS[m.item].price)}.`);
      sendInv(c); questEvent(c, 'sell', q);
      break;
    }
    case 'buyhat': {
      if (!own(HATS, m.hat)) return;
      const h = HATS[m.hat];
      if (!c.d.hats.includes(m.hat)) {
        if (!nearShop(c)) return;
        if (c.d.gold < h.price) return sys(c, 'Không đủ vàng.');
        c.d.gold -= h.price; c.d.hats.push(m.hat);
        sys(c, `Đã mua ${h.name}!`);
      }
      c.d.look.hat = m.hat; dirty = true;
      sendInv(c);
      broadcast({ t: 'pinfo', p: publicInfo(c) });
      break;
    }
  }
}

function nearShop(c) {
  const n = npcs.find(n => n.shop);
  return Math.hypot(n.x - c.d.x, n.y - c.d.y) < 3.5;
}

function handleAct(c, x, y, seed) {
  const now = Date.now();
  if (now - c.lastAct < 550) return;
  if (Math.hypot(x + 0.5 - c.d.x, y + 0.5 - c.d.y) > 2.2) return;
  c.lastAct = now;
  const t = tileAt(x, y);
  if (t === T.SOIL) { farmAct(c, x, y, seed); return; }
  if (t === T.STAIRS) { sys(c, '🪜 Cứ bước lên bậc thang và đi hết các bậc là tới tầng kia.'); return; }
  const gain = (item, n = 1) => {
    c.d.inv[item] = (c.d.inv[item] || 0) + n; dirty = true; sendInv(c); questEvent(c, 'item:' + item, n);
    send(c.ws, { t: 'fx', x, y, k: 'pop', i: ITEMS[item].icon });
  };
  const setTile = (v, back, after) => {
    map[idx(x, y)] = v; broadcast({ t: 'tile', x, y, v });
    if (back !== undefined) regrow.push({ x, y, v: back, set: v, at: now + after });
  };
  if (t === T.TREE) {
    gain('wood'); send(c.ws, { t: 'fx', x, y, k: 'chop' });
    if (Math.random() < 0.15) { gain('apple'); sys(c, 'Một quả táo rơi xuống! 🍎'); }
    if (Math.random() < 0.3) setTile(T.STUMP, T.TREE, 90000);
  } else if (t === T.ROCK) {
    send(c.ws, { t: 'fx', x, y, k: 'mine' });
    if (Math.random() < 0.6) gain('stone');
    if (Math.random() < 0.1) { gain('gem'); sys(c, 'Lấp lánh! Bạn tìm thấy một viên ngọc 💎'); }
    if (Math.random() < 0.15) setTile(T.GRASS, T.ROCK, 180000);
  } else if (t === T.WATER) {
    if (Math.random() < 0.35) {
      if (Math.random() < 0.08) { gain('goldfish'); sys(c, 'Wow! Bạn câu được CÁ VÀNG hiếm! 🐠✨'); }
      else { gain('fish'); sys(c, 'Bạn câu được một con cá! 🐟'); }
    }
    send(c.ws, { t: 'fx', x, y, k: 'splash' });
  } else if (t === T.FLOWER) {
    gain('flower'); setTile(T.GRASS, T.FLOWER, 120000);
  } else if (t === T.MUSHROOM) {
    gain('mushroom'); setTile(T.GRASS, T.MUSHROOM, 100000);
  } else if (t === T.SHELL) {
    gain('shell'); setTile(T.SAND, T.SHELL, 100000);
  } else if (t === T.BUSH) {
    gain('berry', 1 + (Math.random() < 0.4 ? 1 : 0)); send(c.ws, { t: 'fx', x, y, k: 'chop' });
    if (Math.random() < 0.35) setTile(T.GRASS, T.BUSH, 80000);
  } else if (t === T.DOOR) {
    const h = houses.find(h => h.doorX === x && h.doorY === y);
    if (h) enterRoom(c, rooms[h.room]);
  } else if (t === T.FURN) {
    const r = roomAt(x), f = r && r.furn.find(([, fx, fy, fw, fh]) => x >= r.x0 + fx && x < r.x0 + fx + fw && y >= r.y0 + fy && y < r.y0 + fy + fh);
    if (f && f[0] === 'bed' && r.theme === 'motel') {
      if (c.d.gold < INN_PRICE) return sys(c, `Cô Mận: "Ngủ trọ ${vnd(INN_PRICE)} một giấc cháu ạ. Hết tiền thì ngồi tạm sofa nghỉ chân nhé!"`);
      c.d.gold -= INN_PRICE; dirty = true; sendInv(c);
      send(c.ws, { t: 'fx', x, y, k: 'sleep' });
      sys(c, `Bạn trả ${vnd(INN_PRICE)} và ngủ một giấc thật ngon trong chăn ấm... 💤 Tỉnh dậy thấy khoẻ khoắn hẳn! ✨`);
    } else if (f && r.theme === 'cafe' && (f[0] === 'bar' || f[0] === 'backbar' || f[0] === 'menuboard')) {
      send(c.ws, { t: 'cafemenu' });
      if (f[0] === 'bar') sys(c, 'Linh: "Bạn uống gì nè? Menu đây ạ ☕"');
    } else if (f && r.theme === 'cafe' && CAFE_SEATS.has(f[0])) {
      cafeSit(c, f);
    } else if (f) sys(c, FURN_TEXT[f[0]] || 'Một món đồ nội thất xinh xắn.');
  }
}

// Hạ cánh: nếu đang ở trên vật cản (nước, cây, tường...) thì dời tới ô đi được gần nhất
function landFly(c, note) {
  c.fly = false; c.flyReady = Date.now() + LIMIT.flyCooldownMs;
  let bx = c.d.x, by = c.d.y;
  if (!walkableBox(bx, by)) {
    let best = 1e9;
    for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) {
      const tx = Math.floor(c.d.x) + dx + 0.5, ty = Math.floor(c.d.y) + dy + 0.6, d = Math.hypot(tx - c.d.x, ty - c.d.y);
      if (d < best && walkableBox(tx, ty)) { best = d; bx = tx; by = ty; }
    }
    c.d.x = bx; c.d.y = by; c.lastMove = Date.now(); c.moveBudget = LIMIT.moveBurst; dirty = true;
  }
  send(c.ws, { t: 'correct', x: c.d.x, y: c.d.y });
  broadcast({ t: 'fx', k: 'fly', id: c.id, on: 0 });
  if (note) sys(c, note);
}
function teleport(c, x, y) {
  if (c.fly) { c.fly = false; broadcast({ t: 'fx', k: 'fly', id: c.id, on: 0 }); }
  c.d.x = x; c.d.y = y; c.lastMove = Date.now(); c.moveBudget = LIMIT.moveBurst; c.moving = false; c.sit = false; dirty = true;
  send(c.ws, { t: 'tp', x, y });
}
function enterRoom(c, r) {
  teleport(c, r.mat[0] + 0.5, r.mat[1] - 1 + 0.6);
  sys(c, `Bạn bước vào ${r.name}. (Bước lên thảm ở cửa để ra.)`);
  if (r.theme === 'cafe') {
    sys(c, '☕ Gọi món: nhấn E ở quầy bar.');
    if (!c.d.cafeVisited) { c.d.cafeVisited = true; dirty = true; setTimeout(() => { if (online.get(c.id) === c) phonePush(c, 'a', 'Em thấy bạn tới quán rồi nè! 🥰 Em đứng sau quầy bar, ghé chào em một tiếng nha. Lần đầu tới thì thử cà phê muối nhé, món ruột của quán đó.'); }, 1500); }
  }
}

// ---------------- Sổ bán hàng & báo cáo cho quản trị viên ----------------
// Mỗi đơn gọi món được ghi một dòng vào bảng sales (SQLite; không có SQLite thì giữ trong RAM + data/sales.json).
// Giá ghi theo nghìn đồng như trên menu (price_k), nên báo cáo ra đúng tiền thật của menu, không phải "vàng" trong game.
// Cột source cho biết đơn từ đâu: 'game' = khách gọi trong game. Sau này nối máy bán hàng thật của quán thì ghi thêm source khác
// (xem docs/ke-hoach-moc-nhien.md); báo cáo tách riêng từng nguồn để không lẫn số thật với số trong game.
const REPORT_TZ_MIN = Number.isFinite(Number(process.env.REPORT_TZ_MIN)) ? Number(process.env.REPORT_TZ_MIN) : 420; // giờ Việt Nam (UTC+7)
const SALES_FILE = path.join(DATA_DIR, 'sales.json');
let salesMem = [];
try {
  if (db) db.exec(`CREATE TABLE IF NOT EXISTS sales (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, source TEXT NOT NULL, item TEXT NOT NULL, cat TEXT,
    price_k INTEGER NOT NULL, fee_k INTEGER NOT NULL DEFAULT 0, delivery INTEGER NOT NULL DEFAULT 0, buyer TEXT); CREATE INDEX IF NOT EXISTS sales_at ON sales (at);`);
  else if (fs.existsSync(SALES_FILE)) salesMem = (parseJSON(fs.readFileSync(SALES_FILE, 'utf8')) || []).filter(s => s && Number.isFinite(s.at)).slice(-20000);
} catch (e) { console.warn('Không mở được sổ bán hàng:', e && e.message); }
const SALES_INSERT = db && db.prepare('INSERT INTO sales (at, source, item, cat, price_k, fee_k, delivery, buyer) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
let salesFileT = 0;
function recordSale(s) {
  try {
    if (SALES_INSERT) SALES_INSERT.run(s.at, s.source, s.item, s.cat || null, s.price_k | 0, s.fee_k | 0, s.delivery ? 1 : 0, s.buyer || null);
    else {
      salesMem.push(s); if (salesMem.length > 20000) salesMem.shift();
      clearTimeout(salesFileT); // gom nhiều đơn rồi mới ghi file một lần
      salesFileT = setTimeout(() => { try { if (fs.renameSync) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(SALES_FILE + '.tmp', JSON.stringify(salesMem)); fs.renameSync(SALES_FILE + '.tmp', SALES_FILE); } } catch (e) { console.error('Lưu sổ bán hàng thất bại', e); } }, 2000);
    }
  } catch (e) { console.error('Ghi đơn thất bại', e); }
  for (const o of online.values()) if (o.admin && o.ws.readyState === 1) send(o.ws, { t: 'reportTick' }); // điện thoại admin đang mở báo cáo thì tự làm mới
}
const dayStart = t => { const off = REPORT_TZ_MIN * 60000; return Math.floor((t + off) / 86400000) * 86400000 - off; }; // 0h theo giờ địa phương
// ---------------- Nhiệm vụ hằng ngày: 3 việc mỗi ngày (giống nhau với mọi người), đổi lúc 0h giờ Việt Nam ----------------
const QUESTS = [
  { id: 'wood', icon: '🪵', title: 'Chặt 5 khúc gỗ', goal: 5, on: 'item:wood' },
  { id: 'fish', icon: '🐟', title: 'Câu được 2 con cá', goal: 2, on: 'item:fish' },
  { id: 'stone', icon: '🪨', title: 'Đập 4 viên đá', goal: 4, on: 'item:stone' },
  { id: 'flower', icon: '🌸', title: 'Hái 3 bông hoa', goal: 3, on: 'item:flower' },
  { id: 'berry', icon: '🍓', title: 'Hái 4 quả dâu rừng', goal: 4, on: 'item:berry' },
  { id: 'sell', icon: '🧺', title: 'Bán 6 món cho Bà Tư', goal: 6, on: 'sell' },
  { id: 'cafe', icon: '☕', title: 'Gọi 1 đồ uống ở Cafe 448', goal: 1, on: 'cafe' },
  { id: 'drink', icon: '😋', title: 'Uống 1 ly trong túi đồ', goal: 1, on: 'drink' },
  { id: 'harvest', icon: '🌾', title: 'Thu hoạch 1 ô ruộng', goal: 1, on: 'harvest' },
];
const QUEST_REWARD = 2, QUEST_BONUS = 3; // vàng mỗi nhiệm vụ (20.000₫), thưởng thêm khi xong cả 3
function questsToday(now = Date.now()) {
  const day = dayStart(now), out = [], pool = QUESTS.slice();
  let seed = Math.floor(day / 86400000) * 2654435761 >>> 0;
  while (out.length < 3) { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 12345) >>> 0; out.push(pool.splice(seed % pool.length, 1)[0]); }
  return { day, list: out };
}
function questState(c) {
  const t = questsToday();
  if (!c.d.quests || c.d.quests.day !== t.day) { c.d.quests = { day: t.day, prog: {}, bonus: false }; dirty = true; }
  return { t, q: c.d.quests };
}
function sendQuests(c) {
  const { t, q } = questState(c);
  send(c.ws, { t: 'quests', day: t.day, reward: QUEST_REWARD, bonus: QUEST_BONUS, got: !!q.bonus, list: t.list.map(x => ({ id: x.id, icon: x.icon, title: x.title, goal: x.goal, n: Math.min(x.goal, q.prog[x.id] | 0) })) });
}
function questEvent(c, ev, n = 1) {
  const { t, q } = questState(c); let changed = false;
  for (const x of t.list) {
    if (x.on !== ev) continue;
    const before = q.prog[x.id] | 0; if (before >= x.goal) continue;
    q.prog[x.id] = Math.min(x.goal, before + n); changed = true;
    if (q.prog[x.id] >= x.goal) { c.d.gold += QUEST_REWARD; sendInv(c); sys(c, `📋 Xong nhiệm vụ "${x.title}" · +${vnd(QUEST_REWARD)}`); send(c.ws, { t: 'fx', x: Math.floor(c.d.x), y: Math.floor(c.d.y - 0.5), k: 'pop', i: '📋' }); }
  }
  if (changed && !q.bonus && t.list.every(x => (q.prog[x.id] | 0) >= x.goal)) { q.bonus = true; c.d.gold += QUEST_BONUS; sendInv(c); sys(c, `🎉 Xong cả 3 nhiệm vụ hôm nay · thưởng thêm ${vnd(QUEST_BONUS)}!`); }
  if (changed) { dirty = true; sendQuests(c); }
}
function salesReport(now = Date.now()) {
  const today = dayStart(now), from = today - 6 * 86400000;
  const rows = SALES_INSERT ? db.prepare('SELECT at, source, item, cat, price_k, fee_k, delivery FROM sales WHERE at >= ? ORDER BY at').all(from) : salesMem.filter(s => s.at >= from);
  const days = Array.from({ length: 7 }, (_, i) => { const t = from + i * 86400000, d = new Date(t + REPORT_TZ_MIN * 60000); return { day: `${d.getUTCDate()}/${d.getUTCMonth() + 1}`, orders: 0, revenue: 0 }; });
  const tday = { orders: 0, revenue: 0, fees: 0, delivery: 0 }, top = new Map(), cats = new Map(), hours = new Array(24).fill(0), sources = new Map();
  for (const r of rows) {
    const k = Math.min(6, Math.max(0, Math.floor((r.at - from) / 86400000))), money = (r.price_k + r.fee_k) * 1000;
    days[k].orders++; days[k].revenue += money;
    cats.set(r.cat || 'Khác', (cats.get(r.cat || 'Khác') || 0) + money);
    sources.set(r.source, (sources.get(r.source) || 0) + 1);
    if (r.at >= today) {
      tday.orders++; tday.revenue += money; tday.fees += r.fee_k * 1000; if (r.delivery) tday.delivery++;
      const t = top.get(r.item) || { item: r.item, qty: 0, revenue: 0 }; t.qty++; t.revenue += r.price_k * 1000; top.set(r.item, t);
      hours[new Date(r.at + REPORT_TZ_MIN * 60000).getUTCHours()]++;
    }
  }
  const peak = hours.reduce((b, n, h) => (n > hours[b] ? h : b), 0);
  const acc = [...accounts.values()], seenToday = Object.values(saves).filter(d => (d.lastSeen || 0) >= today).length;
  return {
    at: now, tz: REPORT_TZ_MIN, sources: Object.fromEntries(sources), live: SALES_INSERT ? 'sqlite' : 'memory', pos: posReport(),
    today: { ...tday, avg: tday.orders ? Math.round(tday.revenue / tday.orders) : 0, peak: tday.orders ? peak : null },
    yesterday: days[5].revenue, week: days, top: [...top.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 5),
    cats: [...cats.entries()].map(([name, revenue]) => ({ name, revenue })).sort((a, b) => b.revenue - a.revenue).slice(0, 6),
    work: {
      online: online.size, players: Object.keys(saves).length, accounts: acc.length,
      newAccounts: acc.filter(a => (a.created || 0) >= today).length, visitorsToday: seenToday, builder: builderStatus(),
    },
  };
}
function notifyAdmins(text) { for (const o of online.values()) if (o.admin) phonePush(o, 'r', text); }

// ---------------- Dữ liệu thật của quán Mộc Nhiên: đọc MySQL theo migration 002 (CHỈ ĐỌC) ----------------
// Bật bằng biến môi trường POS_MYSQL_URL=mysql://user:matkhau@host:3306/tendb (dùng tài khoản chỉ có quyền SELECT).
// POS_MYSQL_SSL=1 để bắt buộc kết nối mã hoá. Không đặt thì phần này tắt hẳn, báo cáo chỉ có số trong game.
// Doanh thu tính trên đơn đã hoàn tất (orders.status = 'completed'), theo cột total (VND), mốc ngày theo REPORT_TZ_MIN.
const POS_URL = process.env.POS_MYSQL_URL || '';
const pos = { on: !!POS_URL, ok: false, error: null, at: 0, data: null, busy: false, low: null };
let posPool = null;
function posConnect() {
  if (posPool) return posPool;
  const mysql = require('mysql2/promise');
  posPool = mysql.createPool({ uri: POS_URL, connectionLimit: 2, dateStrings: true, supportBigNumbers: true, bigNumberStrings: false, connectTimeout: 8000,
    ssl: process.env.POS_MYSQL_SSL === '1' ? { rejectUnauthorized: true } : undefined });
  posPool.pool.on('connection', conn => { conn.query("SET time_zone = '+00:00'"); conn.query('SET SESSION TRANSACTION READ ONLY'); }); // giờ UTC như migration, và không thể ghi
  return posPool;
}
const utcStr = t => new Date(t).toISOString().slice(0, 19).replace('T', ' ');
async function posPoll() {
  if (!pos.on || pos.busy) return;
  pos.busy = true;
  try {
    const q = async (sql, args) => (await posConnect().query(sql, args))[0];
    const now = Date.now(), today = dayStart(now), from = today - 6 * 86400000, T = utcStr(today), F = utcStr(from), n = v => Number(v) || 0;
    const [daily, bySrc, top, cats, open, cancelled, pays, low, cost] = await Promise.all([
      q("SELECT FLOOR((UNIX_TIMESTAMP(created_at) - ?) / 86400) AS d, COUNT(*) AS n, SUM(total) AS rev FROM orders WHERE status = 'completed' AND created_at >= ? GROUP BY d", [from / 1000, F]),
      q("SELECT source, COUNT(*) AS n, SUM(total) AS rev FROM orders WHERE status = 'completed' AND created_at >= ? GROUP BY source", [T]),
      q(`SELECT oi.item_name AS item, SUM(oi.quantity) AS qty, SUM(oi.quantity * (oi.unit_price + oi.options_total)) AS rev FROM orders o JOIN order_items oi ON oi.order_id = o.id
         WHERE o.status = 'completed' AND o.created_at >= ? GROUP BY oi.menu_item_id, oi.item_name ORDER BY qty DESC, rev DESC LIMIT 5`, [T]),
      q(`SELECT COALESCE(c.name, mi.category, 'Khác') AS name, SUM(oi.quantity * (oi.unit_price + oi.options_total)) AS rev FROM orders o JOIN order_items oi ON oi.order_id = o.id
         LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id LEFT JOIN menu_categories c ON c.slug = mi.category
         WHERE o.status = 'completed' AND o.created_at >= ? GROUP BY name ORDER BY rev DESC LIMIT 6`, [F]),
      q("SELECT status, COUNT(*) AS n FROM orders WHERE status IN ('awaiting_payment', 'pending', 'preparing', 'ready') AND created_at >= ? GROUP BY status", [utcStr(now - 86400000)]),
      q("SELECT COUNT(*) AS n FROM orders WHERE status = 'cancelled' AND created_at >= ?", [T]),
      q("SELECT method, SUM(amount) AS amt FROM payments WHERE status = 'paid' AND paid_at >= ? GROUP BY method", [T]),
      q('SELECT name, unit, stock_quantity AS qty, reorder_level AS lvl FROM ingredients WHERE is_active = TRUE AND is_low_stock = TRUE ORDER BY stock_quantity / NULLIF(reorder_level, 0) LIMIT 10'),
      q("SELECT SUM(cost_total) AS cost, COUNT(cost_total) AS n, SUM(total) AS rev FROM orders WHERE status = 'completed' AND created_at >= ?", [T]),
    ]);
    const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(from + i * 86400000 + REPORT_TZ_MIN * 60000); return { day: `${d.getUTCDate()}/${d.getUTCMonth() + 1}`, orders: 0, revenue: 0 }; });
    for (const r of daily) { const i = n(r.d); if (i >= 0 && i < 7) { week[i].orders = n(r.n); week[i].revenue = n(r.rev); } }
    const t = week[6];
    pos.data = {
      today: { orders: t.orders, revenue: t.revenue, avg: t.orders ? Math.round(t.revenue / t.orders) : 0, cancelled: n(cancelled[0] && cancelled[0].n) },
      yesterday: week[5].revenue, week,
      top: top.map(r => ({ item: String(r.item), qty: n(r.qty), revenue: n(r.rev) })),
      cats: cats.map(r => ({ name: String(r.name), revenue: n(r.rev) })),
      sources: bySrc.map(r => ({ source: String(r.source), orders: n(r.n), revenue: n(r.rev) })),
      open: Object.fromEntries(open.map(r => [String(r.status), n(r.n)])),
      payments: pays.map(r => ({ method: String(r.method), amount: n(r.amt) })),
      low: low.map(r => ({ name: String(r.name), unit: String(r.unit), qty: n(r.qty), lvl: n(r.lvl) })),
      margin: cost[0] && n(cost[0].n) ? { cost: n(cost[0].cost), revenue: n(cost[0].rev), orders: n(cost[0].n) } : null,
    };
    // nguyên liệu vừa xuống dưới mức đặt lại: nhắn vào điện thoại admin (lần đầu đọc thì chỉ ghi nhận, không nhắn)
    const lowNow = new Set(pos.data.low.map(l => l.name));
    if (pos.low) { const fresh = [...lowNow].filter(x => !pos.low.has(x)); if (fresh.length) notifyAdmins(`⚠️ Kho Mộc Nhiên sắp hết: ${fresh.join(', ')}. Mở Báo cáo để xem chi tiết.`); }
    pos.low = lowNow;
    pos.ok = true; pos.error = null; pos.at = now;
  } catch (e) {
    pos.ok = false; pos.error = (e && (e.code || e.errno)) ? String(e.code || e.errno) : 'lỗi kết nối'; // chỉ giữ mã lỗi, không lộ địa chỉ / mật khẩu
    console.warn('Không đọc được dữ liệu quán (POS_MYSQL_URL):', pos.error);
  } finally { pos.busy = false; }
}
if (pos.on) { setTimeout(posPoll, 1500); setInterval(posPoll, 60000); }
function posReport() {
  if (!pos.on) return null;
  if (Date.now() - pos.at > 30000) posPoll(); // admin vừa mở: làm mới nền, lần sau có số mới
  return { ok: pos.ok, error: pos.error, at: pos.at, data: pos.data };
}

// ---------------- Cafe 448: gọi món ----------------
function placeOrder(c, it, delivery) {
  const [name, k] = it, fee = GAME.phoneFee, cost = k + (delivery ? fee * 10 : 0); // nghìn đồng
  if (!GAME.cafeOpen) { if (delivery) phonePush(c, 'a', CAFE_CLOSED_MSG); else sys(c, 'Linh: "' + CAFE_CLOSED_MSG + '"'); return false; }
  if (balK(c) < cost) {
    const msg = `Ơ, ${name} giá ${vndK(cost)}${delivery ? ' (gồm phí giao)' : ''} mà bạn chỉ còn ${vndK(balK(c))} thôi. Bán bớt đồ cho Bà Tư rồi quay lại nha!`;
    if (delivery) phonePush(c, 'a', msg); else sys(c, 'Linh: "' + msg + '"');
    return false;
  }
  payK(c, cost); c.d.drinks = (c.d.drinks | 0) + 1; dirty = true; sendInv(c); questEvent(c, 'cafe');
  const cat = CAFE.menu.find(m => m.items.includes(it));
  recordSale({ at: Date.now(), source: 'game', item: name, cat: cat ? cat.title : null, price_k: k, fee_k: delivery ? fee * 10 : 0, delivery, buyer: c.d.name });
  send(c.ws, { t: 'fx', x: Math.floor(c.d.x), y: Math.floor(c.d.y - 0.5), k: 'pop', i: '☕' });
  if (delivery) {
    phonePush(c, 'a', `Đã đặt 1 ${name} (${vndK(k)} + ${vnd(fee)} phí giao). Shipper đang chạy tới chỗ bạn... 🛵`);
    setTimeout(() => { if (online.get(c.id) === c) { phonePush(c, 'a', `Ting ting! ${name} đã giao tới tay bạn rồi nè ☕ Chúc bạn ngon miệng!`); sys(c, `🛵 Shipper của Cafe 448 giao tới 1 ${name}. Bạn nhâm nhi một ngụm... thơm quá!`); } }, 3500);
  } else {
    sys(c, `☕ Linh pha cho bạn 1 ${name} (${k}k → ${vnd(cost)}). Bạn ngồi xuống nhâm nhi... ${it[2]}. Ngon tuyệt!`);
    broadcastNear(c, `${c.d.name} gọi 1 ${name} ở Cafe 448.`);
  }
  return true;
}
// ---------------- Cafe 448: gọi món tại quán ----------------
// Quy trình: chọn món vào giỏ -> thanh toán ở quầy -> Linh pha chế -> khách chọn chỗ ngồi -> Tú mang ra tận chỗ -> món nằm trong túi đồ.
const CAFE_SEATS = new Set(['bench', 'rtable', 'banq', 'stable', 'chair', 'ltable', 'ledge', 'csofa', 'sofa']);
const CAFE_PREP_EXTRA_MS = 2500, CAFE_WAIT_SEAT_MS = 25000; // thời gian pha ly đầu và số ly tối đa nằm trong GAME
let cafeSeq = 0;
const cafeQueue = []; // khách có đồ uống đã pha xong, chờ Tú mang ra
const waiter = () => npcs.find(n => n.waiter);
const orderOut = o => ({ id: o.id, items: o.items.map(x => ({ name: x.name, icon: x.icon, q: x.q })), total: o.total, status: o.status, t0: o.t0, readyAt: o.readyAt, seated: !!o.seat });
const sendOrder = c => send(c.ws, { t: 'cafeorder', o: c.cafeOrder ? orderOut(c.cafeOrder) : null });
function cafeCheckout(c, cart) {
  const linh = msg => sys(c, `Linh: "${msg}"`);
  const o = c.cafeOrder;
  if (!GAME.cafeOpen) return linh(CAFE_CLOSED_MSG);
  if (o && o.status !== 'done') return linh(`Đơn #${o.id} của bạn ${o.status === 'brewing' ? 'em đang pha' : 'Tú đang mang ra'} nè, đợi xíu rồi gọi tiếp nha!`);
  const items = new Map();
  for (const e of cart.slice(0, 12)) {
    if (!Array.isArray(e)) return;
    const [ci, i, q] = e, cat = CAFE.menu[ci], it = Number.isInteger(i) && cat && cat.items[i];
    if (!it || !Number.isInteger(q) || q < 1 || q > GAME.cafeMaxQty) return;
    const key = drinkKey(ci, i), x = items.get(key) || { key, name: it[0], icon: cat.icon, k: it[1], cat: cat.title, q: 0 };
    x.q += q; items.set(key, x);
  }
  const list = [...items.values()], qty = list.reduce((a, x) => a + x.q, 0);
  if (!qty) return;
  if (qty > GAME.cafeMaxQty) return linh(`Một lượt em nhận tối đa ${GAME.cafeMaxQty} ly thôi ạ, bạn bớt lại xíu nha.`);
  const total = list.reduce((a, x) => a + x.k * x.q, 0); // nghìn đồng, đúng giá menu
  if (balK(c) < total) return linh(`Đơn này ${vndK(total)} mà bạn chỉ còn ${vndK(balK(c))} thôi. Bán bớt đồ cho Bà Tư rồi quay lại nha!`);
  const now = Date.now();
  payK(c, total); c.d.drinks = (c.d.drinks | 0) + qty; dirty = true; sendInv(c); questEvent(c, 'cafe');
  for (const x of list) for (let k = 0; k < x.q; k++) recordSale({ at: now, source: 'game', item: x.name, cat: x.cat, price_k: x.k, fee_k: 0, delivery: false, buyer: c.d.name });
  c.cafeOrder = { id: ++cafeSeq, items: list, total, status: 'brewing', t0: now, readyAt: now + GAME.cafePrepSec * 1000 + CAFE_PREP_EXTRA_MS * (qty - 1), seat: null, readySince: 0 };
  sendOrder(c);
  const linhN = waiterLinh(); if (linhN) send(c.ws, { t: 'fx', x: Math.floor(linhN.x), y: Math.floor(linhN.y - 0.5), k: 'pop', i: '☕' });
  linh(`Nhận đơn #${c.cafeOrder.id} · ${vndK(total)}. Bạn chọn chỗ ngồi nha, pha xong Tú mang ra ☕`);
  broadcastNear(c, `${c.d.name} gọi ${qty} ly ở Cafe 448.`);
}
const waiterLinh = () => npcs.find(n => n.cafe);
function cafeSit(c, f) {
  const o = c.cafeOrder, txt = FURN_TEXT[f[0]] || 'Bạn ngồi xuống.';
  if (!o || o.status === 'done') return sys(c, txt + ' (Gọi món ở quầy bar rồi ngồi đây, nhân viên sẽ mang ra tận nơi.)');
  o.seat = { x: c.d.x, y: c.d.y }; sendOrder(c); c.sit = true; send(c.ws, { t: 'sit', on: 1 });
  send(c.ws, { t: 'fx', x: Math.floor(c.d.x), y: Math.floor(c.d.y - 0.5), k: 'pop', i: '🪑' });
  sys(c, o.status === 'brewing' ? '🪑 Bạn ngồi đợi đồ uống.' : '🪑 Bạn ngồi xuống, Tú đang mang ra.');
}
// Đường đi trong phòng (BFS theo ô, được lên xuống bậc thang); trả về các điểm [x, y] (toạ độ chân), có thể gồm {tp: [x, y]} khi đổi tầng
function roomPath(r, sx, sy, goal) {
  const W_ = r.w, H_ = r.h, N = W_ * H_, from = new Int32Array(N).fill(-2);
  const ok = (x, y) => x >= 0 && y >= 0 && x < W_ && y < H_ && (!SOLID.has(r.grid[y * W_ + x]) || r.grid[y * W_ + x] === T.STAIRS);
  const hAt = (x, y) => stairH(r.x0 + x + 0.5, r.y0 + y + 0.5);
  const s0 = [Math.floor(sx - r.x0), Math.floor(sy - 0.15 - r.y0)];
  if (!ok(...s0)) return null;
  const q = [s0[1] * W_ + s0[0]]; from[q[0]] = -1;
  for (let qi = 0; qi < q.length; qi++) {
    const i = q[qi], x = i % W_, y = (i / W_) | 0;
    if (goal(r.x0 + x, r.y0 + y)) { const out = []; for (let k = i; k !== -1; k = from[k]) out.push([r.x0 + k % W_ + 0.5, r.y0 + ((k / W_) | 0) + 0.6]); out.reverse(); out.shift(); return out; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, j = ny * W_ + nx;
      if (!ok(nx, ny) || from[j] !== -2 || Math.abs(hAt(nx, ny) - hAt(x, y)) > 0.75) continue;
      from[j] = i; q.push(j);
    }
  }
  return null;
}
function routeTo(x, y, tx, ty, near) { // near: dừng khi cách (tx, ty) không quá 1 ô
  const ra = roomAt(x), rb = roomAt(tx); if (!ra || !rb) return null;
  const goalAt = (gx, gy) => near ? (X, Y) => Math.max(Math.abs(X - Math.floor(gx)), Math.abs(Y - Math.floor(gy - 0.15))) === 1 : (X, Y) => X === Math.floor(gx) && Y === Math.floor(gy - 0.15);
  if (ra === rb) return roomPath(ra, x, y, goalAt(tx, ty));
  const st = ra.stairs.find(s => s.to === rooms.indexOf(rb)); if (!st) return null;
  const [axis, p0, p1] = st.ramp, e = p0 + (p1 - p0) * 0.9, ex = axis === 'x' ? e : st.x + st.w / 2, ey = axis === 'x' ? st.y + st.h / 2 : e;
  const a = roomPath(ra, x, y, (X, Y) => X === Math.floor(ex) && Y === Math.floor(ey)); if (!a) return null;
  const b = roomPath(rb, st.ax, st.ay, goalAt(tx, ty)); if (!b) return null;
  return [...a, { tp: [st.ax, st.ay] }, ...b];
}
function tickCafe(dt) {
  const now = Date.now(), n = waiter(), cr = cafeRoom();
  for (const c of online.values()) {
    const o = c.cafeOrder; if (!o || o.status === 'done') continue;
    const r = roomAt(c.d.x), inCafe = !!(r && r.theme === 'cafe');
    if (o.status === 'brewing' && now >= o.readyAt) {
      o.status = 'ready'; o.readySince = now; sendOrder(c);
      if (inCafe && !o.seat) sys(c, `Linh: "Đơn #${o.id} xong rồi! Bạn chọn chỗ ngồi nha."`);
    }
    if (o.status === 'ready' && !inCafe) cafeDeliver(c, null, '🥡 Bạn đã rời quán nên Linh gói mang đi giúp bạn.');
    else if (o.status === 'ready' && !cafeQueue.includes(c.id) && (o.seat || now - o.readySince > CAFE_WAIT_SEAT_MS)) cafeQueue.push(c.id);
  }
  if (!n) return;
  // Tú: rảnh thì nhận khách tiếp theo trong hàng đợi
  if (!n.job && !n.route && cafeQueue.length) {
    const c = online.get(cafeQueue.shift());
    if (c && c.cafeOrder && c.cafeOrder.status === 'ready') {
      const route = routeTo(n.x, n.y, c.d.x, c.d.y, true);
      if (route) { n.job = { id: c.id, tx: c.d.x, ty: c.d.y }; n.route = route; c.cafeOrder.status = 'serving'; sendOrder(c); }
      else cafeDeliver(c, n, null); // không tìm được đường: đưa luôn ở quầy
    }
  }
  if (n.job) { // khách đổi chỗ: tính lại đường
    const c = online.get(n.job.id);
    if (!c || !c.cafeOrder || c.cafeOrder.status !== 'serving') { n.job = null; n.route = routeTo(n.x, n.y, n.home[0], n.home[1], false) || []; }
    else if (!roomAt(c.d.x) || roomAt(c.d.x).theme !== 'cafe') { cafeDeliver(c, null, '🥡 Bạn đã rời quán nên Linh gói mang đi giúp bạn.'); n.job = null; n.route = routeTo(n.x, n.y, n.home[0], n.home[1], false) || []; }
    else if (Math.hypot(c.d.x - n.x, c.d.y - n.y) < 1.5 && roomAt(c.d.x) === roomAt(n.x)) { // tới nơi
      n.dir = Math.abs(c.d.x - n.x) > Math.abs(c.d.y - n.y) ? (c.d.x > n.x ? 'right' : 'left') : (c.d.y > n.y ? 'down' : 'up');
      cafeDeliver(c, n, null); n.job = null; n.wait = 1.2; n.route = null;
    } else if (Math.hypot(c.d.x - n.job.tx, c.d.y - n.job.ty) > 1.5) { n.job.tx = c.d.x; n.job.ty = c.d.y; n.route = routeTo(n.x, n.y, c.d.x, c.d.y, true) || n.route; }
  }
  if (n.wait > 0) { n.wait -= dt; n.moving = false; if (n.wait <= 0 && !n.job && !n.route) n.route = routeTo(n.x, n.y, n.home[0], n.home[1], false) || []; return; }
  if (!n.route) { n.moving = false; return; }
  let step = 2.4 * dt;
  while (step > 0 && n.route.length) {
    const p = n.route[0];
    if (p.tp) { n.x = p.tp[0]; n.y = p.tp[1]; n.route.shift(); continue; }
    const dx = p[0] - n.x, dy = p[1] - n.y, d = Math.hypot(dx, dy);
    if (d <= step) { n.x = p[0]; n.y = p[1]; n.route.shift(); step -= d; } else { n.x += dx / d * step; n.y += dy / d * step; step = 0; }
    if (d > 1e-3) n.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  }
  n.moving = n.route.length > 0;
  if (!n.route.length) { n.route = null; if (!n.job && roomAt(n.x) === cr) { n.dir = 'down'; } }
}
function cafeDeliver(c, n, note) {
  const o = c.cafeOrder; if (!o || o.status === 'done') return;
  for (const x of o.items) c.d.inv[x.key] = (c.d.inv[x.key] || 0) + x.q;
  o.status = 'done'; dirty = true; sendInv(c); sendOrder(c);
  const i = cafeQueue.indexOf(c.id); if (i >= 0) cafeQueue.splice(i, 1);
  send(c.ws, { t: 'fx', x: Math.floor(c.d.x), y: Math.floor(c.d.y - 0.5), k: 'pop', i: o.items[0].icon });
  const what = o.items.map(x => `${x.q} ${x.name}`).join(', ');
  if (n) { const text = `Đồ uống của bạn đây ạ: ${what}. Chúc bạn ngon miệng! ☕`; sendNear(c, 10, { t: 'chat', k: 'say', from: n.id, name: n.name, text }); }
  sys(c, `${note ? note + ' ' : ''}🎒 Đã nhận ${what} · mở Túi đồ để uống.`);
}
function broadcastNear(c, text) { // báo cho người đứng gần (trừ chính mình)
  const msg = JSON.stringify({ t: 'chat', k: 'sys', text });
  for (const o of online.values()) if (o !== c && Math.hypot(o.d.x - c.d.x, o.d.y - c.d.y) <= 14 && o.ws.readyState === 1) o.ws.send(msg);
}

// ---------------- Điện thoại: tin nhắn với trợ lý Linh ----------------
const PHONE_MAX = 60;
function phonePush(c, f, text) {
  const msg = { f, t: text, at: Date.now() };
  if (!Array.isArray(c.d.phone)) c.d.phone = [];
  c.d.phone.push(msg);
  while (c.d.phone.length > PHONE_MAX) c.d.phone.shift();
  dirty = true;
  send(c.ws, { t: 'sms', m: msg });
}
// ---------------- Số điện thoại trong game: mỗi nhân vật một số riêng, gắn cố định với ID (token) nhân vật ----------------
// Dạng 0448xxxxxx, tính từ token nên ổn định; trùng thì dò số kế tiếp. Người chơi nhắn tin cho nhau bằng số này.
const PHONE_RE = /^0448\d{6}$/;
const phoneIndex = new Map(); // số -> token
function assignPhone(d) {
  if (!d || typeof d.token !== 'string') return '';
  if (typeof d.phoneNo === 'string' && PHONE_RE.test(d.phoneNo) && (!phoneIndex.has(d.phoneNo) || phoneIndex.get(d.phoneNo) === d.token)) { phoneIndex.set(d.phoneNo, d.token); return d.phoneNo; }
  let h = 2166136261; for (const ch of 'phone:' + d.token) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  let no = '';
  for (let k = 0; k < 1000000; k++) { no = '0448' + String((h + k * 7919) % 1000000).padStart(6, '0'); if (!phoneIndex.has(no)) break; }
  d.phoneNo = no; phoneIndex.set(no, d.token); dirty = true; dirtyTokens.add(d.token);
  return no;
}
for (const d of Object.values(saves)) if (d && typeof d.phoneNo === 'string' && PHONE_RE.test(d.phoneNo) && !phoneIndex.has(d.phoneNo)) phoneIndex.set(d.phoneNo, d.token); // giữ số cũ trước
for (const d of Object.values(saves)) assignPhone(d);
// Tin nhắn giữa người chơi: d.dm = { số bên kia: { n: tên, l: [{ f: 'm' (mình gửi) | 'o' (người kia), t, at }] } }
const DM_MAX = 40, DM_THREADS = 30;
const dmLast = th => (th && th.l && th.l.length ? th.l[th.l.length - 1].at : 0);
function dmPush(d, peer, name, f, text, at) {
  if (!d.dm || typeof d.dm !== 'object' || Array.isArray(d.dm)) d.dm = {};
  const th = own(d.dm, peer) && d.dm[peer] && Array.isArray(d.dm[peer].l) ? d.dm[peer] : (d.dm[peer] = { n: name, l: [] });
  th.n = String(name || '').slice(0, 20); th.l.push({ f, t: text, at });
  while (th.l.length > DM_MAX) th.l.shift();
  const keys = Object.keys(d.dm);
  if (keys.length > DM_THREADS) { keys.sort((a, b) => dmLast(d.dm[a]) - dmLast(d.dm[b])); for (const k of keys.slice(0, keys.length - DM_THREADS)) delete d.dm[k]; }
}
const dmOut = d => (d.dm && typeof d.dm === 'object' ? Object.entries(d.dm).filter(([k, th]) => PHONE_RE.test(k) && th && Array.isArray(th.l))
  .map(([no, th]) => ({ no, n: th.n || '', l: th.l.filter(x => x && typeof x.t === 'string').slice(-DM_MAX) })).sort((a, b) => dmLast(b) - dmLast(a)) : []);
const fold = s => s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();
const pick = a => a[Math.floor(Math.random() * a.length)];
function gameHour() { return ((((Date.now() - START) / DAY_MS) + 0.3) % 1) * 24; }
function compass(dx, dy) {
  const a = Math.atan2(dy, dx) * 180 / Math.PI; // 0 = đông, 90 = nam (y tăng xuống dưới)
  const names = ['đông', 'đông nam', 'nam', 'tây nam', 'tây', 'tây bắc', 'bắc', 'đông bắc'];
  return names[(Math.round(a / 45) + 8) % 8];
}
function findMenuItem(q) {
  let best = null;
  for (let ci = 0; ci < CAFE.menu.length; ci++) CAFE.menu[ci].items.forEach((it, i) => {
    const n = fold(it[0]).replace(/\(.*?\)/g, '').trim();
    if (n && q.includes(n) && (!best || n.length > best.len)) best = { it, ci, i, len: n.length };
  });
  return best;
}
// "Bộ não" của Linh: nhận diện từ khoá (không dấu) rồi trả lời theo tình trạng thật trong game
function assistantReply(c, raw) {
  const q = fold(raw), padded = ' ' + q.replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const has = (...w) => w.some(x => padded.includes(' ' + x + ' ')); // so khớp nguyên từ / cụm từ
  const r = roomAt(c.d.x), h = cafeHouse(), name = c.d.name;
  const item = findMenuItem(q);
  if (item && has('dat', 'goi', 'order', 'mua', 'ship', 'giao', 'cho minh', 'cho toi', 'cho anh', 'cho chi', 'cho em', 'lay')) {
    const inCafe = !!(r && r.theme === 'cafe');
    if (inCafe) return `Bạn đang ở quán mà! Ra quầy bar nhấn E gọi ${item.it[0]} cho nóng hổi nha, khỏi tốn phí ship 😄`;
    if (Date.now() - (c.lastOrder || 0) < 800) return 'Từ từ thôi, shipper chạy không kịp á 😅';
    c.lastOrder = Date.now();
    placeOrder(c, item.it, true);
    return pick(['Em ghi nhận đơn rồi nha ✍️', 'Ok bạn ơi, để em báo quầy pha liền!', 'Đơn của bạn em ưu tiên số một luôn 💨']);
  }
  if (item) return `${item.it[0]} — ${item.it[1]}k (${vndK(item.it[1])}): ${item.it[2]}. Muốn em đặt giao tận nơi thì nhắn "đặt ${item.it[0].toLowerCase()}" nhé!`;
  if (has('xin chao', 'chao', 'hello', 'hi', 'alo', 'hey')) {
    const hr = gameHour();
    return `${hr < 11 ? 'Chào buổi sáng' : hr < 14 ? 'Chào buổi trưa' : hr < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'} ${name}! Hôm nay em giúp gì được cho bạn nè? 😊`;
  }
  if (has('cam on', 'thank', 'tks', 'thanks')) return pick(['Dạ không có gì ạ, việc của em mà 🥰', 'Có gì cứ nhắn em nha!', 'Hihi, phục vụ bạn là niềm vui của em ☕']);
  if (has('may gio', 'gio roi', 'thoi gian', 'gio may')) {
    const hr = gameHour(), hh = Math.floor(hr), mm = Math.floor((hr % 1) * 60);
    return `Bây giờ là ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} trên đảo ${hr >= 6 && hr < 18 ? '☀️' : '🌙'}. ${hr >= 7 && hr < 22.5 ? 'Quán đang mở cửa (7:00 – 22:30) nha!' : 'Giờ này quán đóng rồi, nhưng bạn ghé thì em vẫn mở cửa cho vào ngồi 😉'}`;
  }
  if (has('troi', 'thoi tiet', 'mua roi', 'nang')) { const hr = gameHour(); return hr >= 6 && hr < 18 ? 'Trời đang nắng đẹp, gió biển mát rượi. Hợp làm ly trà đào cam sả lắm đó 🍑' : 'Trời tối rồi, đèn đường đã bật. Đi đêm nhớ đừng ra quá xa thị trấn nha 🌙'; }
  if (has('menu', 'thuc don', 'uong gi', 'mon gi', 'goi y', 'ngon', 'khat', 'best', 'signature')) {
    const cat = pick(CAFE.menu), it = pick(cat.items);
    return `Menu có ${CAFE.menu.length} nhóm: ${CAFE.menu.map(m => m.title).join(', ')}. Hôm nay em gợi ý ${it[0]} (${it[1]}k): ${it[2]}. Ở quán thì nhấn E vào bảng menu, còn ở xa thì nhắn "đặt ${it[0].toLowerCase()}" nha!`;
  }
  if (has('toi dang o dau', 'minh dang o dau', 'vi tri')) return r ? `Bạn đang ở trong ${r.name}.` : `Bạn đang ở toạ độ X ${c.d.x.toFixed(0)}, Y ${c.d.y.toFixed(0)} — cách Cafe 448 khoảng ${Math.round(Math.hypot(h.doorX - c.d.x, h.doorY - c.d.y))} m về hướng ${compass(h.doorX - c.d.x, h.doorY - c.d.y)}.`;
  if (has('quan', 'cafe', 'ca phe', 'cafe 448', '448', 'duong', 'o dau', 'chi duong', 'di sao')) {
    if (r && r.theme === 'cafe') return r.floor === 2 ? 'Bạn đang ở tầng 2 Cafe 448: sofa, bàn nhóm và ban công nhìn ra phố. Em ở quầy bar tầng 1 nha, cầu thang ở trong cùng bên trái 👋' : 'Bạn đang ở Cafe 448 rồi đó! Em đứng sau quầy bar bên phải nè, tầng 2 có sofa và ban công 👋';
    if (r) return `Bạn đang ở trong ${r.name}. Ra ngoài trước (bước lên thảm ở cửa), rồi em chỉ đường tới quán cho!`;
    const dx = h.doorX + 0.5 - c.d.x, dy = h.doorY + 1.5 - c.d.y, d = Math.round(Math.hypot(dx, dy));
    if (d < 3) return 'Bạn đứng ngay trước cửa quán rồi! Nhấn E (hoặc nút E trên điện thoại) để vào nha ☕';
    return `Cafe 448 ở phía tây bắc quảng trường, mái nâu có mái hiên sọc kem. Từ chỗ bạn đi về hướng ${compass(dx, dy)} khoảng ${d} m là tới. Đến cửa thì nhấn E để vào nhé!`;
  }
  if (has('tien', 'vang', 'tui', 'do dac', 'hanh trang', 'kho')) {
    const list = Object.entries(c.d.inv || {}).filter(([, v]) => v > 0).map(([k, v]) => `${ITEMS[k] ? ITEMS[k].icon : '📦'}×${v}`).join(' ');
    return `Bạn đang có ${vndK(balK(c))}. Trong túi: ${list || 'trống trơn'}. ${c.d.gold < 3 ? 'Hơi cạn rồi, chặt gỗ hay câu cá bán cho Bà Tư kiếm thêm nha!' : 'Đủ mời em một ly cà phê rồi đó 😆'}`;
  }
  if (has('ca', 'cau ca', 'cau', 'fish')) return 'Câu cá: đứng sát mép nước, quay mặt ra nước rồi nhấn E. Hên thì dính cá vàng 🐠 bán 400.000₫ lận!';
  if (has('go', 'cay', 'chat cay')) return 'Rừng phía bắc nhiều cây lắm. Đứng sát cây nhấn E để chặt, thỉnh thoảng còn rơi táo 🍎';
  if (has('da', 'ngoc', 'dap da')) return 'Núi đá có ở rìa đảo. Đập đá có khi ra ngọc 💎 bán được 250.000₫!';
  if (has('mu', 'non', 'thoi trang')) return 'Mũ nón thì ghé Bà Tư ở quảng trường nha. Tai mèo với nơ hồng đang hot lắm 🎀';
  if (has('ngu', 'met', 'nghi')) return 'Mệt thì ghé Nhà nghỉ Ven Đường của cô Mận, 20.000₫ một giấc thôi. Hoặc qua quán em ngồi sofa nghe nhạc cũng được 😌';
  if (has('ai online', 'nguoi choi', 'ban be', 'online')) return `Đang có ${online.size} người trên đảo (tính cả bạn). Ra quảng trường là gặp ngay!`;
  if (has('ten gi', 'la ai', 'em la', 'ban la')) return 'Em là Linh, trợ lý riêng của bạn kiêm quản lý Cafe 448. Bạn tuyển em hôm nay đó, nhớ chưa 😄';
  if (has('giup', 'help', 'lam duoc gi', 'huong dan')) return 'Em có thể: chỉ đường tới quán ("quán ở đâu"), gợi ý đồ uống ("menu"), đặt món giao tận nơi ("đặt bạc xỉu"), xem giờ ("mấy giờ"), kiểm tra túi đồ ("tiền của tôi") và mách mẹo kiếm vàng (câu cá, chặt gỗ, đập đá) 💁‍♀️';
  return pick([
    'Em chưa hiểu lắm 😅 Bạn thử hỏi "menu", "quán ở đâu", "mấy giờ rồi" hoặc "đặt cà phê nâu" nha!',
    'Hihi, để em ghi lại đã. Còn gì cần em làm không? Gõ "giúp" để xem em làm được những gì nhé.',
    'Dạ em nghe nè! Nếu bạn muốn uống gì thì nhắn tên món, em đặt liền 🛵',
  ]);
}

function handleChat(c, text) {
  const now = Date.now();
  if (!text || now - c.lastChat < 400) return;
  c.lastChat = now;
  const base = { from: c.id, name: c.d.name };
  if (text[0] !== '/') return sendNear(c, 14, { t: 'chat', k: 'say', ...base, text });
  const sp = text.indexOf(' ');
  const cmd = (sp < 0 ? text : text.slice(0, sp)).toLowerCase();
  const rest = sp < 0 ? '' : text.slice(sp + 1).trim();
  switch (cmd) {
    case '/me': if (rest) sendNear(c, 14, { t: 'chat', k: 'me', ...base, text: rest }); break;
    case '/s': case '/shout': if (rest) sendNear(c, 45, { t: 'chat', k: 'shout', ...base, text: rest }); break;
    case '/n': case '/whisper': if (rest) sendNear(c, 3, { t: 'chat', k: 'whisper', ...base, text: rest }); break;
    case '/ooc': case '/g':
      if (!rest) break;
      if (now - c.lastOoc < LIMIT.oocCooldownMs) return sys(c, 'Chat toàn server: hãy đợi vài giây giữa các tin.');
      c.lastOoc = now;
      broadcast({ t: 'chat', k: 'ooc', ...base, text: rest }); break;
    case '/roll': {
      const max = Math.min(1000, Math.max(2, parseInt(rest) || 20));
      sendNear(c, 14, { t: 'chat', k: 'roll', ...base, text: `tung xúc xắc d${max}: ${1 + Math.floor(Math.random() * max)}` });
      break;
    }
    case '/status':
      c.d.status = clean(rest, 60); dirty = true;
      broadcast({ t: 'pinfo', p: publicInfo(c) });
      sys(c, 'Đã cập nhật trạng thái.');
      break;
    case '/pm': case '/w': {
      const s2 = rest.indexOf(' ');
      const target = s2 < 0 ? rest : rest.slice(0, s2), msg = s2 < 0 ? '' : rest.slice(s2 + 1);
      const o = [...online.values()].find(o => o.d.name.toLowerCase() === target.toLowerCase());
      if (!o || !msg) return sys(c, 'Cú pháp: /pm <tên> <tin nhắn> (người chơi phải đang online)');
      send(o.ws, { t: 'chat', k: 'pm', ...base, text: msg });
      send(c.ws, { t: 'chat', k: 'pm', ...base, name: `→ ${o.d.name}`, text: msg });
      break;
    }
    case '/doimatkhau': case '/doimk': case '/passwd': { // đổi mật khẩu tài khoản: /doimatkhau <mật khẩu cũ> <mật khẩu mới>
      // Lệnh này không bao giờ phát ra chat: chỉ người gõ nhận được câu trả lời hệ thống.
      const acc = c.account && accounts.get(c.account.toLowerCase());
      if (!acc) return sys(c, 'Chỉ nhân vật đăng nhập bằng tài khoản mới đổi được mật khẩu.');
      if (authBlocked(c.ip)) return sys(c, 'Thử sai quá nhiều lần, hãy đợi vài phút rồi thử lại.');
      const parts = rest.split(' ');
      if (parts.length !== 2) return sys(c, 'Cú pháp: /doimatkhau <mật khẩu cũ> <mật khẩu mới> (mật khẩu không có dấu cách).');
      const [oldPw, newPw] = parts;
      if (newPw.length < 8 || newPw.length > 64) return sys(c, 'Mật khẩu mới phải từ 8 đến 64 ký tự.');
      if (newPw === oldPw) return sys(c, 'Mật khẩu mới phải khác mật khẩu cũ.');
      if (c.pwBusy) return;
      c.pwBusy = true;
      (async () => {
        try {
          const h = await scrypt(oldPw, acc.salt);
          if (!crypto.timingSafeEqual(h, Buffer.from(acc.hash, 'hex'))) { authFail(c.ip); return sys(c, 'Mật khẩu cũ không đúng.'); }
          const salt = crypto.randomBytes(16).toString('hex');
          acc.salt = salt; acc.hash = (await scrypt(newPw, salt)).toString('hex');
          saveAccount(acc);
          sys(c, '🔐 Đã đổi mật khẩu. Lần sau đăng nhập hãy dùng mật khẩu mới.');
        } catch (e) { console.error('Đổi mật khẩu thất bại', e); sys(c, 'Chưa đổi được mật khẩu, hãy thử lại.'); }
        finally { c.pwBusy = false; }
      })();
      break;
    }
    case '/admin': { // gõ /admin <ADMIN_KEY> để mở quyền xây dựng (cần đặt biến môi trường ADMIN_KEY dài từ 12 ký tự)
      if (authBlocked(c.ip)) return sys(c, 'Thử sai quá nhiều lần, hãy đợi vài phút rồi thử lại.');
      const kb = Buffer.from(rest), ab = Buffer.from(ADMIN_KEY), ok = ab.length >= 12 && kb.length === ab.length && crypto.timingSafeEqual(kb, ab);
      if (!ok) { authFail(c.ip); c.adminFails = (c.adminFails || 0) + 1; if (c.adminFails >= 5) c.ws.close(); return sys(c, 'Sai khoá quản trị.'); }
      c.admin = true; send(c.ws, { t: 'admin', on: 1 }); sys(c, '🛠️ Bạn đã là Quản trị viên: bấm B để mở bảng xây dựng.');
      break;
    }
    case '/give': {
      const sp2 = rest.lastIndexOf(' ');
      const target = sp2 < 0 ? '' : rest.slice(0, sp2), amt = sp2 < 0 ? '' : rest.slice(sp2 + 1);
      const n = /^\d{1,7}$/.test(amt) ? Number(amt) : 0;
      const o = [...online.values()].find(o => o.d.name.toLowerCase() === (target || '').toLowerCase());
      if (!o || o === c || !(n > 0)) return sys(c, 'Cú pháp: /give <tên> <số vàng> (số nguyên dương, đứng gần người đó)');
      if (Math.hypot(o.d.x - c.d.x, o.d.y - c.d.y) > 3) return sys(c, 'Bạn phải đứng gần người đó.');
      if (c.d.gold < n) return sys(c, 'Không đủ vàng.');
      c.d.gold -= n; o.d.gold += n; dirty = true;
      sendInv(c); sendInv(o);
      sendNear(c, 14, { t: 'chat', k: 'me', ...base, text: `đưa cho ${o.d.name} ${n} vàng.` });
      break;
    }
    case '/hoso': case '/profile': { // xem hồ sơ người chơi (admin chỉnh danh hiệu, vai trò trong trang /quan-tri)
      const key = (rest || c.d.name).toLowerCase();
      const d = Object.values(saves).find(x => x && x.name && x.name.toLowerCase() === key && !x.banned);
      if (!d) return sys(c, 'Không tìm thấy người chơi này. Cú pháp: /hoso <tên>');
      const role = { vip: '⭐ Khách VIP', staff: '☕ Nhân viên Cafe 448', dj: '🎧 DJ' }[d.role] || '🙂 Người chơi';
      const bio = String(d.bio || '').replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 160);
      sys(c, `🪪 ${d.name}${d.title ? ` · ${d.title}` : ''} · ${role}${d.phoneNo ? ` · 📱 ${d.phoneNo}` : ''} · ❤️ ${(d.likes || []).length}${d.status ? ` · "${d.status}"` : ''}${bio ? ` · ${bio}` : ''}`);
      break;
    }
    case '/thich': case '/like': { // thả tim hồ sơ người khác, mỗi người một lần
      const o = Object.values(saves).find(x => x && x.name && x.name.toLowerCase() === rest.toLowerCase() && !x.banned);
      if (!o || o === c.d) return sys(c, 'Cú pháp: /thich <tên người chơi khác>');
      o.likes = Array.isArray(o.likes) ? o.likes : [];
      if (o.likes.includes(c.d.token)) return sys(c, `Bạn đã thả tim cho ${o.name} rồi.`);
      if (o.likes.length < 100000) o.likes.push(c.d.token);
      dirty = true;
      sys(c, `❤️ Bạn đã thả tim cho ${o.name}.`);
      for (const x of online.values()) if (x.d === o) sys(x, `❤️ ${c.d.name} vừa thả tim hồ sơ của bạn.`);
      break;
    }
    default: sys(c, 'Lệnh không tồn tại. Gõ /help để xem danh sách lệnh.');
  }
}

// ---------------- Kỹ sư xây dựng: NPC sống trong server, hoàn thiện bản đồ trong 8 tiếng ----------------
// Kế hoạch thi công được lập một lần từ bản đồ gốc (BASE_MAP), nên lần nào khởi động cũng ra đúng danh sách đó:
//   1. Phố bắc, phố nam chạy trước cửa các dãy nhà   2. Đường vành đai quanh thị trấn (bắc cầu qua nước)
//   3. Đường nối mọi cửa nhà vào mạng đường          4. Khu dân cư mới: phát quang, đổ móng, xây tường, lắp cửa, làm đường vào, khánh thành
// Các bước chia đều trong BUILD_HOURS (mặc định 8) giờ tính từ lúc kỹ sư bắt đầu. Tiến độ lưu trong database (hoặc file),
// server tắt giữa chừng thì lúc bật lại kỹ sư làm bù phần đã quá hạn rồi làm tiếp. Admin vẫn sửa đè được các ô đường.
const BUILD_HOURS = Math.max(0.005, Number(process.env.BUILDER_HOURS) || 8);
const BUILDER_FILE = path.join(DATA_DIR, 'builder.json');
const NEW_HOUSES = [
  ['Nhà gỗ Hoa Sứ', 'Ngôi nhà gỗ mới tinh, còn thơm mùi sơn.', 4],
  ['Tiệm bánh Mây Hồng', 'Lò bánh mới nhóm lửa, mùi bơ sữa thơm phức.', 0],
  ['Xưởng mộc Bảo An', 'Mùn cưa vương đầy sàn, tiếng bào gỗ xoèn xoẹt.', 1],
  ['Nhà sách Gió Mới', 'Kệ sách mới đóng, sách vừa được xếp lên.', 3],
];
const builder = (() => {
  const M = BASE_MAP.slice(), steps = [], projects = [], planned = new Set(), footprints = [];
  const inMap = (x, y) => x > 1 && y > 1 && x < W - 2 && y < H - 2;
  const inAnyHouse = (x, y, pad = 0) => houses.some(h => x >= h.x - pad && x < h.x + h.w + pad && y >= h.y - pad && y < h.y + h.h + pad)
    || footprints.some(f => x >= f.x - pad && x < f.x + f.w + pad && y >= f.y - pad && y < f.y + f.h + pad);
  const project = name => { projects.push({ name, from: steps.length, to: steps.length }); };
  const put = (x, y, v) => {
    if (!inMap(x, y)) return; const i = idx(x, y);
    if (M[i] === v) return;
    M[i] = v; planned.add(i); steps.push({ x, y, v, p: projects.length - 1 }); projects[projects.length - 1].to = steps.length;
  };
  const pave = (x, y) => { // lát đường; gặp nước thì bắc cầu; không đè nhà, cửa, quảng trường
    if (!inMap(x, y) || inAnyHouse(x, y)) return; const t = M[idx(x, y)];
    if (t === T.ROAD || t === T.PLAZA || t === T.BRIDGE || t === T.WALL || t === T.DOOR) return;
    put(x, y, t === T.WATER ? T.BRIDGE : T.ROAD);
  };
  const ROADS = new Set([T.ROAD, T.PLAZA, T.BRIDGE]);
  function pathToNetwork(sx, sy, avoid) { // BFS từ (sx, sy) tới ô đường gần nhất; trả về các ô cần lát
    const seen = new Map([[sx + ',' + sy, null]]), q = [[sx, sy, 0]];
    while (q.length) {
      const [x, y, d] = q.shift();
      if (d > 0 && ROADS.has(M[idx(x, y)]) && !(avoid && avoid(x, y))) { const out = []; let k = seen.get(x + ',' + y); while (k) { out.push(k); k = seen.get(k[0] + ',' + k[1]); } return out.reverse(); }
      if (d >= 45) continue;
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
        const nx = x + dx, ny = y + dy, key = nx + ',' + ny;
        if (seen.has(key) || !inMap(nx, ny) || inAnyHouse(nx, ny)) continue;
        const t = M[idx(nx, ny)]; if (t === T.WALL || t === T.DOOR) continue;
        seen.set(key, [x, y]); q.push([nx, ny, d + 1]);
      }
    }
    return null;
  }
  // 1. Hai dãy phố trước cửa nhà
  project('Phố bắc'); for (let x = CX - 16; x <= CX + 17; x++) pave(x, CY - 10);
  project('Phố nam'); for (let x = CX - 16; x <= CX + 17; x++) pave(x, CY + 15);
  // 2. Đường vành đai
  project('Đường vành đai');
  for (let x = CX - 19; x <= CX + 20; x++) pave(x, CY - 19);
  for (let y = CY - 18; y <= CY + 20; y++) pave(CX + 20, y);
  for (let x = CX + 19; x >= CX - 19; x--) pave(x, CY + 20);
  for (let y = CY + 19; y >= CY - 18; y--) pave(CX - 19, y);
  // 3. Nối cửa từng nhà vào mạng đường
  project('Đường vào các nhà');
  for (const h of houses) { const p = pathToNetwork(h.doorX, h.doorY + 1, (x, y) => x === h.doorX && y === h.doorY + 1); if (p) for (const [x, y] of p) pave(x, y); }
  // 4. Khu dân cư mới: tìm chỗ đất trống gần vành đai
  const LAND = new Set([T.GRASS, T.FLOWER, T.TREE, T.BUSH, T.MUSHROOM, T.STUMP]);
  const cands = [];
  for (let y = CY - 34; y <= CY + 30; y++) for (let x = CX - 34; x <= CX + 30; x++) {
    const d = Math.hypot(x + 3 - CX, y + 2 - CY); if (d < 14) continue;
    if (Math.max(...[[x - 1, y - 1], [x + 7, y - 1], [x - 1, y + 6], [x + 7, y + 6]].map(([a, b]) => Math.hypot(a - CX, b - CY))) > 25.5) continue; // chỉ đất phẳng (ngoài ~26 ô là đồi dốc)
    if (lamps.some(l => l.x > x - 2 && l.x < x + 8 && l.y > y - 2 && l.y < y + 7)) continue;
    cands.push([Math.abs(d - 21) + hash(x, y, SEED + 77) * 3, x, y]);
  }
  cands.sort((a, b) => a[0] - b[0]);
  const picked = [];
  for (const [, x0, y0] of cands) {
    if (picked.length >= NEW_HOUSES.length) break;
    if (picked.some(([px, py]) => Math.abs(px - x0) < 12 && Math.abs(py - y0) < 9)) continue;
    let ok = true;
    for (let y = y0 - 1; y <= y0 + 5 && ok; y++) for (let x = x0 - 1; x <= x0 + 6 && ok; x++) {
      if (!inMap(x, y) || inAnyHouse(x, y, 1)) { ok = false; break; }
      const t = M[idx(x, y)], inside = x >= x0 && x < x0 + 6 && y >= y0 && y < y0 + 4;
      if (inside ? !LAND.has(t) : (t === T.WATER || t === T.WALL || t === T.DOOR || t === T.ROCK)) ok = false;
    }
    if (!ok || npcs.some(n => n.home[0] >= x0 - 1 && n.home[0] < x0 + 7 && n.home[1] >= y0 - 1 && n.home[1] < y0 + 6)) continue;
    const dx0 = x0 + 2, path = pathToNetwork(dx0, y0 + 4, null);
    if (!path || path.length > 30) continue;
    picked.push([x0, y0, path]);
  }
  picked.forEach(([x0, y0], n) => {
    const [name, desc, furn] = NEW_HOUSES[n], f = { x: x0, y: y0, w: 6, h: 4 };
    project('Xây ' + name);
    for (let y = y0 - 1; y <= y0 + 4; y++) for (let x = x0 - 1; x <= x0 + 6; x++) { const t = M[idx(x, y)]; if (t === T.TREE || t === T.BUSH || t === T.MUSHROOM || t === T.STUMP || t === T.ROCK) put(x, y, T.GRASS); } // phát quang
    for (let y = y0; y < y0 + 4; y++) for (let x = x0; x < x0 + 6; x++) put(x, y, T.PLAZA);          // đổ móng
    for (let y = y0; y < y0 + 4; y++) for (let x = x0; x < x0 + 6; x++) if (!(x === x0 + 2 && y === y0 + 3)) put(x, y, T.WALL); // xây tường từng hàng
    put(x0 + 2, y0 + 3, T.DOOR);
    footprints.push(f);
    put(x0 + 2, y0 + 4, T.ROAD);
    const p = pathToNetwork(x0 + 2, y0 + 4, null) || []; for (const [x, y] of p) pave(x, y);
    steps.push({ house: { x: x0, y: y0, name, desc, furn }, p: projects.length - 1 }); projects[projects.length - 1].to = steps.length;
  });
  return { steps, projects, planned, footprints, interval: BUILD_HOURS * 3600000 / steps.length, start: 0, done: 0 };
})();
function builderSave() {
  const s = JSON.stringify({ start: builder.start, done: builder.done });
  try {
    if (db) { db.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)'); db.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run('builder', s); }
    else if (fs.renameSync) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(BUILDER_FILE + '.tmp', s); fs.renameSync(BUILDER_FILE + '.tmp', BUILDER_FILE); }
  } catch (e) { console.warn('Không lưu được tiến độ kỹ sư:', e && e.message); }
}
function roomOut(r) { return { x0: r.x0, y0: r.y0, w: r.w, h: r.h, name: r.name, theme: r.theme, grid: Array.from(r.grid, v => String.fromCharCode(65 + v)).join(''), furn: r.furn, mat: r.mat, door: r.door, floor: r.floor || 0, stairs: r.stairs || [] }; }
function registerHouse(def) { // khánh thành: thành nhà thật (có mái, tên, phòng bên trong) như các nhà sẵn có
  const h = { x: def.x, y: def.y, w: 6, h: 4, name: def.name, desc: def.desc, doorX: def.x + 2, doorY: def.y + 3, theme: null };
  const ri = rooms.length, x0 = IX + ri * RGAP, grid = new Uint8Array(RW * RH), furn = ROOM_FURN[def.furn];
  for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) grid[y * RW + x] = (x === 0 || y === 0 || x === RW - 1 || y === RH - 1) ? T.WALL : T.FLOOR;
  for (const [, fx, fy, fw, fh] of furn) for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) grid[y * RW + x] = T.FURN;
  const mx = Math.floor(RW / 2), my = RH - 1; grid[my * RW + mx] = T.MAT;
  const r = { x0, y0: 0, w: RW, h: RH, name: h.name, desc: h.desc, theme: null, grid, furn, mat: [x0 + mx, my], door: [h.doorX, h.doorY] };
  h.room = ri; houses.push(h); rooms.push(r);
  return { h, ri, r };
}
function builderApply(s, live) {
  if (s.house) { const { h, ri, r } = registerHouse(s.house); if (live) broadcast({ t: 'house', house: h, ri, room: roomOut(r) }); return; }
  const i = idx(s.x, s.y);
  if (live && edits.has(i)) return; // admin đã sửa ô này: tôn trọng ý admin
  map[i] = s.v; if (live) broadcast({ t: 'tile', x: s.x, y: s.y, v: s.v });
}
{ // khôi phục tiến độ cũ
  let st = null;
  try { st = db ? (db.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)'), parseJSON((db.prepare('SELECT v FROM kv WHERE k = ?').get('builder') || {}).v)) : (fs.existsSync(BUILDER_FILE) ? parseJSON(fs.readFileSync(BUILDER_FILE, 'utf8')) : null); } catch { st = null; }
  builder.start = st && Number.isFinite(st.start) ? st.start : Date.now();
  const done = st && Number.isInteger(st.done) ? Math.min(Math.max(0, st.done), builder.steps.length) : 0;
  for (let k = 0; k < done; k++) builderApply(builder.steps[k], false);
  builder.done = done;
  for (const [i, v] of edits) if (!houseTile(i % W, (i / W) | 0)) map[i] = v; // chỉnh sửa của admin vẫn được ưu tiên
  if (!st) builderSave();
}
const engineer = { id: 'n10', name: 'Kỹ sư Bảo', role: 'Kỹ sư xây dựng', x: CX + 2.5, y: CY + 3.5, home: [CX + 2.5, CY + 3.5], wander: 0,
  dir: 'down', moving: false, target: null, wait: 0, hammer: 0,
  look: { skin: '#e0ad84', hair: '#2b1d14', shirt: '#ff9f1c', pants: '#34495e', hat: 'helmet' }, lines: [] };
npcs.push(engineer);
function builderStatus() {
  const b = builder, n = b.steps.length, pct = Math.floor(b.done / n * 100);
  const cur = b.done < n ? b.projects[b.steps[b.done].p] : null;
  const left = Math.max(0, b.start + n * b.interval - Date.now()), tm = Math.ceil(left / 60000), hh = Math.floor(tm / 60), mm = tm % 60;
  return { pct, done: b.done, total: n, project: cur ? cur.name : null, part: cur ? b.projects.indexOf(cur) + 1 : b.projects.length, parts: b.projects.length, left, leftText: hh ? `${hh} giờ${mm ? ` ${mm} phút` : ''}` : `${mm} phút` };
}
engineer.talk = () => {
  const s = builderStatus();
  if (!s.project) return `Xong cả rồi! 🎉 Phố mới, đường vành đai và ${NEW_HOUSES.length} ngôi nhà mới đã hoàn thiện. Bạn đi một vòng ngắm thử đi!`;
  const tips = ['Đứng xa công trường một chút nhé, gạch rơi là u đầu đấy!', 'Tôi xây theo bản vẽ, mỗi viên gạch đều đúng chỗ của nó.', 'Đường đi qua nước thì tôi bắc cầu gỗ, cứ yên tâm mà đi.', 'Nhà xây xong là vào ở được ngay, có cả đồ đạc bên trong.'];
  return `Đang thi công: ${s.project} (hạng mục ${s.part}/${s.parts}). Tiến độ ${s.pct}% · còn khoảng ${s.leftText} nữa là hoàn thiện bản đồ. ${tips[Math.floor(Math.random() * tips.length)]}`;
};
let lastBuildProject = -1;
function tickBuilder(now, dt) {
  const b = builder, n = b.steps.length, e = engineer;
  if (b.done >= n) { // xong việc: đi dạo quanh quảng trường
    if (!e.wander) { e.wander = 6; e.home = [CX + 2.5, CY + 3.5]; e.target = null; }
    return;
  }
  const due = Math.min(n, Math.floor((now - b.start) / b.interval) + 1); // số bước lẽ ra đã xong tới giờ này
  let s = b.steps[b.done];
  if (due - b.done > 3) { // server vừa nghỉ lâu: làm bù ngay phần quá hạn, chỉ để lại bước đang làm
    while (b.done < due - 1) { builderApply(b.steps[b.done], true); b.done++; }
    builderSave(); s = b.steps[b.done];
  }
  if (s.p !== lastBuildProject) { lastBuildProject = s.p; broadcast({ t: 'chat', k: 'sys', text: `🏗️ Kỹ sư Bảo bắt đầu thi công: ${b.projects[s.p].name} (hạng mục ${s.p + 1}/${b.projects.length}).` }); }
  const tx = (s.house ? s.house.x + 2.5 : s.x + 0.5), ty = (s.house ? s.house.y + 5.3 : s.y + 1.3); // đứng ngay phía nam ô đang làm
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
  if (d > 0.15) {
    const sp = d > 10 ? 7 : 2.4, step = Math.min(d, sp * dt);
    e.x += dx / d * step; e.y += dy / d * step; e.moving = true;
    e.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    return;
  }
  e.moving = false; e.dir = 'up';
  if ((e.hammer -= dt) <= 0 && !s.house) { e.hammer = 4 + Math.random() * 3; broadcast({ t: 'fx', x: s.x, y: s.y, k: 'chop' }); } // gõ búa
  if (b.done >= due) return; // chưa tới giờ
  if (!s.house && SOLID.has(s.v)) for (const o of online.values()) if (Math.floor(o.d.x) === s.x && Math.floor(o.d.y - 0.15) === s.y) return; // có người đứng đó: chờ
  builderApply(s, true); b.done++; builderSave();
  if (s.house) { broadcast({ t: 'chat', k: 'sys', text: `🏠 Khánh thành ${s.house.name}! Cửa đã mở, mời mọi người ghé chơi.` }); notifyAdmins(`🏗️ Báo cáo công trình: đã khánh thành ${s.house.name} · tiến độ ${builderStatus().pct}%.`); }
  else broadcast({ t: 'fx', x: s.x, y: s.y, k: 'chop' });
  if (b.done >= n) { broadcast({ t: 'chat', k: 'sys', text: '🎉 Kỹ sư Bảo đã hoàn thiện bản đồ: phố mới, đường vành đai và khu dân cư mới!' }); notifyAdmins('🏗️ Báo cáo công trình: Kỹ sư Bảo đã hoàn thiện 100% bản đồ.'); }
}

// ---------------- Ruộng đồng & thú cưng ----------------
// Khu ruộng được chọn từ bản đồ gốc sau khi kỹ sư lập kế hoạch: đất phẳng trong thị trấn, không đụng đường/nhà kỹ sư
// sẽ xây, nhà sẵn có, đèn, chỗ đứng của NPC hay ô admin đã sửa. Cùng bản đồ thì lần khởi động nào cũng ra đúng chỗ đó.
const FARM_W = 7, FARM_H = 4, PLOTS_PER_PLAYER = 6, RIPE_GRACE_MS = 10 * 60000;
const FARM_FILE = path.join(DATA_DIR, 'farm.json');
const farm = (() => {
  const OK = new Set([T.GRASS, T.FLOWER, T.MUSHROOM, T.STUMP]);
  const near = (x, y, pad) => houses.some(h => x >= h.x - pad && x < h.x + h.w + pad && y >= h.y - pad && y < h.y + h.h + pad + 1)
    || builder.footprints.some(f => x >= f.x - pad && x < f.x + f.w + pad && y >= f.y - pad && y < f.y + f.h + pad + 1);
  let best = null;
  for (let y0 = CY - 22; y0 <= CY + 18; y0++) for (let x0 = CX - 22; x0 <= CX + 16; x0++) {
    const corners = [[x0 - 1, y0 - 1], [x0 + FARM_W + 1, y0 - 1], [x0 - 1, y0 + FARM_H + 2], [x0 + FARM_W + 1, y0 + FARM_H + 2]];
    if (corners.some(([a, b]) => Math.hypot(a - CX, b - CY) > 25.5) || Math.hypot(x0 + FARM_W / 2 - CX, y0 + FARM_H / 2 - CY) < 9) continue; // ngoài ~26 ô là đồi dốc
    let ok = true;
    for (let y = y0 - 1; y <= y0 + FARM_H + 1 && ok; y++) for (let x = x0 - 1; x <= x0 + FARM_W && ok; x++) {
      const i = idx(x, y), inside = x >= x0 && x < x0 + FARM_W && y >= y0 && y < y0 + FARM_H;
      if ((inside && (builder.planned.has(i) || edits.has(i))) || near(x, y, 1)) ok = false; // viền ruộng trùng đường kỹ sư sắp lát thì vẫn được
      else if (inside ? !OK.has(BASE_MAP[i]) : (SOLID.has(BASE_MAP[i]) && BASE_MAP[i] !== T.TREE && BASE_MAP[i] !== T.BUSH)) ok = false;
    }
    if (!ok || lamps.some(l => l.x > x0 - 2 && l.x < x0 + FARM_W + 2 && l.y > y0 - 2 && l.y < y0 + FARM_H + 3)) continue;
    if (npcs.some(n => n.home[0] > x0 - 1 && n.home[0] < x0 + FARM_W + 1 && n.home[1] > y0 - 1 && n.home[1] < y0 + FARM_H + 2)) continue;
    const score = Math.abs(Math.hypot(x0 + FARM_W / 2 - CX, y0 + FARM_H / 2 - CY) - 16) + hash(x0, y0, SEED + 91) * 2;
    if (!best || score < best.score) best = { x: x0, y: y0, score };
  }
  if (!best) return null;
  const tiles = new Set();
  for (let y = best.y; y < best.y + FARM_H; y++) for (let x = best.x; x < best.x + FARM_W; x++) { const i = idx(x, y); tiles.add(i); map[i] = T.SOIL; }
  return { x: best.x, y: best.y, w: FARM_W, h: FARM_H, tiles };
})();
const plots = new Map(); // chỉ số ô -> { c: loại cây, t0: lúc gieo, at: lúc chín, wet: giai đoạn đã tưới, o: token chủ, n: tên chủ, st: giai đoạn đã báo }
const plotStage = (p, now = Date.now()) => now >= p.at ? 3 : Math.min(2, Math.floor((now - p.t0) / Math.max(1, p.at - p.t0) * 3));
const plotOut = (i, p) => [i, p.c, p.st, p.wet === p.st ? 1 : 0, p.n];
function farmSave() {
  const s = JSON.stringify([...plots].map(([i, p]) => ({ i, ...p })));
  try {
    if (db) db.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run('farm', s);
    else if (fs.renameSync) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(FARM_FILE + '.tmp', s); fs.renameSync(FARM_FILE + '.tmp', FARM_FILE); }
  } catch (e) { console.warn('Không lưu được ruộng:', e && e.message); }
}
if (farm) { // khôi phục cây đang trồng
  let list = null;
  try { list = db ? parseJSON((db.prepare('SELECT v FROM kv WHERE k = ?').get('farm') || {}).v) : (fs.existsSync(FARM_FILE) ? parseJSON(fs.readFileSync(FARM_FILE, 'utf8')) : null); } catch { list = null; }
  for (const p of Array.isArray(list) ? list : []) {
    if (!p || !farm.tiles.has(p.i) || !own(CROPS, p.c) || !Number.isFinite(p.t0) || !Number.isFinite(p.at) || typeof p.o !== 'string') continue;
    plots.set(p.i, { c: p.c, t0: p.t0, at: p.at, wet: Number.isInteger(p.wet) ? p.wet : -1, o: p.o, n: typeof p.n === 'string' ? p.n.slice(0, 16) : '', st: 0 });
  }
  for (const p of plots.values()) p.st = plotStage(p);
}
const farmer = farm && { id: 'n11', name: 'Bác Nông', role: 'Nông dân · Trại Gió Lành', x: farm.x - 0.6, y: farm.y + FARM_H + 0.9,
  home: [farm.x + FARM_W / 2, farm.y + FARM_H + 0.9], wander: 2.5, farm: true, dir: 'down', moving: false, target: null, wait: 0,
  look: { skin: '#c98d5e', hair: '#4a3a2a', shirt: '#6a9a3a', pants: '#5a4a32', hat: 'straw' },
  lines: ['Gieo hạt xuống ô đất nâu, tưới nước mỗi khi đất khô là cây lớn nhanh lắm.', 'Lúa chín vàng là gặt được rồi, mang cho Bà Tư bán lấy vàng nhé.', 'Con mèo con nhà bác mê cá lắm, còn thỏ thì chỉ thích cà rốt thôi.', 'Muốn nuôi thú cưng thì ghé bác, đứa nào cũng ngoan.'] };
if (farmer) npcs.push(farmer);
const nearFarmer = c => !!farmer && Math.hypot(farmer.x - c.d.x, farmer.y - c.d.y) < 3.5;
function farmAct(c, x, y, seed) {
  const i = idx(x, y), now = Date.now();
  if (!farm || !farm.tiles.has(i) || map[i] !== T.SOIL) return false;
  const p = plots.get(i), put = () => broadcast({ t: 'plot', p: plots.has(i) ? plotOut(i, plots.get(i)) : [i] });
  if (!p) { // gieo hạt: hạt được chọn, hoặc hạt đầu tiên có trong túi
    const kinds = Object.keys(CROPS), has = k => (c.d.inv[CROPS[k].seed] | 0) > 0;
    const k = own(CROPS, seed) && has(seed) ? seed : kinds.find(has);
    if (!k) { sys(c, '🌱 Ô đất này trống. Mua hạt giống ở Bác Nông rồi quay lại gieo nhé.'); return true; }
    let mine = 0; for (const q of plots.values()) if (q.o === c.d.token) mine++;
    if (mine >= PLOTS_PER_PLAYER) { sys(c, `Bạn đang trồng ${PLOTS_PER_PLAYER} ô rồi, thu hoạch bớt rồi gieo tiếp nhé (để ô cho người khác nữa).`); return true; }
    c.d.inv[CROPS[k].seed] -= 1; dirty = true; sendInv(c);
    plots.set(i, { c: k, t0: now, at: now + CROPS[k].ms, wet: -1, o: c.d.token, n: c.d.name, st: 0 });
    farmSave(); put(); sendNear(c, 12, { t: 'fx', x, y, k: 'seed' });
    sys(c, `🌱 Bạn đã gieo ${CROPS[k].name}. Tưới nước để cây lớn nhanh hơn!`);
    return true;
  }
  const st = plotStage(p, now);
  if (st < 3) { // tưới nước: ai cũng tưới giúp được, mỗi giai đoạn một lần
    if (p.wet === st) { sys(c, '💧 Đất còn ẩm, đợi cây lớn thêm chút rồi tưới tiếp nhé.'); return true; }
    p.wet = st; p.at = Math.max(now + 1000, p.at - Math.round((p.at - now) * 0.3));
    farmSave(); put(); sendNear(c, 12, { t: 'fx', x, y, k: 'splash' });
    sys(c, p.o === c.d.token ? `💧 Đã tưới ${CROPS[p.c].name}.` : `💧 Bạn tưới giúp ruộng ${CROPS[p.c].name} của ${p.n}. Tốt bụng quá!`);
    return true;
  }
  if (p.o !== c.d.token && now - p.at < RIPE_GRACE_MS) { sys(c, `Ruộng ${CROPS[p.c].name} này của ${p.n}, để bạn ấy tự gặt nhé.`); return true; }
  const [a, b] = CROPS[p.c].yield, n = a + Math.floor(Math.random() * (b - a + 1)), item = p.c;
  c.d.inv[item] = (c.d.inv[item] || 0) + n;
  if (Math.random() < 0.25) c.d.inv[CROPS[p.c].seed] = (c.d.inv[CROPS[p.c].seed] || 0) + 1;
  dirty = true; sendInv(c); plots.delete(i); farmSave(); put();
  send(c.ws, { t: 'fx', x, y, k: 'pop', i: ITEMS[item].icon });
  sys(c, `🧺 Thu hoạch được ${n} ${ITEMS[item].name}!`); questEvent(c, 'harvest');
  return true;
}
function tickFarm(now) {
  for (const [i, p] of plots) { const st = plotStage(p, now); if (st !== p.st) { p.st = st; broadcast({ t: 'plot', p: plotOut(i, p) }); } }
}
// Thú cưng: d.pets = { loại: độ thân thiết }, d.pet = loại đang dắt theo. Vị trí chỉ sống trong bộ nhớ (c.petPos).
const petList = d => (d.pets && typeof d.pets === 'object' && !Array.isArray(d.pets) ? d.pets : (d.pets = Object.create(null)));
const petOut = c => (c.d.pet && own(PETS, c.d.pet) && own(petList(c.d), c.d.pet) ? { kind: c.d.pet, love: petList(c.d)[c.d.pet] | 0 } : null);
const sendPets = c => send(c.ws, { t: 'pets', own: { ...petList(c.d) }, out: c.d.pet || null });
function tickPets(dt) {
  for (const c of online.values()) {
    if (!petOut(c)) { c.petPos = null; continue; }
    const back = { up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0] }[c.dir] || [0, -1];
    const tx = c.d.x + back[0] * 1.1 + 0.35, ty = c.d.y + back[1] * 1.1;
    const p = c.petPos || (c.petPos = { x: tx, y: ty, dir: 'down', moving: false });
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d > 7 || roomAt(p.x) !== roomAt(c.d.x)) { p.x = tx; p.y = ty; p.moving = false; continue; } // chủ bay xa, vào nhà: chạy theo ngay
    if (d < 0.35) { p.moving = false; continue; }
    const step = Math.min(d, (d > 2.5 ? 8 : 4.2) * dt), nx = p.x + dx / d * step, ny = p.y + dy / d * step;
    if (!walkableBox(nx, ny) && !c.fly) { p.moving = false; if (d > 3) { p.x = tx; p.y = ty; } continue; }
    p.x = nx; p.y = ny; p.moving = true;
    p.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  }
}
function handlePet(c, m, now) {
  if (m.t === 'buypet') {
    if (!own(PETS, m.kind) || !nearFarmer(c)) return;
    const pets = petList(c.d);
    if (own(pets, m.kind)) return sys(c, `Bạn đã có ${PETS[m.kind].name} rồi.`);
    if (c.d.gold < PETS[m.kind].price) return sys(c, 'Không đủ vàng.');
    c.d.gold -= PETS[m.kind].price; pets[m.kind] = 10; c.d.pet = m.kind; dirty = true;
    sendInv(c); sendPets(c); broadcast({ t: 'pinfo', p: publicInfo(c) });
    return sys(c, `${PETS[m.kind].icon} ${PETS[m.kind].name} đã về với bạn và sẽ đi theo bạn khắp nơi!`);
  }
  if (m.t === 'buyseed') {
    if (!own(CROPS, m.crop) || !nearFarmer(c)) return;
    const q = Math.min(20, Math.max(1, Number.isSafeInteger(m.qty) ? m.qty : 1)), cost = q * CROPS[m.crop].cost;
    if (c.d.gold < cost) return sys(c, 'Không đủ vàng.');
    const k = CROPS[m.crop].seed;
    c.d.gold -= cost; c.d.inv[k] = (c.d.inv[k] || 0) + q; dirty = true; sendInv(c);
    return sys(c, `Đã mua ${q} ${ITEMS[k].name}.`);
  }
  if (m.t === 'petout') { // dắt một con đi theo, hoặc để ở nhà (kind = null)
    if (m.kind !== null && !(own(PETS, m.kind) && own(petList(c.d), m.kind))) return;
    c.d.pet = m.kind; c.petPos = null; dirty = true; sendPets(c); broadcast({ t: 'pinfo', p: publicInfo(c) });
    return;
  }
  // vuốt ve / cho ăn: phải đứng gần thú cưng của mình
  const pet = petOut(c), pos = c.petPos;
  if (!pet || !pos || Math.hypot(pos.x - c.d.x, pos.y - c.d.y) > 2.6 || now - (c.lastPet || 0) < 1500) return;
  c.lastPet = now;
  const pets = petList(c.d), P = PETS[pet.kind];
  if (m.t === 'petpat') {
    pets[pet.kind] = Math.min(100, (pets[pet.kind] | 0) + 2);
    sendNear(c, 12, { t: 'fx', x: Math.floor(pos.x), y: Math.floor(pos.y), k: 'love' });
  } else if (m.t === 'petfeed') {
    const food = P.food.find(f => (c.d.inv[f] | 0) > 0);
    if (!food) return sys(c, `${P.name} thích ăn: ${P.food.map(f => ITEMS[f].icon + ' ' + ITEMS[f].name).join(', ')}. Túi bạn chưa có món nào.`);
    c.d.inv[food] -= 1; pets[pet.kind] = Math.min(100, (pets[pet.kind] | 0) + 8); sendInv(c);
    sendNear(c, 12, { t: 'fx', x: Math.floor(pos.x), y: Math.floor(pos.y), k: 'pop', i: ITEMS[food].icon });
    sys(c, `${P.icon} ${P.name} ăn ${ITEMS[food].name} ngon lành!`);
  } else return;
  dirty = true; sendPets(c); broadcast({ t: 'pinfo', p: publicInfo(c) });
}

// ---------------- Vòng lặp server ----------------
// Gói vị trí theo tầm nhìn: mỗi người chỉ nhận người chơi quanh mình, và chỉ nhận ai vừa đổi trạng thái.
// Gói 'v': p = người chơi [số id, x*100, y*100, cờ], n = NPC [id, x*100, y*100, cờ], a = thú cưng [số id chủ, x*100, y*100, cờ],
// g = người ra khỏi tầm nhìn (client xoá), ga = thú cưng đã cất. Cờ: hướng (0 lên, 1 xuống, 2 trái, 3 phải) | 4 đang đi | 8 đang bay | 16 đang ngồi.
// Gần (nearR ô, tối đa near người): 10 lần/giây. Xa hơn tới farR ô: 1 lần/giây. Ngoài farR: không gửi. Cứ 2 giây gửi lại đủ một lần để bắt kịp nếu rớt gói.
const VIEW = {
  near: Number(process.env.VIEW_NEAR) || 25, nearR: Number(process.env.VIEW_NEAR_R) || 12, farR: Number(process.env.VIEW_R) || 24,
  farEvery: 10, keyEvery: 20, cell: 8,
};
const DIRN = { up: 0, down: 1, left: 2, right: 3 };
let viewTick = 0;
function sendViews() {
  viewTick++;
  const q = v => Math.round(v * 100), G = VIEW.cell, grid = new Map(), list = [...online.values()];
  const R2 = VIEW.farR * VIEW.farR, N2 = VIEW.nearR * VIEW.nearR, RC = Math.ceil(VIEW.farR / G);
  for (const c of list) {
    c.vKey = q(c.d.x) + ',' + q(c.d.y) + ',' + ((DIRN[c.dir] ?? 1) | (c.moving ? 4 : 0) | (c.fly ? 8 : 0) | (c.sit ? 16 : 0));
    c.vNum = c.id.slice(1); c.vEnt = '[' + c.vNum + ',' + c.vKey + ']';
    const pp = c.petPos;
    c.pKey = pp ? q(pp.x) + ',' + q(pp.y) + ',' + ((DIRN[pp.dir] ?? 1) | (pp.moving ? 4 : 0)) : '';
    c.pEnt = pp ? '[' + c.vNum + ',' + c.pKey + ']' : '';
    const k = Math.floor(c.d.x / G) * 4096 + Math.floor(c.d.y / G);
    let b = grid.get(k); if (!b) grid.set(k, b = []); b.push(c);
  }
  const npcRows = npcs.map(n => [n.id, q(n.x) + ',' + q(n.y) + ',' + ((DIRN[n.dir] ?? 1) | (n.moving ? 4 : 0)), n.x, n.y]);
  const far = viewTick % VIEW.farEvery === 0;
  for (const c of list) {
    if (c.ws.readyState !== 1) continue;
    if (!c.vSeen) { c.vSeen = new Map(); c.vStamp = new Map(); c.vPh = viewTick % VIEW.keyEvery; }
    const seen = c.vSeen, stamp = c.vStamp, key = (viewTick + c.vPh) % VIEW.keyEvery === 0;
    const P = [], A = [], N = [], g = [], ga = [];
    const pet = (o, send) => {
      const sk = 'a' + o.id, old = seen.get(sk);
      if (o.pKey) { if (old === undefined || key || (send && old !== o.pKey)) { seen.set(sk, o.pKey); A.push(o.pEnt); } }
      else if (old !== undefined) { seen.delete(sk); ga.push(o.vNum); }
    };
    pet(c, true);
    const gx = Math.floor(c.d.x / G), gy = Math.floor(c.d.y / G);
    let nearN = 0;
    for (let ix = gx - RC; ix <= gx + RC; ix++) for (let iy = gy - RC; iy <= gy + RC; iy++) {
      const b = grid.get(ix * 4096 + iy); if (!b) continue;
      for (const o of b) {
        if (o === c) continue;
        const dx = o.d.x - c.d.x, dy = o.d.y - c.d.y, dd = dx * dx + dy * dy;
        if (dd > R2) continue;
        if (far) stamp.set(o.id, viewTick); // ai ra khỏi tầm nhìn: xét mỗi giây một lần cho nhẹ CPU
        const near = dd <= N2 && nearN < VIEW.near; if (near) nearN++;
        const old = seen.get(o.id), go = key || old === undefined || (old !== o.vKey && (near || far));
        if (go) { seen.set(o.id, o.vKey); P.push(o.vEnt); }
        pet(o, go);
      }
    }
    if (far) for (const id of seen.keys()) if (id[0] === 'p' && stamp.get(id) !== viewTick) {
      stamp.delete(id); seen.delete(id); g.push(id.slice(1));
      seen.delete('a' + id);
    }
    for (const [id, nk, nx, ny] of npcRows) { // NPC luôn gửi (ít), gần thì nhanh, xa thì chậm
      const dx = nx - c.d.x, dy = ny - c.d.y, old = seen.get(id);
      if (key || old === undefined || (old !== nk && (far || dx * dx + dy * dy <= N2))) { seen.set(id, nk); N.push('["' + id + '",' + nk + ']'); }
    }
    if (!P.length && !N.length && !A.length && !g.length && !ga.length) continue;
    let s = '{"t":"v"';
    if (P.length) s += ',"p":[' + P.join(',') + ']';
    if (N.length) s += ',"n":[' + N.join(',') + ']';
    if (A.length) s += ',"a":[' + A.join(',') + ']';
    if (g.length) s += ',"g":[' + g.join(',') + ']';
    if (ga.length) s += ',"ga":[' + ga.join(',') + ']';
    c.ws.send(s + '}');
  }
}

let last = Date.now(), lastFarmTick = 0;
if (GAME_ON) setInterval(() => {
  const now = Date.now();
  const dt = Math.min(0.5, (now - last) / 1000);
  tickNpcs((now - last) / 1000); tickCafe(dt); tickBuilder(now, dt); tickPets(dt); last = now;
  if (now - lastFarmTick >= 1000) { lastFarmTick = now; tickFarm(now); }
  let occ = null; // ô đang có người đứng: chỉ tính khi có cây/đá tới lúc mọc lại
  for (let i = regrow.length - 1; i >= 0; i--) {
    const r = regrow[i];
    if (now < r.at) continue;
    regrow.splice(i, 1);
    if (r.set !== undefined && map[idx(r.x, r.y)] !== r.set) continue; // ô đã bị đổi (kỹ sư lát đường, admin sửa): không mọc lại đè lên
    if (!occ) { occ = new Set(); for (const c of online.values()) occ.add(idx(Math.floor(c.d.x), Math.floor(c.d.y - 0.1))); }
    if (occ.has(idx(r.x, r.y))) { r.at = now + 5000; regrow.push(r); continue; }
    map[idx(r.x, r.y)] = r.v; broadcast({ t: 'tile', x: r.x, y: r.y, v: r.v });
  }
  if (!online.size) return;
  sendViews();
}, 100);

process.on('SIGINT', () => { persist(true); setTimeout(() => process.exit(0), 300); });
process.on('SIGTERM', () => { persist(true); setTimeout(() => process.exit(0), 300); });

// Trang quản trị Cafe 448: bài viết, sản phẩm, người dùng, số liệu (xem cms.js). Bản chơi thử trong trình duyệt không có file này.
{
  try { feedback = require('./feedback.js')({ dataDir: DATA_DIR, ipOf, securityHeaders }); } catch (e) { console.warn('Không bật được trang góp ý:', e && e.message); }
  let createCms = null;
  try { createCms = require('./cms.js'); } catch { createCms = null; }
  if (typeof createCms === 'function') {
    cms = createCms({
      gameOn: GAME_ON, repoPosts: () => (ssr ? ssr.repo : []), opsStatus,
      db, dataDir: DATA_DIR, accounts, saves, online, adminUsers: ADMIN_USERS, adminKey: ADMIN_KEY, scrypt, dummySalt: DUMMY_SALT,
      authBlocked, authFail, ipOf, securityHeaders, isHttps, cleanBio, salesReport, feedback, applyGameConfig,
      markDirty: () => { dirty = true; },
      onProfileChange: d => {
        for (const c of online.values()) if (c.d === d) {
          if (d.banned) { sys(c, 'Nhân vật này đã bị quản trị viên khoá.'); setTimeout(() => c.ws.close(), 300); }
          else { sendInv(c); sys(c, `🪪 Hồ sơ của bạn vừa được cập nhật${d.title ? `: danh hiệu "${d.title}"` : ''}. Gõ /hoso để xem.`); }
        }
      },
    });
  }
}

// HOST=0.0.0.0 chỉ nghe IPv4; để trống sẽ nghe mọi địa chỉ của máy (gồm cả IP trong mạng LAN).
const listenArgs = process.env.HOST ? [PORT, process.env.HOST] : [PORT];
server.listen(...listenArgs, () => {
  if (migrated) { persist(true); console.log('📦 Đã chuyển dữ liệu nhân vật từ players.json sang database data/game.db'); }
  console.log(`🗄️  Dữ liệu lưu tại: ${db ? DB_FILE + ' (SQLite)' : SAVE_FILE + ' (JSON)'} · xem tại http://localhost:${PORT}/admin`);
  if (cms) console.log(`🧭 Trang quản trị Cafe 448: http://localhost:${PORT}/quan-tri (đăng nhập bằng tài khoản trong ADMIN_USERS hoặc ADMIN_KEY)`);
  console.log(GAME_ON ? `🌍 Thế giới đang chạy tại http://localhost:${PORT}` : `☕ Website Cafe 448 tại http://localhost:${PORT} (game tạm tắt, bật bằng GAME=1)`);
  { const b = builderStatus(); console.log(`🏗️  Kỹ sư Bảo: ${b.done}/${b.total} bước (${b.pct}%), ${builder.projects.length} hạng mục, xong sau khoảng ${b.leftText}`); }
  console.log(farm ? `🌾 Trại Gió Lành: ruộng ${farm.w}×${farm.h} ô tại (${farm.x - CX}, ${farm.y - CY}) so với quảng trường, ${plots.size} ô đang trồng` : '🌾 Không tìm được chỗ làm ruộng trên bản đồ này');
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) {
    if (a.family === 'IPv4' && !a.internal) console.log(`📡 Người cùng mạng Wi-Fi/LAN vào bằng: http://${a.address}:${PORT}`);
  }
});
