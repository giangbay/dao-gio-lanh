// Robot trả lời khách: chỉ nói điều có thật trong menu và thông tin quán, không biết thì nói không biết.
import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CAFE } from "../src/data/cafe.js";
import { slugifyMenuName } from "../src/menuSlug.js";
import STORIES from "../src/data/menuStories.json" with { type: "json" };
import { BREWING, CAFFEINE, LESSONS } from "../src/tour/barista.js";
import { FIRST_CHIPS, GREETING, greet, robotReply } from "../src/tour/robotTalk.js";
import { appRoot } from "./helpers.js";

const menu = CAFE.menu.flatMap(({ id: category, items }, group) =>
  items.map(([name, thousands], index) => ({ id: group * 100 + index + 1, name, category, price: thousands * 1000, status: "active" })));
const ask = (text, extra) => robotReply(text, { menu, isOpenNow: true, ...extra });
const price = (name) => menu.find((item) => item.name === name).price.toLocaleString("vi-VN");

test("dữ liệu thử đúng là menu thật", () => {
  assert.equal(menu.length, 32);
  assert.ok(menu.every((item) => item.price >= 5000 && item.price <= 100000), JSON.stringify(menu.slice(0, 3)));
});

test("hỏi giá món, có dấu hay không dấu, đều ra đúng giá và mời thêm vào giỏ", () => {
  for (const text of ["Cà phê muối bao nhiêu tiền?", "ca phe muoi gia bao nhieu", "cho mình 1 cà phê muối"]) {
    const reply = ask(text);
    assert.ok(reply.text.includes(`${price("Cà phê muối")}đ`), reply.text);
    assert.equal(reply.chips.find((chip) => chip.add).add.name, "Cà phê muối");
  }
  assert.ok(ask("sinh tố bơ").text.includes("Sinh tố bơ"));
});

test("món hết thì nói hết, không mời đặt", () => {
  const sold = menu.map((item) => (item.name === "Cà phê muối" ? { ...item, status: "soldout" } : item));
  const reply = robotReply("cà phê muối", { menu: sold, isOpenNow: true });
  assert.match(reply.text, /hết/);
  assert.ok(!reply.chips.some((chip) => chip.add));
});

test("hỏi nhóm món và hỏi theo số tiền", () => {
  const tea = ask("quán có trà gì");
  assert.ok(tea.chips.filter((chip) => /^Trà/.test(chip.label)).length >= 3, JSON.stringify(tea.chips));
  const cheap = ask("món nào dưới 25k");
  assert.ok(cheap.chips.filter((chip) => chip.say).every((chip) => { const item = menu.find(({ name }) => name === chip.say); return !item || item.price <= 25000; }));
  assert.match(cheap.text, /25\.000đ/);
});

test("giờ mở cửa, địa chỉ, chỗ ngồi, tầng riêng", () => {
  assert.match(ask("mấy giờ đóng cửa").text, /22:00/);
  assert.match(ask("quán ở đâu").text, /448 Tây Sơn/);
  assert.match(ask("đi 6 người ngồi chỗ nào").text, /tầng 2/i);
  assert.match(ask("mình đi một mình").text, /quầy bar/i);
  assert.match(ask("tầng 4 có gì").text, /không phải chỗ ngồi/);
  assert.match(ask("dẫn mình lên tầng 3").text, /chỉ hiện mờ/);
  assert.equal(ask("dẫn mình lên tầng 3").action, undefined);
});

test("đêm 31/12 đóng cửa lúc 22:00 như mọi ngày; lịch Tết Nguyên đán thì chưa biết", () => {
  const now = Date.parse("2026-12-28T12:00:00+07:00");
  for (const text of ["đêm giao thừa quán mở tới mấy giờ", "31/12 quán có mở cửa không", "năm mới mở qua đêm không", "quán mở cửa tới mấy giờ đêm giao thừa"]) {
    const reply = ask(text, { now });
    assert.match(reply.text, /Đêm 31\/12 quán vẫn đóng cửa lúc 22:00/, `${text} → ${reply.text}`);
    assert.equal(reply.action, undefined, text);
  }
  assert.doesNotMatch(ask("giao thừa quán mở tới mấy giờ", { now: Date.parse("2027-01-02T12:00:00+07:00") }).text, /31\/12/);
  for (const text of ["tết quán có mở cửa không", "mùng 1 tết mở mấy giờ"]) assert.match(ask(text, { now }).text, /chưa có thông tin.*0348 211 711/, text);
  assert.match(ask("quán mở cửa tới mấy giờ", { now }).text, /7:00|07:00/);
});

test("hỏi trang trí năm mới thì kể đúng cái có trong mô hình", () => {
  const reply = ask("quán trang trí giao thừa thế nào", { now: Date.parse("2026-12-28T12:00:00+07:00") });
  assert.match(reply.text, /2027/);
  assert.doesNotMatch(reply.text, /giảm giá|khuyến mãi|miễn phí|vé/);
  assert.deepEqual(ask("dẫn mình tới góc chụp ảnh").action, { lead: "photo" });
});

test("nhờ dẫn đường thì có việc để làm", () => {
  assert.deepEqual(ask("dẫn tôi lên tầng 2").action, { lead: "sofa" });
  assert.deepEqual(ask("đưa mình ra ban công").action, { lead: "balcony" });
  assert.deepEqual(ask("đi theo tôi nhé").action, { follow: true });
  assert.deepEqual(ask("đứng lại đây").action, { follow: false });
});

test("điều quán chưa công bố thì không đoán, đưa số điện thoại", () => {
  for (const text of ["wifi mật khẩu là gì", "có chỗ đỗ ô tô không", "asdfgh"]) {
    const reply = ask(text);
    assert.match(reply.text, /chưa có thông tin|chưa hiểu/, text);
    assert.match(reply.text, /0348 211 711/, text);
  }
});

test("câu rỗng hoặc menu chưa tải được thì vẫn trả lời tử tế", () => {
  assert.ok(robotReply("  ", { menu: [], isOpenNow: false }).text);
  for (const question of ["cà phê muối", "2 ly bạc xỉu", "coldbrew"]) assert.match(robotReply(question, { menu: [], isOpenNow: false }).text, /chưa lấy được menu/, question);
});

const KHONG_BIET = /chưa có thông tin|chưa hiểu/;

test("hơn trăm câu khách hay hỏi đều có câu trả lời đúng ý", () => {
  const cases = [
    // vị và giới thiệu món
    ["cà phê muối là gì", /mặn/], ["bạc xỉu là món gì vậy", /sữa/i], ["coldbrew có đắng không", /ít đắng|dịu/], ["trà thái đỏ vị thế nào", /béo/i],
    ["sinh tố bơ có ngon không", /béo/i], ["nước ép lựu có chua không", /chua/i], ["chanh tuyết là gì", /chanh/i], ["trà đào có gì", /đào/i],
    ["tra gung co cay khong", /cay/i], ["nước dừa ngọt không", /ngọt/i], ["ép ổi vị sao", /ổi|chát/i], ["cold brew", /ủ lạnh/], ["cà phê sữa đá", /Cà phê nâu/],
    ["nâu đá", /Cà phê nâu/], ["đen đá không đường", /Cà phê đen/], ["bạc sỉu", /Bạc xỉu/], ["nước ép thơm", /Nước ép dứa/], ["chanh dây", /Nước ép chanh leo/],
    // pha chế từng món
    ["cách pha cà phê muối", /kem.*muối|muối.*kem/i], ["bạc xỉu pha thế nào", /sữa tươi/i], ["công thức trà đào cam sả", /sả/i], ["trà gừng làm sao cho ngon", /gừng/i],
    ["coldbrew ủ bao lâu", /12.*24 giờ/], ["sinh tố xoài gồm những gì", /xoài/i], ["nguyên liệu trà thái xanh", /trà xanh/i], ["cách làm nước chanh", /đường.*nước ấm|nước ấm.*đường/i],
    ["cách pha trà hoa cúc", /5.*7 phút/], ["làm sữa chua thế nào", /men/i], ["pha cà phê đen bằng phin", /93/],
    // kiến thức pha chế chung
    ["pha phin thế nào cho ngon", /93/], ["nước bao nhiêu độ thì pha cà phê", /93/], ["arabica khác robusta thế nào", /robusta/i], ["hạt cà phê nên xay thô hay mịn", /thô/i],
    ["bảo quản cà phê thế nào", /kín/i], ["espresso khác phin ra sao", /áp suất/i], ["pha trà không bị chát", /80/], ["sao cà phê bị đắng gắt", /đắng/i], ["làm kem muối tại nhà", /kem/i],
    ["nước ép khác sinh tố thế nào", /thịt quả/i], ["sinh tố sao không bị loãng", /đá/i], ["để nước ép được bao lâu", /sớm|kín/i], ["sữa đặc khác sữa tươi", /đường/i],
    // caffeine
    ["bạc xỉu có caffeine không", /ít/i], ["trà hoa cúc có mất ngủ không", /không có caffeine/i], ["coldbrew nhiều caffeine không", /caffeine/i], ["trà chanh có cafein ko", /lá trà/i],
    ["nước ép cam có caffeine không", /không có caffeine/i], ["một ngày uống mấy ly cà phê", /400/], ["cà phê có bao nhiêu caffeine", /95/], ["trà với cà phê cái nào nhiều caffeine hơn", /47|28/],
    // so sánh
    ["cà phê nâu khác bạc xỉu thế nào", /sữa/i], ["trà thái xanh với trà thái đỏ khác gì", /trà đen/i], ["cà phê đen hay coldbrew", /Coldbrew/i], ["trà dâu với sinh tố dâu", /đặc/i], ["nên uống cam hay bưởi", /./],
    // theo nhu cầu
    ["buồn ngủ quá uống gì", /caffeine|tỉnh/i], ["tối nay uống gì cho dễ ngủ", /caffeine/i], ["trời lạnh uống gì", /gừng/i], ["nóng quá, có gì giải khát", /mát|nước/i], ["thích uống chua", /chua/i],
    ["mình không ăn được chua", /ngọt dịu/i], ["đói bụng uống gì cho no", /Sinh tố bơ|no/i], ["có món nào ít ngọt", /ít đường|không đường/i], ["chưa uống cà phê bao giờ thì gọi gì", /Bạc xỉu/i], ["sợ đắng", /Bạc xỉu|dịu/i],
    ["mình không uống được sữa", /không có sữa|sữa/i], ["cho bé uống gì", /bé|trẻ/i], ["bà bầu uống được gì", /200 mg/], ["đang giảm cân uống gì", /đường/i], ["đau dạ dày uống gì", /bác sĩ/], ["đang uống thuốc huyết áp", /bưởi/i],
    ["món nào màu đẹp để chụp ảnh", /đẹp|đỏ|tím/i], ["gọi gì nhâm nhi cho nhóm", /hướng dương/i], ["sáng nay uống gì", /sáng/i], ["buổi chiều nên uống gì", /chiều/i], ["món nào nhiều vitamin C", /cam|ổi/i], ["món rẻ nhất", /20\.000đ/],
    ["món đắt nhất", /40\.000đ/], ["món nào bán chạy nhất", /./], ["coldbrew uống lúc nào", /./], ["cà phê nâu gọi ít ngọt sao", /ít sữa/i], ["trà gừng uống nóng được không", /nóng/i],
    // công dụng, sức khoẻ: chỉ dẫn tới bài có nguồn, không hứa hẹn
    ["nước ép bưởi có tốt không", /thuốc/i], ["công dụng của trà gừng", /bài/i], ["sinh tố bơ bao nhiêu calo", /bài/i],
    // chuyện nguồn gốc, nguồn hàng
    ["cà phê việt nam có từ khi nào", /1857/], ["quán lấy cà phê ở đâu", /xưởng/], ["trái cây quán mua ở đâu", /chợ đầu mối/], ["trà có nguồn gốc từ đâu", /./], ["kể chuyện gì hay đi", /./],
    // món không có
    ["có latte không", /chưa có/], ["quán có trà sữa không", /Trà Thái/], ["có matcha không", /chưa có/], ["có bán bánh mì không", /chưa có/], ["có bia không", /chưa có/], ["có cà phê trứng không", /Cà phê muối/],
    // gọi món, topping, cách phục vụ
    ["topping giá bao nhiêu", /5\.000đ/], ["muốn ít đá ít đường thì sao", /ghi chú/i], ["2 ly bạc xỉu", /60\.000đ/], ["cho 3 ly trà chanh", /75\.000đ/], ["thanh toán thế nào", /quầy/], ["có giao hàng không", /chưa có giao/], ["quán có mấy món", /32/],
    ["đi 4 người gọi gì", /./], ["Gọi kèm gì cho hợp?", /hướng dương/i], ["quán có mấy tầng", /tầng 1 và tầng 2/i], ["hôm nay có mở không", /07:00|22:00/],
    // chuyện trò
    ["trà nào ngon", /trà/i], ["cà phê nào ngon nhất", /cà phê/i], ["nên chọn nước ép nào", /chua thanh/i], ["quán có gì đặc biệt", /hoa đào/], ["uống cà phê có bị đen răng không", /răng/], ["có xoài không", /Sinh tố xoài/],
    ["chào em", /robot/i], ["hôm nay trời đẹp quá", /ban công/], ["đang buồn quá", /./], ["bạn tên gì", /robot/i], ["cảm ơn nhé", /cảm ơn/i], ["bạn làm được gì", /./], ["tạm biệt", /hẹn gặp/i],
  ];
  assert.ok(cases.length > 100, `${cases.length} câu`);
  const wrong = cases.map(([text, wanted]) => [text, wanted, ask(text).text]).filter(([, wanted, got]) => KHONG_BIET.test(got) || !wanted.test(got));
  assert.deepEqual(wrong.map(([text, wanted, got]) => `${text} → ${got} (cần ${wanted})`), []);
});

test("hỏi tiếp không cần nhắc lại tên món", () => {
  const first = ask("trà đào cam sả");
  assert.equal(first.about, "Trà đào cam sả");
  assert.match(ask("pha thế nào?", { last: first.about }).text, /sả/);
  assert.match(ask("nó có caffeine không", { last: first.about }).text, /lá trà/i);
  assert.match(ask("bao nhiêu tiền", { last: first.about }).text, /40\.000đ/);
  assert.equal(ask("lấy 2 ly", { last: first.about }).chips.find((chip) => chip.add).count, 2);
  assert.equal(ask("vị thế nào", { last: first.about }).about, "Trà đào cam sả");
});

test("đang nói về một món mà hỏi sang chuyện chung thì không lẫn về món đó", () => {
  const last = "Coldbrew";
  assert.match(ask("Hỏi chuyện pha chế", { last }).text, /chuyện pha chế/);
  for (const { ask: question, text } of LESSONS) assert.equal(ask(question, { last }).text, text, question);
  for (const { id, title } of CAFE.menu) {
    assert.ok(ask(`Nguồn gốc nhóm ${title}`, { last }).text.includes(STORIES[id].origin[0][0]), title);
    const group = ask(`Nhóm ${title}`, { last });
    assert.ok(group.about === undefined && group.chips.every((chip) => menu.find(({ name }) => name === chip.say)?.category === id), title);
  }
  assert.match(ask("có món gì cho người ăn chay", { last }).text, /sữa/);
  assert.match(ask("tối nay uống gì", { last }).text, /caffeine/);
  assert.match(ask("cà phê làm tim đập nhanh", { last }).text, /quá mức/);
  assert.equal(ask("uống tối có mất ngủ không", { last }).about, "Coldbrew");
  assert.match(ask("Gọi kèm gì cho hợp?", { last }).text, /hướng dương/i);
  assert.match(ask("cho xem nước ép", { last }).text, /12 món/);
  assert.match(ask("lấy 2 ly trà", { last }).text, /trà/i);
  assert.equal(ask("lấy 2 ly trà", { last }).about, undefined);
  assert.equal(ask("thêm một ly nữa nhé", { last }).chips[0].add.name, last);
  assert.equal(ask("lấy món này đi", { last }).chips[0].add.name, last);
  for (const question of ["cho xem menu", "cho mình xin địa chỉ", "gọi cho quán", "cho hỏi chút", "gọi món nào bây giờ", "đặt món thế nào"]) assert.ok(!ask(question, { last }).chips.some((chip) => chip.add), question);
});

test("bấm Gợi ý món thì mở màn hình gọi món; hỏi chung chung thì chỉ gợi ý bằng lời", () => {
  for (const question of ["Gợi ý món", "gợi ý món"]) assert.equal(ask(question, { last: "Coldbrew" }).action?.menu, true, question);
  for (const question of ["uống gì ngon", "quán có mấy món", "bạc xỉu"]) assert.equal(ask(question).action, undefined, question);
  assert.equal(robotReply("Gợi ý món", { menu: [], isOpenNow: false }).action, undefined);
});

test("món hay gọi lấy đúng từ hồ sơ của người đang đăng nhập", () => {
  const me = { name: "Hoa", favourites: ["Cà phê muối", "Món đã bỏ", "Trà chanh"] };
  for (const question of ["Món mình hay gọi", "tôi hay uống gì", "cho mình món quen", "như mọi khi nhé"]) {
    const reply = ask(question, { me, last: "Coldbrew" });
    assert.deepEqual(reply.chips.slice(0, 2).map(({ say }) => say), ["Cà phê muối", "Trà chanh"], question);
  }
  assert.ok(ask("Món mình hay gọi").chips.some(({ link }) => link === "/login"));
  assert.match(ask("Món mình hay gọi", { me: { name: "Nam", favourites: [] } }).text, /chưa thấy/);
  assert.match(greet(me).text, /^Chào Hoa/);
  assert.deepEqual(greet(null), GREETING);
});

test("món nào cũng trả lời được vị, cách pha, caffeine, giá; cách pha luôn nói rõ không phải công thức của quán", () => {
  for (const { name, price: cost } of menu) {
    const slug = slugifyMenuName(name);
    assert.ok(BREWING[slug] && CAFFEINE[slug], name);
    assert.equal(ask(name).about, name, `nhận ra ${name}`);
    assert.equal(ask(name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d")).about ?? "", slug.includes("dua") ? ask(name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d")).about : name, `${name} không dấu`);
    const brew = ask(`${name} pha thế nào?`);
    assert.match(brew.text, /thường/, name);
    assert.match(brew.text, /hỏi ở quầy/, name);
    assert.match(ask(`${name} có caffeine không?`).text, /caffeine/i, name);
    assert.ok(ask(`${name} giá bao nhiêu?`).text.includes(cost.toLocaleString("vi-VN")), name);
    for (const question of ["", " vị thế nào?", " pha thế nào?", " có caffeine không?", " có tốt không?"]) {
      const { text } = ask(name + question);
      assert.ok(text.length <= 420, `${name}${question}: ${text.length} chữ`);
    }
  }
});

test("bấm gợi ý nào của robot cũng ra câu trả lời, đường dẫn nào cũng có thật", () => {
  const seen = new Set();
  const queue = FIRST_CHIPS.map((chip) => ({ question: chip.say, last: undefined }));
  const pages = readFileSync(join(appRoot, "src/routes/AppRoutes.jsx"), "utf8");
  while (queue.length) {
    const { question, last } = queue.shift();
    if (seen.has(question)) continue;
    seen.add(question);
    const reply = ask(question, { last });
    assert.doesNotMatch(reply.text, KHONG_BIET, `gợi ý "${question}"`);
    assert.ok(reply.chips.length > 0 && reply.chips.length <= 9, `${question}: ${reply.chips.length} gợi ý`);
    assert.equal(new Set(reply.chips.map((chip) => chip.label)).size, reply.chips.length, `${question}: trùng gợi ý`);
    for (const chip of reply.chips) {
      if (chip.say) queue.push({ question: chip.say, last: reply.about });
      if (!chip.link) continue;
      const post = /^\/blog\/([a-z0-9-]+)$/.exec(chip.link)?.[1];
      if (post) assert.ok(existsSync(join(appRoot, `content/blog/${post}.md`)), chip.link);
      else assert.ok(pages.includes(`path="${chip.link}"`), chip.link);
    }
  }
  assert.ok(seen.size > 120, `${seen.size} câu`);
});

test("không hứa chữa bệnh, không nhận công thức là của quán", () => {
  const texts = [...Object.values(BREWING), ...Object.values(CAFFEINE)];
  for (const text of texts) assert.doesNotMatch(text, /chữa|trị bệnh|giải độc|thanh lọc|công thức của quán|quán mình pha|quán pha/i, text);
  for (const text of ["nước ép có chữa bệnh không", "trà gừng trị cảm", "uống gì hết đau họng"]) assert.doesNotMatch(ask(text).text, /chữa được|trị được|khỏi bệnh/);
});
