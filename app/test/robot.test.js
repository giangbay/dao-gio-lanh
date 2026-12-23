// Robot trả lời khách: chỉ nói điều có thật trong menu và thông tin quán, không biết thì nói không biết.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CAFE } from "../src/cafe.js";
import { robotReply } from "../src/tour/robotTalk.js";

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
    assert.equal(reply.chips[0].add.name, "Cà phê muối");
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
  assert.match(robotReply("cà phê muối", { menu: [], isOpenNow: false }).text, /menu/i);
});
