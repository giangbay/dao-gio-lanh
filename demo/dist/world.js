(function (require, process, __dirname) {
'use strict';
// =============================================================
//  Thế Giới Mở Roleplay - server (Node.js + WebSocket)
// =============================================================
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const SAVE_FILE = path.join(DATA_DIR, 'players.json');

// ---------------- Giới hạn bảo mật ----------------
const LIMIT = {
  dashMax: 5, dashCooldownMs: 1100, // lướt nhanh (nhấn đúp): quãng đường tối đa và thời gian hồi
  maxPayload: 8 * 1024,      // byte tối đa mỗi gói tin WebSocket
  maxConnections: 300,       // tổng số kết nối cùng lúc
  maxConnPerIp: 6,           // số kết nối cùng lúc từ một IP
  msgPerSec: 30, msgBurst: 60, // tốc độ gửi gói tin (token bucket)
  maxStrikes: 40,            // số gói bị bỏ trước khi ngắt kết nối
  newCharsPerIpPerHour: Number(process.env.NEW_CHARS_PER_IP_HOUR) || 8, // số nhân vật mới mỗi IP mỗi giờ
  maxSaves: 50000,           // tổng số nhân vật được lưu
  moveBurst: 2.5,            // quãng đường (ô) tối đa được "dồn" khi mạng giật
  oocCooldownMs: 3000,       // giãn cách chat toàn server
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

const T = { WATER: 0, SAND: 1, GRASS: 2, TREE: 3, STUMP: 4, ROCK: 5, ROAD: 6, PLAZA: 7, WALL: 8, DOOR: 9, FLOWER: 10, BRIDGE: 11, MUSHROOM: 12, BUSH: 13, SHELL: 14, FLOOR: 15, FURN: 16, MAT: 17 };
const SOLID = new Set([T.WATER, T.TREE, T.ROCK, T.WALL, T.DOOR, T.BUSH, T.FURN]);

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
];
const ROOM_SIZE = { 7: [16, 11] };      // phòng có kích thước riêng (mặc định RW × RH)
const ROOM_THEME = { 7: 'motel' };      // phòng có giao diện riêng ở client
const FURN_TEXT = {
  bed: 'Bạn ngả lưng một chút trên chiếc giường êm ái... 💤', table: 'Trên bàn có một ấm trà còn ấm.', shelf: 'Kệ gỗ xếp đầy đồ lặt vặt dễ thương.',
  counter: 'Một chiếc quầy gỗ bóng loáng.', barrel: 'Thùng gỗ thơm mùi táo.', plant: 'Chậu cây xanh mướt, ai đó tưới rất chăm.',
  furnace: 'Lò rèn đỏ rực, nóng hừng hực! 🔥', anvil: 'Cái đe nặng trịch, đầy vết búa.', rack: 'Giá treo giáo mác ngay ngắn.',
  potions: 'Những lọ thuốc đủ màu lấp lánh ✨', books: 'Bạn rút một cuốn sách: "Truyền thuyết Đảo Gió Lành, tập 3" 📖',
  desk: 'Bàn viết có lọ mực và chiếc lông ngỗng.', wardrobe: 'Tủ quần áo khép hờ.', fireplace: 'Lửa lò sưởi tí tách, ấm áp quá 🔥',
  dummy: 'Ma-nơ-canh đang mặc dở một bộ váy hồng.',
  reception: 'Bạn bấm chuông lễ tân: "Kính coong!" 🛎️ Sổ khách ghi đầy tên lữ khách khắp nơi.', coatrack: 'Giá treo áo có một chiếc khăn len và một cây ô hồng.',
  clock: 'Đồng hồ quả lắc kêu tích tắc... tích tắc... 🕰️', nightstand: 'Ngọn đèn ngủ toả ánh vàng dịu.', screen: 'Bình phong vẽ hoa anh đào, che cho khách ngủ ngon.',
  sofa: 'Bạn ngồi phịch xuống sofa êm ái. Dễ chịu quá!', coffeetable: 'Trên bàn có đĩa bánh quy và tờ báo "Tin Đảo Gió Lành".', suitcase: 'Va li của một lữ khách, dán đầy tem các bến cảng.',
};
const INN_PRICE = 2; // giá một giấc ngủ ở nhà nghỉ
const rooms = houses.map((h, r) => {
  const [w, hh] = ROOM_SIZE[r] || [RW, RH], x0 = IX + r * RGAP, y0 = 0, grid = new Uint8Array(w * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) grid[y * w + x] = (x === 0 || y === 0 || x === w - 1 || y === hh - 1) ? T.WALL : T.FLOOR;
  const furn = ROOM_FURN[r % ROOM_FURN.length];
  for (const [, fx, fy, fw, fh] of furn) for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) grid[y * w + x] = T.FURN;
  const mx = Math.floor(w / 2), my = hh - 1;
  grid[my * w + mx] = T.MAT;
  h.room = r;
  return { x0, y0, w, h: hh, name: h.name, desc: h.desc, theme: ROOM_THEME[r] || null, grid, furn, mat: [x0 + mx, y0 + my], door: [h.doorX, h.doorY] };
});
function roomAt(x) { if (!(x >= IX)) return null; return rooms[Math.floor((x - IX) / RGAP)] || null; }
const lamps = [[CX - 5, CY - 5], [CX + 6, CY - 5], [CX - 5, CY + 6], [CX + 6, CY + 6]].map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));

function walkableBox(x, y) {
  const pts = [[x - 0.3, y - 0.3], [x + 0.3, y - 0.3], [x - 0.3, y - 0.02], [x + 0.3, y - 0.02]];
  for (const [px, py] of pts) if (SOLID.has(tileAt(Math.floor(px), Math.floor(py)))) return false;
  return true;
}

// Kiểm tra cả đoạn đường đi, không chỉ điểm đến (chống đi xuyên tường bằng một bước nhảy dài)
function pathClear(x0, y0, x1, y1) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.2));
  for (let i = 1; i <= steps; i++) if (!walkableBox(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps)) return false;
  return true;
}

// ---------------- Kinh tế ----------------
const ITEMS = {
  wood: { name: 'Gỗ', icon: '🪵', price: 2 }, stone: { name: 'Đá', icon: '🪨', price: 3 },
  fish: { name: 'Cá', icon: '🐟', price: 5 }, flower: { name: 'Hoa', icon: '🌸', price: 1 },
  apple: { name: 'Táo', icon: '🍎', price: 3 }, berry: { name: 'Dâu rừng', icon: '🍓', price: 2 },
  mushroom: { name: 'Nấm', icon: '🍄', price: 4 }, shell: { name: 'Vỏ sò', icon: '🐚', price: 6 },
  gem: { name: 'Ngọc', icon: '💎', price: 25 }, goldfish: { name: 'Cá vàng', icon: '🐠', price: 40 },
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
    lines: [`Chào mừng đến Nhà nghỉ Ven Đường! Một giấc ngủ chỉ ${INN_PRICE} 🪙 thôi, cứ chọn giường nào trống nhé.`,
      'Ghế sofa bên kia ai cũng được ngồi, bánh quy trên bàn là của nhà mời!', 'Đồng hồ quả lắc kia là của bà cô để lại, chưa trễ một phút nào đâu.',
      'Lữ khách hôm qua kể ngoài biển có cá vàng to bằng cánh tay đấy!'] });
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
    CREATE TABLE IF NOT EXISTS accounts (user_key TEXT PRIMARY KEY, user TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, token TEXT, created INTEGER);`);
} catch (e) { db = null; console.warn('⚠️  Không mở được SQLite, dùng file JSON thay thế:', e && e.message); }
const parseJSON = s => { try { return JSON.parse(s); } catch { return null; } };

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
    // Dọn nhân vật bỏ hoang: không vào game 30 ngày và chưa có tiến trình gì
    const empty = (v.gold | 0) <= 10 && !Object.values(v.inv || {}).some(n => n > 0) && (v.hats || []).length <= 1;
    if (empty && (v.lastSeen || 0) < stale) { removed.push(k); continue; }
    saves[k] = v;
  }
  if (db && removed.length && !migrated) { const del = db.prepare('DELETE FROM players WHERE token = ?'); for (const k of removed) del.run(k); }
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
{
  const valid = a => a && USER_RE.test(a.user) && /^[0-9a-f]{32}$/.test(a.salt) && /^[0-9a-f]{64}$/.test(a.hash);
  let list = db ? db.prepare('SELECT user, salt, hash, token, created FROM accounts').all() : [];
  let fromFile = false;
  if (!list.length && fs.existsSync(ACC_FILE)) { list = parseJSON(fs.readFileSync(ACC_FILE, 'utf8')) || []; fromFile = !!db; }
  for (const a of list) if (valid(a)) accounts.set(a.user.toLowerCase(), { user: a.user, salt: a.salt, hash: a.hash, token: a.token || null, created: a.created || Date.now() });
  if (fromFile) for (const a of accounts.values()) saveAccount(a);
}
function saveAccount(a) {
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


// ---------------- Mạng ----------------
const MIME = { '.svg': 'image/svg+xml', '.json': 'application/manifest+json', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };
const PUBLIC_DIR = path.join(__dirname, 'public') + path.sep;
const HOST_RE = /^(?:[a-z0-9.-]+|\[[0-9a-f:.]+\])(?::\d{1,5})?$/i;
function securityHeaders(req) {
  const host = HOST_RE.test(req.headers.host || '') ? req.headers.host : '';
  const csp = [
    "default-src 'self'",
    "script-src 'self' https://cdn.jsdelivr.net https://cdn.ckeditor.com",
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com",
    "font-src 'self' data: https://cdn.jsdelivr.net https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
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
const isLoopback = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket && req.socket.remoteAddress);
function adminPage(req, res) {
  let key = '';
  try { key = new URL(req.url, 'http://localhost').searchParams.get('key') || ''; } catch { /* bỏ qua */ }
  const keyOk = ADMIN_KEY.length >= 12 && key.length === ADMIN_KEY.length && crypto.timingSafeEqual(Buffer.from(key), Buffer.from(ADMIN_KEY));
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
const server = http.createServer((req, res) => {
  const fail = (code, text) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }); res.end(text); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'Method not allowed');
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { return fail(400, 'Bad request'); }
  if (p.includes('\0') || p.length > 200) return fail(400, 'Bad request');
  if (p === '/api/stats') return sendJSON(res, req, { online: online.size, players: Object.keys(saves).length, accounts: accounts.size, storage: db ? 'sqlite' : 'json' });
  if (p === '/admin') return adminPage(req, res);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR)) return fail(403, 'Forbidden');
  const type = Object.prototype.hasOwnProperty.call(MIME, path.extname(file)) ? MIME[path.extname(file)] : null;
  if (!type) return fail(404, 'Not found');
  fs.readFile(file, (err, data) => {
    if (err) return fail(404, 'Not found');
    res.writeHead(200, { 'Content-Type': type, ...securityHeaders(req) });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
});

const ipOf = req => {
  if (!req) return 'local';
  const fwd = TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || (req.socket && req.socket.remoteAddress) || 'unknown';
};
const connPerIp = new Map();
const newCharLog = new Map(); // ip -> [thời điểm tạo nhân vật]
function originAllowed(origin, host) {
  if (!origin) return true; // công cụ không phải trình duyệt không gửi Origin; vẫn bị giới hạn tốc độ như mọi người
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}
const wss = new WebSocketServer({
  server, maxPayload: LIMIT.maxPayload, perMessageDeflate: false,
  verifyClient: ({ origin, req }, done) => {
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
const publicInfo = c => ({ id: c.id, name: c.d.name, look: c.d.look, bio: c.d.bio, status: c.d.status });
const sendInv = c => send(c.ws, { t: 'inv', gold: c.d.gold, inv: c.d.inv, hats: c.d.hats, hat: c.d.look.hat });
const sys = (c, text) => send(c.ws, { t: 'chat', k: 'sys', text });

function sendNear(c, radius, msg) {
  const s = JSON.stringify(msg);
  for (const o of online.values()) if (Math.hypot(o.d.x - c.d.x, o.d.y - c.d.y) <= radius && o.ws.readyState === 1) o.ws.send(s);
}

wss.on('connection', (ws, req) => {
  let c = null, joining = false;
  const ip = ipOf(req);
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
        } else c = handleJoin(ws, m, ip);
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
    const linked = typeof m.token === 'string' && TOKEN_RE.test(m.token) && own(saves, m.token) && ![...accounts.values()].some(a => a.token === m.token);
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
    return handleJoin(ws, { token: acc.token, name: d.name, bio: d.bio, look: d.look }, ip, { account: acc.user, keep: true });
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
    saves[token] = { token, x: CX + 3.5, y: CY + 3.5, gold: 10, inv: { wood: 0, stone: 0, fish: 0, flower: 0 }, hats: ['none'], status: 'Vừa đặt chân đến đảo' };
  }
  const d = saves[token];
  d.lastSeen = Date.now();
  const look = m.look || {};
  d.name = name;
  d.bio = opts.keep ? d.bio : cleanBio(m.bio); // đăng nhập lại: giữ nguyên tiểu sử đã lọc, tránh lọc hai lần
  d.look = {
    skin: isColor(look.skin) ? look.skin : '#e8b98f', hair: isColor(look.hair) ? look.hair : '#3a2a1a',
    shirt: isColor(look.shirt) ? look.shirt : '#3a7bd5', pants: isColor(look.pants) ? look.pants : '#333344',
    hat: (d.look && own(HATS, d.look.hat) && d.hats.includes(d.look.hat)) ? d.look.hat : 'none',
  };
  if (!walkableBox(d.x, d.y)) { d.x = CX + 3.5; d.y = CY + 3.5; }
  dirty = true;
  const c = { id: 'p' + (nextId++), ws, d, dir: 'down', moving: false, lastMove: Date.now(), moveBudget: LIMIT.moveBurst, lastChat: 0, lastOoc: 0, lastAct: 0 };
  online.set(c.id, c);
  send(ws, {
    t: 'welcome', id: c.id, token, name: d.name, account: opts.account || null, w: W, h: H,
    map: Array.from(map, v => String.fromCharCode(65 + v)).join(''),
    houses, lamps, items: ITEMS, hats: HATS, speed: SPEED,
    rooms: rooms.map(r => ({ x0: r.x0, y0: r.y0, w: r.w, h: r.h, name: r.name, theme: r.theme, grid: Array.from(r.grid, v => String.fromCharCode(65 + v)).join(''), furn: r.furn, mat: r.mat, door: r.door })),
    ix: IX, rgap: RGAP, dash: { max: LIMIT.dashMax, cd: LIMIT.dashCooldownMs },
    dayMs: DAY_MS, serverTime: Date.now(), start: START,
    me: { x: d.x, y: d.y },
    players: [...online.values()].map(publicInfo),
    npcs: npcs.map(n => ({ id: n.id, name: n.name, role: n.role, look: n.look })),
  });
  sendInv(c);
  broadcast({ t: 'pjoin', p: publicInfo(c) }, c);
  broadcast({ t: 'chat', k: 'sys', text: `${name} đã đặt chân vào thế giới.` });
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
      c.moveBudget = Math.min(LIMIT.moveBurst, c.moveBudget + SPEED * 1.2 * (now - c.lastMove) / 1000);
      c.lastMove = now;
      const dist = Math.hypot(x - c.d.x, y - c.d.y);
      if (dist > c.moveBudget || !pathClear(c.d.x, c.d.y, x, y)) {
        send(c.ws, { t: 'correct', x: c.d.x, y: c.d.y });
      } else { c.d.x = x; c.d.y = y; c.moveBudget -= dist; }
      c.dir = ['up', 'down', 'left', 'right'].includes(m.dir) ? m.dir : c.dir;
      c.moving = !!m.moving;
      break;
    }
    case 'dash': { // lướt nhanh: kiểm tra thời gian hồi, quãng đường và đường đi không xuyên vật cản
      if (typeof m.x !== 'number' || typeof m.y !== 'number' || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
      const dist = Math.hypot(m.x - c.d.x, m.y - c.d.y);
      if (now - (c.lastDash || 0) < LIMIT.dashCooldownMs || dist > LIMIT.dashMax + 1 || !pathClear(c.d.x, c.d.y, m.x, m.y)) {
        send(c.ws, { t: 'correct', x: c.d.x, y: c.d.y }); return;
      }
      const x0 = c.d.x, y0 = c.d.y;
      c.d.x = m.x; c.d.y = m.y; c.lastDash = now; c.lastMove = now;
      sendNear(c, 30, { t: 'fx', k: 'dash', id: c.id, x: x0, y: y0, x1: m.x, y1: m.y });
      break;
    }
    case 'exit': { // ra khỏi nhà: phải đứng trên/gần thảm cửa
      const r = roomAt(c.d.x);
      if (!r || Math.hypot(c.d.x - (r.mat[0] + 0.5), c.d.y - (r.mat[1] + 0.5)) > 1.6) return;
      teleport(c, r.door[0] + 0.5, r.door[1] + 1.65);
      break;
    }
    case 'chat': handleChat(c, cleanText(m.text, 220)); break;
    case 'act':
      if (!Number.isInteger(m.x) || !Number.isInteger(m.y)) return;
      handleAct(c, m.x, m.y); break;
    case 'talk': {
      const n = npcs.find(n => n.id === m.id);
      if (!n || Math.hypot(n.x - c.d.x, n.y - c.d.y) > 2.8) return;
      n.dir = Math.abs(c.d.x - n.x) > Math.abs(c.d.y - n.y) ? (c.d.x > n.x ? 'right' : 'left') : (c.d.y > n.y ? 'down' : 'up');
      n.wait = 4;
      send(c.ws, { t: 'dialog', id: n.id, name: `${n.name} · ${n.role}`, text: n.lines[Math.floor(Math.random() * n.lines.length)], shop: !!n.shop });
      break;
    }
    case 'sell': {
      if (!nearShop(c) || !own(ITEMS, m.item)) return;
      const have = own(c.d.inv, m.item) && Number.isSafeInteger(c.d.inv[m.item]) ? c.d.inv[m.item] : 0;
      const q = Math.min(have, Math.max(1, Number.isSafeInteger(m.qty) ? m.qty : 1));
      if (q <= 0) return;
      c.d.inv[m.item] -= q; c.d.gold += q * ITEMS[m.item].price; dirty = true;
      sys(c, `Đã bán ${q} ${ITEMS[m.item].name} được ${q * ITEMS[m.item].price} vàng.`);
      sendInv(c);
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

function handleAct(c, x, y) {
  const now = Date.now();
  if (now - c.lastAct < 550) return;
  if (Math.hypot(x + 0.5 - c.d.x, y + 0.5 - c.d.y) > 2.2) return;
  c.lastAct = now;
  const t = tileAt(x, y);
  const gain = (item, n = 1) => {
    c.d.inv[item] = (c.d.inv[item] || 0) + n; dirty = true; sendInv(c);
    send(c.ws, { t: 'fx', x, y, k: 'pop', i: ITEMS[item].icon });
  };
  const setTile = (v, back, after) => {
    map[idx(x, y)] = v; broadcast({ t: 'tile', x, y, v });
    if (back !== undefined) regrow.push({ x, y, v: back, at: now + after });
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
      if (c.d.gold < INN_PRICE) return sys(c, `Cô Mận: "Ngủ trọ ${INN_PRICE} 🪙 một giấc cháu ạ. Hết tiền thì ngồi tạm sofa nghỉ chân nhé!"`);
      c.d.gold -= INN_PRICE; dirty = true; sendInv(c);
      send(c.ws, { t: 'fx', x, y, k: 'sleep' });
      sys(c, `Bạn trả ${INN_PRICE} 🪙 và ngủ một giấc thật ngon trong chăn ấm... 💤 Tỉnh dậy thấy khoẻ khoắn hẳn! ✨`);
    } else if (f) sys(c, FURN_TEXT[f[0]] || 'Một món đồ nội thất xinh xắn.');
  }
}

function teleport(c, x, y) {
  c.d.x = x; c.d.y = y; c.lastMove = Date.now(); c.moveBudget = LIMIT.moveBurst; c.moving = false; dirty = true;
  send(c.ws, { t: 'tp', x, y });
}
function enterRoom(c, r) {
  teleport(c, r.mat[0] + 0.5, r.mat[1] - 1 + 0.6);
  sys(c, `Bạn bước vào ${r.name}. ${r.desc} (Bước lên thảm ở cửa để ra ngoài.)`);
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
    default: sys(c, 'Lệnh không tồn tại. Gõ /help để xem danh sách lệnh.');
  }
}

// ---------------- Vòng lặp server ----------------
let last = Date.now();
setInterval(() => {
  const now = Date.now();
  tickNpcs((now - last) / 1000); last = now;
  for (let i = regrow.length - 1; i >= 0; i--) {
    const r = regrow[i];
    if (now < r.at) continue;
    regrow.splice(i, 1);
    const occupied = [...online.values()].some(c => Math.floor(c.d.x) === r.x && Math.floor(c.d.y - 0.1) === r.y);
    if (occupied) { r.at = now + 5000; regrow.push(r); continue; }
    map[idx(r.x, r.y)] = r.v; broadcast({ t: 'tile', x: r.x, y: r.y, v: r.v });
  }
  if (!online.size) return;
  const r2 = v => Math.round(v * 100) / 100;
  broadcast({
    t: 's',
    p: [...online.values()].map(c => [c.id, r2(c.d.x), r2(c.d.y), c.dir, c.moving ? 1 : 0]),
    n: npcs.map(n => [n.id, r2(n.x), r2(n.y), n.dir, n.moving ? 1 : 0]),
  });
}, 100);

process.on('SIGINT', () => { persist(true); setTimeout(() => process.exit(0), 300); });
process.on('SIGTERM', () => { persist(true); setTimeout(() => process.exit(0), 300); });

// HOST=0.0.0.0 chỉ nghe IPv4; để trống sẽ nghe mọi địa chỉ của máy (gồm cả IP trong mạng LAN).
const listenArgs = process.env.HOST ? [PORT, process.env.HOST] : [PORT];
server.listen(...listenArgs, () => {
  if (migrated) { persist(true); console.log('📦 Đã chuyển dữ liệu nhân vật từ players.json sang database data/game.db'); }
  console.log(`🗄️  Dữ liệu lưu tại: ${db ? DB_FILE + ' (SQLite)' : SAVE_FILE + ' (JSON)'} · xem tại http://localhost:${PORT}/admin`);
  console.log(`🌍 Thế giới đang chạy tại http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) {
    if (a.family === 'IPv4' && !a.internal) console.log(`📡 Người cùng mạng Wi-Fi/LAN vào bằng: http://${a.address}:${PORT}`);
  }
});
})(window.__require, window.__process, '');
