// Phần giới thiệu của từng nhóm món, viết lại từ các bài blog của quán. Giá và số món lấy từ menu nên không ghi ở đây.
// notes và pick dùng tên món trong đường dẫn (tra-gung); món đã gỡ khỏi menu thì dòng đó tự ẩn.
import { ADDRESS, CLOSES, OPENS, TOPPING_PRICE } from "./cafe.js";
import { slugifyMenuName } from "../menuSlug.js";

const GUIDES = {
  coffee: {
    lead: "Từ ly đen đậm không sữa tới ly cà phê muối phủ lớp kem mặn béo. Chưa biết gọi gì, bạn chọn theo độ đậm và độ ngọt.",
    notes: {
      "ca-phe-den": "Đắng, đậm, không sữa",
      "ca-phe-nau": "Đậm, có sữa đặc cho dịu",
      "bac-xiu": "Nhiều sữa, ít cà phê",
      "ca-phe-muoi": "Lớp kem mặn béo phủ trên",
      coldbrew: "Ủ lạnh, vị nhẹ và trong",
    },
    pickTitle: "Chọn ly cà phê nào?",
    pick: [
      ["Thích vị đắng, đậm, không sữa", ["ca-phe-den"]],
      ["Muốn đậm nhưng có sữa cho dịu", ["ca-phe-nau"]],
      ["Mới uống cà phê, thích ngọt và béo", ["bac-xiu"]],
      ["Muốn thử lớp kem mặn béo", ["ca-phe-muoi"]],
      ["Ngại vị đắng, thích uống lạnh", ["coldbrew"]],
    ],
    faq: [
      ["Cà phê muối là gì?", "Là cà phê có lớp kem pha chút muối phủ lên trên. Vị mặn nhẹ làm cà phê bớt gắt."],
      ["Bạc xỉu khác cà phê nâu thế nào?", "Bạc xỉu có nhiều sữa hơn hẳn nên ngọt và béo hơn. Cà phê nâu là cà phê pha với sữa đặc, vẫn đậm vị cà phê."],
      ["Coldbrew khác cà phê đen ra sao?", "Coldbrew ủ lạnh nhiều giờ thay vì pha nóng, nên thường nhẹ và ít đắng hơn."],
    ],
    posts: ["ca-phe-muoi-bac-xiu-ca-phe-nau", "ca-phe-muoi-la-gi", "bac-xiu-la-gi", "cold-brew-cafe-448"],
  },
  juice: {
    lead: "Cam, bưởi, chanh leo, dứa cho người thích chua thanh; táo, lê, dưa hấu cho người thích ngọt dịu. Nước ép loãng và thanh, uống không bị no.",
    notes: {
      "nuoc-ep-dua-hau": "Ngọt dịu, dễ uống",
      "nuoc-ep-mix": "Nhiều vị quả trong một ly",
      "nuoc-ep-tao": "Ngọt dịu, dễ uống",
      "nuoc-ep-oi": "Thơm đậm",
      "nuoc-ep-cam": "Chua thanh",
      "nuoc-ep-buoi": "Chua thanh",
      "nuoc-ep-le": "Ngọt dịu",
      "nuoc-ep-chanh-leo": "Chua thanh, tỉnh người",
      "nuoc-ep-dua": "Chua thanh",
      "nuoc-ep-luu": "Chua ngọt, màu đỏ đẹp",
    },
    pickTitle: "Chọn nước ép nào?",
    pick: [
      ["Thích chua thanh, tỉnh người", ["nuoc-ep-cam", "nuoc-ep-buoi", "nuoc-ep-chanh-leo", "nuoc-ep-dua"]],
      ["Thích ngọt dịu, không ăn được chua", ["nuoc-ep-tao", "nuoc-ep-le", "nuoc-ep-dua-hau"]],
      ["Muốn vị lạ hơn một chút", ["nuoc-ep-oi", "nuoc-ep-luu"]],
      ["Muốn nhiều vị trong một ly", ["nuoc-ep-mix"]],
      ["Muốn món nhẹ tiền nhất", ["nuoc-chanh"]],
    ],
    faq: [
      ["Nước ép hay sinh tố?", "Nước ép chỉ lấy phần nước nên thanh và loãng, uống nhanh. Sinh tố xay cả thịt quả nên đặc và no hơn."],
      ["Nước ép mix gồm những quả gì?", "Tuỳ hôm. Muốn biết hôm đó mix quả nào, bạn hỏi ở quầy hoặc ghi vào đơn."],
    ],
    posts: ["nuoc-ep-trai-cay-tay-son", "sinh-to-tay-son-cafe-448", "goi-mon-cho-nhom-4-nguoi-tay-son"],
  },
  smoothie: {
    lead: "Sinh tố xay cả thịt quả nên đặc và no hơn nước ép, hợp buổi trưa hoặc xế chiều khi bạn hơi đói mà chưa muốn ăn bữa.",
    notes: {
      "sinh-to-bo": "Béo, đặc, no lâu",
      "sinh-to-chuoi": "Ngọt tự nhiên, dễ uống",
      "sinh-to-dau": "Chua ngọt",
      "sinh-to-xoai": "Ngọt tự nhiên, dễ uống",
      "sinh-to-viet-quat": "Hơi chua, màu tím đậm",
      "chanh-tuyet": "Mát, chua, sảng khoái",
    },
    pickTitle: "Chọn sinh tố nào?",
    pick: [
      ["Muốn béo, đặc, no lâu", ["sinh-to-bo"]],
      ["Thích ngọt tự nhiên, dễ uống", ["sinh-to-chuoi", "sinh-to-xoai"]],
      ["Thích chua ngọt", ["sinh-to-dau", "sinh-to-viet-quat"]],
      ["Muốn mát và tỉnh người", ["chanh-tuyet"]],
    ],
    faq: [
      ["Chanh tuyết là món gì?", "Thường là chanh xay với đá thành lớp tuyết mịn, vị chua và mát."],
      ["Buổi tối uống sinh tố được không?", "Được. Sinh tố không có cà phê, nên hợp với người ngại mất ngủ."],
    ],
    posts: ["sinh-to-tay-son-cafe-448", "do-uong-it-caffeine-buoi-toi", "nuoc-ep-trai-cay-tay-son"],
  },
  tea: {
    lead: "Từ trà chanh dễ uống tới trà Thái béo ngọt và trà đào cam sả thơm sả. Hợp khi bạn đi cùng người không uống cà phê.",
    notes: {
      "tra-chanh": "Chua nhẹ, dễ uống",
      "tra-hoa-cuc": "Nhẹ, thơm hoa, không gắt",
      "tra-dau": "Chua ngọt vị dâu",
      "tra-gung": "Cay ấm của gừng",
      "tra-thai-xanh": "Béo, ngọt, nền trà xanh",
      "tra-thai-do": "Béo, ngọt, nền trà đen đậm",
      "tra-dao-cam-sa": "Chua ngọt, thơm sả, có miếng đào",
    },
    pickTitle: "Chọn ly trà nào?",
    pick: [
      ["Muốn một ly trái cây, chua ngọt, nhiều vị", ["tra-dao-cam-sa"]],
      ["Thích béo, ngọt như trà sữa", ["tra-thai-do", "tra-thai-xanh"]],
      ["Muốn ly dễ uống để ngồi lâu", ["tra-chanh", "tra-dau"]],
      ["Cần vị ấm cho ngày lạnh", ["tra-gung"]],
      ["Muốn vị nhẹ, dịu, uống buổi tối", ["tra-hoa-cuc"]],
    ],
    faq: [
      ["Trà Thái xanh và trà Thái đỏ khác nhau ở đâu?", "Khác ở lá trà nền. Trà Thái đỏ thường pha từ trà đen, màu cam đỏ, hậu chát nhẹ. Trà Thái xanh pha từ trà xanh, vị thanh hơn một chút."],
      ["Trà gừng có cay không?", "Có vị cay ấm nhẹ. Ngại cay, bạn nhờ quầy pha nhẹ tay gừng."],
      ["Muốn uống nóng thì sao?", "Bạn hỏi quán khi gọi món, hoặc ghi “uống nóng” vào ghi chú của đơn."],
    ],
    posts: ["tra-dao-cam-sa-tra-thai-tay-son", "tra-gung-tra-hoa-cuc-ngay-lanh", "do-uong-it-caffeine-buoi-toi"],
  },
  yogurt: {
    lead: "Hai món gọi kèm để ngồi lâu hơn: sữa chua mát, chua nhẹ và hướng dương cho cả nhóm cùng nhâm nhi.",
    notes: { "sua-chua": "Chua nhẹ, mát, ăn bằng thìa", "huong-duong": "Cắn hạt nói chuyện" },
    pickTitle: "Gọi món nào kèm đồ uống?",
    pick: [
      ["Muốn ăn nhẹ, mát", ["sua-chua"]],
      ["Đi nhóm, ngồi lâu", ["huong-duong"]],
    ],
    faq: [
      ["Gọi kèm với đồ uống nào thì hợp?", "Hướng dương hay đi cùng trà gừng hoặc cà phê nâu. Sữa chua hợp với nước ép cam hoặc trà hoa cúc."],
      ["Đi nhóm đông nên gọi mấy phần hướng dương?", "Thường một hoặc hai phần chung cả nhóm là đủ."],
    ],
    posts: ["sua-chua-huong-duong-nham-nhi", "goi-mon-cho-nhom-4-nguoi-tay-son", "tra-gung-tra-hoa-cuc-ngay-lanh"],
  },
};

/** Phần giới thiệu của nhóm, đã ghép với các món đang có trên menu. */
export function guideOf(category, items) {
  const guide = GUIDES[category.value];
  const bySlug = new Map(items.map((item) => [slugifyMenuName(item.name), item]));
  return {
    ...guide,
    noteOf: (item) => guide.notes[slugifyMenuName(item.name)] ?? "",
    pick: guide.pick
      .map(([need, slugs]) => ({ need, items: slugs.map((slug) => bySlug.get(slug)).filter(Boolean) }))
      .filter((row) => row.items.length > 0),
    faq: [
      ...guide.faq,
      ["Đặt trước trên web được không?", `Được. Web nhận đơn từ ${OPENS} đến ${CLOSES} mỗi ngày. Bạn ghé ${ADDRESS}, trả tiền và nhận món ở quầy, quán chưa giao tận nơi.`],
      ["Thêm topping vào thì tính thế nào?", `Mỗi phần topping thêm ${TOPPING_PRICE.toLocaleString("vi-VN")}đ. Khi đặt trên web, bạn chọn số phần ngay trong giỏ hàng.`],
    ],
  };
}
