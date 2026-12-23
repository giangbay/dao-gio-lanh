// Kiến thức pha chế để robot trả lời khách. Đây là cách làm phổ biến, KHÔNG phải công thức của Cafe 448.
// Con số lấy từ các bài blog của quán (web/content/blog, có ghi nguồn) và hướng dẫn pha phin, pha trà thông dụng.
// Sửa hay thêm ở đây thì chạy lại test/robot.test.js.

/** Cách pha thường gặp của từng món, theo tên món trong đường dẫn. */
export const BREWING = {
  "ca-phe-den": "thường pha phin: cho khoảng 15–25 g bột vào phin, nén nhẹ, rưới chút nước chừng 93°C để ủ 30–60 giây, rồi rót tiếp và chờ nhỏ giọt khoảng 4–5 phút.",
  "ca-phe-nau": "thường là cà phê phin pha đậm, nhỏ xuống ly đã có sẵn sữa đặc, khuấy đều từ đáy ly rồi mới thêm đá.",
  "bac-xiu": "thường lấy sữa đặc và sữa tươi làm nền, thêm một ít cà phê phin cho thơm. Sữa luôn nhiều hơn cà phê.",
  "ca-phe-muoi": "thường có ba lớp: sữa đặc dưới đáy, cà phê phin ở giữa, trên cùng là kem béo đánh bông với sữa và một chút muối.",
  coldbrew: "thường dùng bột xay thô, ngâm trong nước lạnh hoặc nước ở nhiệt độ phòng từ 12 đến 24 giờ, lọc bỏ bã rồi uống với đá.",
  "nuoc-ep-dua-hau": "thường chỉ cần bỏ vỏ, ép dưa hấu lấy nước rồi uống lạnh. Dưa chín đã ngọt nên hay không cần thêm đường.",
  "nuoc-dua": "thường chỉ chặt quả lấy nước rồi ướp lạnh. Uống nguyên vị là ngon nhất, không cần thêm đường.",
  "nuoc-chanh": "thường khuấy đường tan trong chút nước ấm trước, thêm nước cốt chanh, rồi mới cho nước lạnh và đá. Làm vậy đường không đọng dưới đáy.",
  "nuoc-ep-mix": "thường chọn một quả ngọt làm nền như táo hay dưa hấu, rồi thêm một quả chua như cam hay dứa cho cân vị.",
  "nuoc-ep-tao": "thường ép cả quả đã bỏ lõi. Ép xong vắt thêm vài giọt chanh thì nước táo đỡ ngả nâu.",
  "nuoc-ep-oi": "thường ép, hoặc xay ổi với chút nước rồi lọc bỏ hạt, nên nước hay hơi sánh. Khuấy đều trước khi uống.",
  "nuoc-ep-cam": "thường vắt cam nhẹ tay lấy nước. Nghiến mạnh vào phần cùi trắng thì nước dễ bị đắng.",
  "nuoc-ep-buoi": "thường bóc sạch vỏ lụa rồi mới ép, vì lớp màng trắng làm nước bưởi đắng hơn.",
  "nuoc-ep-le": "thường ép lê đã bỏ lõi và uống ngay. Vài giọt chanh giúp nước lê giữ màu lâu hơn.",
  "nuoc-ep-chanh-leo": "thường lấy ruột chanh leo khuấy với đường và nước, lọc bỏ hạt nếu thích. Quả rất thơm nên chỉ cần ít nước cốt.",
  "nuoc-ep-dua": "thường gọt sạch mắt dứa rồi ép. Dứa chín đã đủ ngọt, có người thêm xíu muối cho tròn vị.",
  "nuoc-ep-luu": "thường tách lấy hạt lựu rồi ép nhẹ. Ép quá tay làm dập nhân hạt thì nước dễ chát.",
  "sinh-to-bo": "thường xay thịt bơ chín với sữa và đá, thêm sữa đặc hoặc đường cho vừa miệng, vì bơ gần như không ngọt.",
  "sinh-to-chuoi": "thường xay chuối chín với sữa và đá. Chuối càng chín càng ngọt, nên nếm rồi hãy thêm đường.",
  "sinh-to-dau": "thường xay dâu với sữa hoặc sữa chua và đá, thêm chút ngọt để cân vị chua của dâu.",
  "sinh-to-xoai": "thường xay thịt xoài chín với sữa và đá. Xoài đã ngọt đậm nên cần rất ít đường.",
  "sinh-to-viet-quat": "thường xay việt quất cả vỏ với sữa hoặc sữa chua và đá. Màu tím nằm ở lớp vỏ của quả.",
  "chanh-tuyet": "thường xay nước cốt chanh, đường hoặc sữa đặc với thật nhiều đá, tới khi thành lớp tuyết mịn.",
  "tra-chanh": "thường để trà nền bớt nóng rồi mới cho nước cốt chanh, đường và đá. Cho chanh vào lúc trà quá nóng thì mất mùi thơm.",
  "tra-hoa-cuc": "thường hãm hoa khô trong nước vừa sôi khoảng 5–7 phút, đậy nắp cho giữ mùi. Vị cúc nhẹ nên thêm ít đường thôi.",
  "tra-dau": "thường pha trà nền với dâu dầm, mứt dâu hoặc siro dâu, thêm đá. Mỗi nơi dùng một kiểu.",
  "tra-gung": "thường dùng gừng tươi thái lát hoặc đập dập, hãm nước sôi, thêm đường hay mật ong. Hãm càng lâu càng cay.",
  "tra-thai-xanh": "thường pha đậm trà xanh kiểu Thái, hoà với sữa khi trà còn ấm, rồi rót lên đá.",
  "tra-thai-do": "thường pha trà đen thật đậm để không bị sữa lấn vị, hoà với sữa đặc, rồi rót lên đá.",
  "tra-dao-cam-sa": "thường đun sả lấy nước hãm trà, để nguội, rồi thêm nước đào ngâm, cam và miếng đào.",
  "sua-chua": "thường trộn sữa ấm với men cái, ủ ấm nhiều giờ cho đông lại, rồi để lạnh. Lúc ủ không nên xê dịch.",
  "huong-duong": "thường rang hạt chín đều, có nơi tẩm chút muối, rồi để nguội hẳn cho giòn.",
};

const LEAF = "trà lá có ít hơn cà phê: một tách 240 ml, trà đen khoảng 47 mg, trà xanh khoảng 28 mg.";
const NONE = "Món này không có caffeine, buổi tối gọi vẫn yên tâm.";
const HERB = "Pha thuần thì không có caffeine, hợp buổi tối. Có nơi pha thêm trà nền, nên nếu bạn rất nhạy thì hỏi ở quầy trước khi gọi.";
const none = (...slugs) => Object.fromEntries(slugs.map((slug) => [slug, NONE]));

/** Caffeine của từng món, tính chung theo nguyên liệu, không phải số đo ở quán. */
export const CAFFEINE = {
  "ca-phe-den": "Có caffeine, và đây là ly tỉnh nhất nhóm. Một tách cà phê pha máy lọc 240 ml có khoảng 95 mg; ly phin đậm và ít nước hơn nên con số sẽ khác.",
  "ca-phe-nau": "Có caffeine như cà phê đen, vì sữa đặc không làm bớt caffeine, chỉ làm ly uống êm hơn.",
  "bac-xiu": "Có caffeine nhưng thường ít hơn các ly cà phê khác, vì bạc xỉu dùng ít cà phê.",
  "ca-phe-muoi": "Có caffeine đủ như một ly cà phê, lớp kem chỉ làm vị dịu đi. Ai khó ngủ thì nên uống ban ngày.",
  coldbrew: "Vị nhẹ nhưng caffeine không hề ít, có khi còn nhiều hơn cà phê pha nóng. Bạn cứ tính là một ly cà phê đủ.",
  "tra-chanh": `Thường có caffeine vì nền là lá trà, nhưng ${LEAF}`,
  "tra-dau": `Thường có caffeine nếu pha trên lá trà, nhưng ${LEAF}`,
  "tra-thai-xanh": `Có caffeine vì pha từ lá trà, nhưng ${LEAF}`,
  "tra-thai-do": `Có caffeine, và thường là ly nhiều nhất nhóm trà vì trà đen pha đậm. Dù vậy ${LEAF}`,
  "tra-dao-cam-sa": `Có sả nên nhiều người tưởng không có trà, thật ra món này thường có caffeine từ lá trà. Nhưng ${LEAF}`,
  "tra-hoa-cuc": HERB,
  "tra-gung": HERB,
  ...none(
    "nuoc-ep-dua-hau", "nuoc-dua", "nuoc-chanh", "nuoc-ep-mix", "nuoc-ep-tao", "nuoc-ep-oi", "nuoc-ep-cam", "nuoc-ep-buoi", "nuoc-ep-le", "nuoc-ep-chanh-leo", "nuoc-ep-dua", "nuoc-ep-luu",
    "sinh-to-bo", "sinh-to-chuoi", "sinh-to-dau", "sinh-to-xoai", "sinh-to-viet-quat", "chanh-tuyet", "sua-chua", "huong-duong",
  ),
};

/** Bài viết có nguồn về từng món. */
export const articleOf = (slug) =>
  `/blog/${{ "bac-xiu": "bac-xiu-co-tot-khong", "ca-phe-muoi": "ca-phe-muoi-co-tot-khong", "huong-duong": "hat-huong-duong-cong-dung" }[slug] ?? `${slug}-cong-dung`}`;

/** Hai món hay bị so với nhau. */
export const PAIRS = [
  [["ca-phe-nau", "bac-xiu"], "Hai ly đều có cà phê và sữa đặc, khác ở tỉ lệ. Cà phê nâu lấy cà phê làm chính, đậm và đắng rõ. Bạc xỉu lấy sữa làm chính, ngọt béo, màu be nhạt."],
  [["ca-phe-den", "coldbrew"], "Hai ly đều không sữa. Cà phê đen pha nóng, đậm và đắng rõ. Coldbrew ủ lạnh nhiều giờ nên dịu, ít đắng, nhưng caffeine không hề ít hơn."],
  [["ca-phe-muoi", "bac-xiu"], "Bạc xỉu ngọt êm vì sữa hoà chung với cà phê. Cà phê muối có lớp kem mằn mặn phủ trên, vị nhiều tầng hơn."],
  [["ca-phe-muoi", "ca-phe-nau"], "Cả hai đều có cà phê đậm và sữa đặc. Cà phê muối thêm lớp kem béo mằn mặn ở trên, nên béo hơn và bớt gắt hơn cà phê nâu."],
  [["tra-thai-xanh", "tra-thai-do"], "Khác ở lá trà nền. Trà Thái đỏ thường pha từ trà đen, màu cam đỏ, đậm và hơi chát. Trà Thái xanh pha từ trà xanh, thanh hơn một chút."],
  [["tra-dau", "sinh-to-dau"], "Trà dâu trong và loãng, uống nhẹ. Sinh tố dâu xay cả quả nên đặc và no hơn."],
  [["tra-gung", "tra-hoa-cuc"], "Trà gừng cay ấm, hợp sáng lạnh và ngày mưa. Trà hoa cúc nhẹ, thơm hoa, hợp buổi tối."],
  [["nuoc-ep-cam", "nuoc-ep-buoi"], "Cam chua ngọt cân bằng, dễ uống. Bưởi thanh hơn, ít ngọt và hơi đắng ở cuối lưỡi. Ai đang uống thuốc thì chọn cam cho lành."],
];

/** Hỏi chung về pha chế, không nhắc tới một món cụ thể. post: bài blog nói kỹ hơn. */
export const LESSONS = [
  { ask: "Pha phin thế nào cho ngon?", when: /phin/, unless: /espresso|may pha/, text: "Tráng phin bằng nước nóng, cho 15–25 g bột, nén nhẹ. Rưới chút nước chừng 93°C, đợi 30–60 giây cho bột nở, rồi rót tiếp. Cà phê nhỏ giọt khoảng 4–5 phút là vừa: chảy nhanh quá thì nhạt, chậm quá thì đắng gắt." },
  { ask: "Nước bao nhiêu độ thì hợp?", when: /(bao nhieu|may) do\b|nhiet do|nuoc (soi|nong) (the nao|bao nhieu)/, text: "Cà phê hợp nước vừa sôi để lắng một chút, khoảng 92–96°C, thường lấy mốc 93°C. Trà đen, trà gừng và hoa cúc dùng nước gần sôi. Trà xanh thì nguội hơn, khoảng 80°C, để không bị chát." },
  { ask: "Arabica khác robusta thế nào?", when: /arabica|robusta|ca phe (che|voi)|loai hat/, text: "Arabica thơm và chua thanh. Robusta đắng đậm, nhiều caffeine hơn: hạt xanh có khoảng 1,2–2,4%, còn arabica khoảng 0,9–1,5%. Tây Nguyên trồng nhiều robusta nhất nước. Quán dùng hạt nào thì bạn hỏi ở quầy nhé.", post: ["Đọc bài về cà phê đen", "ca-phe-den-cong-dung"] },
  { ask: "Nên xay cà phê thô hay mịn?", when: /xay (tho|min|hat)|do xay|co xay|tho hay min/, text: "Tuỳ cách pha. Coldbrew ngâm lâu nên xay thô. Phin xay vừa. Espresso xay mịn. Xay mịn quá thì nước chảy chậm và đắng, xay thô quá thì ly nhạt." },
  { ask: "Bảo quản cà phê thế nào?", when: /bao quan|cat (giu )?ca phe|de duoc bao lau.*ca phe|giu ca phe/, unless: /nuoc ep/, text: "Để cà phê trong hộp kín, nơi khô mát, tránh nắng. Hạt nguyên giữ mùi lâu hơn bột xay, nên xay tới đâu dùng tới đó là thơm nhất." },
  { ask: "Espresso khác cà phê phin ra sao?", when: /espresso.*(phin|khac)|phin.*(espresso|may)|may pha.*phin/, text: "Espresso dùng máy ép nước nóng qua bột mịn bằng áp suất cao, chưa tới một phút là xong, ly nhỏ và sánh. Phin để nước tự nhỏ giọt vài phút, không cần máy, vị đậm và chậm rãi hơn." },
  { ask: "Sao cà phê bị đắng gắt?", when: /(sao|bi|qua).*(dang|gat|khet)|bot dang|do dang|dang gat/, unless: /so dang|ngai dang|khong (thich|uong duoc) dang/, text: "Cà phê đắng gắt thường vì nước quá nóng, bột quá mịn hoặc chảy quá lâu. Bạn thử để nước nguội bớt, xay thô hơn một chút, hoặc nén nhẹ tay hơn. Còn ngại đắng thì coldbrew dịu hơn hẳn." },
  { ask: "Sao cà phê bị chua?", when: /ca phe.*(\bchua\b|nhajt)|(\bchua\b|nhajt).*ca phe/, unless: /chua uong|chua tung|chua bao gio/, text: "Cà phê chua gắt hay nhạt thường vì chiết chưa đủ: nước chưa đủ nóng, bột xay thô quá hoặc chảy nhanh quá. Riêng chua thanh nhẹ là nét riêng của hạt arabica." },
  { ask: "Làm coldbrew ở nhà được không?", when: /(lam|u|pha).*(coldbrew|cold brew|u lanh).*(nha|tai gia)|(nha|tai gia).*(coldbrew|cold brew)/, text: "Được, rất dễ. Ngâm bột cà phê xay thô trong nước lạnh, để tủ lạnh 12–24 giờ, rồi lọc qua vải hoặc giấy lọc. Uống thấy đậm thì pha thêm nước hoặc đá.", post: ["Đọc bài về coldbrew", "cold-brew-cafe-448"] },
  { ask: "Làm kem muối ở nhà thế nào?", when: /kem (muoi|beo|mam)|lop kem/, text: "Cách phổ biến: đánh kem béo lạnh với chút sữa và một nhúm muối nhỏ tới khi sánh mịn, còn chảy được, rồi rót nhẹ lên mặt cà phê. Kem phải thật lạnh mới bông. Muối cho rất ít, đủ nếm ra là vừa.", post: ["Cà phê muối là gì?", "ca-phe-muoi-la-gi"] },
  { ask: "Pha trà sao cho không chát?", when: /tra.*(bi|khong|ko|sao|hay).*(chat|dang)|(ham|ngam|u|pha) tra\b/, text: "Trà chát thường vì nước quá nóng hoặc ngâm quá lâu. Trà xanh dùng nước khoảng 80°C, ngâm 2–3 phút. Trà đen dùng nước gần sôi, 3–5 phút. Hết giờ thì lấy lá ra, đừng ngâm mãi." },
  { ask: "Nước ép khác sinh tố thế nào?", when: /nuoc ep.*sinh to|sinh to.*nuoc ep/, text: "Nước ép chỉ lấy phần nước nên thanh, loãng, uống nhanh. Sinh tố xay cả thịt quả nên đặc, no hơn và còn chất xơ.", post: ["Ép hay ăn cả quả?", "nuoc-ep-hay-an-ca-qua"] },
  { ask: "Nước ép để được bao lâu?", when: /nuoc ep.*(bao lau|de duoc|bao quan|qua dem)|(de|bao quan|giu).*nuoc ep/, text: "Uống ngay là ngon nhất. Chưa uống thì đậy thật kín và cất tủ lạnh, uống sớm trong ngày. Không khí và ánh sáng làm nước ép mất vitamin C, nên đậy kín quan trọng hơn cả làm lạnh.", post: ["Vitamin C trong nước ép", "vitamin-c-trong-nuoc-ep"] },
  { ask: "Sinh tố sao cho không bị loãng?", when: /sinh to.*(loang|dac|sanh|min|ngon)|xay sinh to/, text: "Dùng quả thật chín, cắt nhỏ rồi để đông trước khi xay, như vậy cần ít đá hơn nên ly không bị loãng. Cho sữa vào từ từ, và uống ngay khi vừa xay xong." },
  { ask: "Sữa đặc khác sữa tươi thế nào?", when: /sua dac/, text: "Sữa đặc là sữa đã rút bớt nước và thêm nhiều đường: hai thìa canh có khoảng 21 g đường. Sữa tươi thì đường ít hơn và là đường tự nhiên của sữa. Muốn ly bớt ngọt, bạn dặn ít sữa đặc.", post: ["Đọc bài về bạc xỉu", "bac-xiu-co-tot-khong"] },
  { ask: "Uống mấy ly cà phê một ngày là vừa?", when: /may (ly|coc|tach)|bao nhieu (ly|coc|tach)|uong nhieu ca phe|qua lieu/, unless: /quan co|menu/, text: "Người lớn khoẻ mạnh thường giữ dưới 400 mg caffeine mỗi ngày, nên một tới hai ly là dễ chịu, và ly cuối nên xong trước khoảng 2 giờ chiều. Người mang thai nên giữ dưới 200 mg và hỏi bác sĩ.", post: ["Uống cà phê mấy ly một ngày", "uong-ca-phe-may-ly-mot-ngay"] },
  { ask: "Trà hay cà phê nhiều caffeine hơn?", when: /tra.*ca phe.*(caffeine|cafein|tinh)|ca phe.*tra.*(caffeine|cafein|tinh)|(caffeine|cafein).*(tra|ca phe).*(tra|ca phe)/, text: "Cà phê nhiều hơn. Một tách 240 ml, cà phê pha máy lọc có khoảng 95 mg, trà đen khoảng 47 mg, trà xanh khoảng 28 mg, còn trà gừng và hoa cúc thuần thì không có.", post: ["Caffeine trong trà và cà phê", "caffeine-trong-tra-va-ca-phe"] },
  { ask: "Caffeine giữ tỉnh được bao lâu?", when: /caffeine|cafein/, text: "Một tách cà phê pha máy lọc 240 ml có khoảng 95 mg caffeine. Nó ngấm trong vòng chừng một giờ, rồi ở lại vài giờ, lâu hay mau tuỳ người. Muốn dễ ngủ thì ly cuối nên cách giờ ngủ thật xa.", post: ["Caffeine trong trà và cà phê", "caffeine-trong-tra-va-ca-phe"] },
  { ask: "Uống cà phê bị tim đập nhanh thì sao?", when: /tim dap|hoi hop|run tay|tay run|say ca phe|bon chon/, text: "Tim đập nhanh, tay run, bồn chồn là dấu hiệu bạn uống quá mức của mình rồi. Bạn dừng cà phê, uống nước lọc và nghỉ một lát. Người huyết áp cao hay loạn nhịp thì nên hỏi bác sĩ về caffeine.", post: ["Uống cà phê mấy ly một ngày", "uong-ca-phe-may-ly-mot-ngay"] },
  { ask: "Uống cà phê có bị ố răng không?", when: /\brang\b.*(den|o vang|vang|xin)|(den|o|vang|xin) rang/, text: "Cà phê và trà đậm có thể để lại màu trên răng nếu uống thường xuyên. Uống xong bạn súc miệng bằng nước lọc là đỡ nhiều, hoặc dùng ống hút với ly đá." },
  { ask: "Vì sao đồ lạnh thấy ít ngọt?", when: /(lanh|da|dong).*(ngot|vi)|dau buot|buot dau/, text: "Lưỡi nếm vị ngọt kém hơn khi đồ uống lạnh, nên ly đá xay lúc đầu nghe nhạt, tan ra lại thấy ngọt. Vì vậy đừng vội xin thêm đường. Uống chậm cũng đỡ buốt đầu nữa." },
];

/** Khách tả điều mình cần, robot gợi ý món. */
export const NEEDS = [
  { when: /ba bau|mang thai|co bau|cho con bu/, text: "Khi mang thai, mốc thường được nhắc là dưới 200 mg caffeine mỗi ngày, tính cả trà và cà phê. Đồ tươi ép tại chỗ thì nên hỏi bác sĩ khám thai trước. Những món dưới đây không có cà phê:", dishes: ["nuoc-ep-cam", "sua-chua", "sinh-to-chuoi"], post: ["Caffeine trong trà và cà phê", "caffeine-trong-tra-va-ca-phe"] },
  { when: /uong thuoc|dang thuoc|thuoc (huyet ap|mo mau|chong dong)/, text: "Đang uống thuốc thì bạn tránh nước ép bưởi, vì bưởi có thể làm thay đổi tác dụng của một số thuốc. Dùng thuốc chống đông thì hỏi bác sĩ cả về lựu. Uống thuốc với nước lọc là chắc nhất.", dishes: ["nuoc-ep-tao", "nuoc-ep-dua-hau"], post: ["Bưởi và thuốc", "nuoc-ep-buoi-cong-dung"] },
  { when: /da day|trao nguoc|o nong|viem loet|bao tu/, text: "Chuyện dạ dày thì bạn hỏi bác sĩ giúp mình nhé. Nói chung, caffeine làm dạ dày tiết thêm axit và đồ chua dễ gây ợ nóng, nên nhiều người chọn món dịu, ít chua:", dishes: ["sinh-to-chuoi", "nuoc-ep-le", "tra-hoa-cuc"] },
  { when: /tieu duong|duong huyet|dai thao/, text: "Bạn hỏi bác sĩ về lượng đường của mình trước nhé. Các món không cần thêm đường thì có cà phê đen, coldbrew và trà hoa cúc, khi gọi nhớ dặn không đường.", dishes: ["ca-phe-den", "coldbrew", "tra-hoa-cuc"] },
  { when: /di ung|lactose|khong (uong|an) (duoc )?sua|khong sua|thuan chay|an chay/, text: "Những món thường không có sữa là cà phê đen, coldbrew, nước ép và trà trái cây. Nếu bạn dị ứng thật sự thì báo ở quầy trước khi gọi, để tránh dùng chung dụng cụ.", dishes: ["coldbrew", "tra-dao-cam-sa", "nuoc-ep-cam", "tra-chanh"] },
  { when: /(cho|con|em) (be|tre)|tre (em|con|nho)|\bbe\b.*uong|con nit/, text: "Cho bé thì chọn món không có caffeine, vị ngọt dịu, và dặn ít đường, ít đá. Trà lá và cà phê thì để người lớn uống.", dishes: ["nuoc-ep-dua-hau", "nuoc-ep-tao", "sinh-to-chuoi", "sua-chua"] },
  { when: /giam can|an kieng|giu dang|it calo|\beo\b|healthy/, text: "Phần nhiều năng lượng nhất trong ly thường là đường và sữa đặc. Bạn chọn món không cần ngọt, hoặc dặn không đường. Cà phê đen không đường gần như không có calo.", dishes: ["ca-phe-den", "coldbrew", "tra-hoa-cuc", "nuoc-dua"] },
  { when: /vitamin/, text: "Cam là lựa chọn chắc chắn về vitamin C: một ly tươi khoảng 200 ml đủ cho cả ngày. Ổi và bưởi cũng giàu. Uống sớm thì giữ được nhiều hơn.", dishes: ["nuoc-ep-cam", "nuoc-ep-oi", "nuoc-ep-buoi"], post: ["Vitamin C trong nước ép", "vitamin-c-trong-nuoc-ep"] },
  { when: /dau hong|cam cum|bi cam|\bho\b|tri cam|bi om|met moi/, text: "Một ly ấm thường dễ chịu với cổ họng và giúp bạn uống đủ nước, nhưng không thay được thuốc. Nếu sốt cao hoặc mệt nhiều ngày thì bạn đi khám nhé.", dishes: ["tra-gung", "tra-hoa-cuc"] },
  { when: /mat ngu|kho ngu|de ngu|ngu ngon|buoi toi|toi nay|dem nay|khong (co )?(caffeine|cafein|ca phe)/, text: "Buổi tối bạn chọn món không có caffeine cho dễ ngủ: trà hoa cúc, trà gừng, nước ép, sinh tố hoặc sữa chua.", dishes: ["tra-hoa-cuc", "tra-gung", "nuoc-ep-le", "sua-chua"], post: ["Buổi tối uống gì?", "do-uong-it-caffeine-buoi-toi"] },
  { when: /buon ngu|tinh tao|tinh nguoi|tinh ngu|tap trung|chay deadline|thuc khuya/, text: "Cần tỉnh thì cà phê đen, cà phê nâu và coldbrew nhiều caffeine nhất. Không uống cà phê thì trà Thái đỏ cũng khá đậm.", dishes: ["ca-phe-den", "ca-phe-nau", "coldbrew", "tra-thai-do"] },
  { when: /(khong|ko|k|ngai|so) (an |uong |thich )*(duoc )?(do )?chua\b|it chua/, text: "Bạn không ăn được chua thì chọn nhóm ngọt dịu: lê, táo, dưa hấu, hoặc sinh tố chuối, xoài.", dishes: ["nuoc-ep-le", "nuoc-ep-tao", "nuoc-ep-dua-hau", "sinh-to-chuoi"] },
  { when: /so dang|ngai dang|khong (thich|uong duoc|chiu duoc) dang|(chua|chuwa|moi) (uong|tap|tung|bao gio).*ca phe|ca phe.*(chua bao gio|lan dau|moi uong)|chuwa uong ca phe/, text: "Mới uống cà phê hoặc ngại đắng thì bắt đầu bằng Bạc xỉu, nhiều sữa và rất dịu. Không thích sữa thì Coldbrew ít đắng nhất.", dishes: ["bac-xiu", "coldbrew", "ca-phe-muoi"] },
  { when: /it ngot|khong ngot|khong duong|it duong|ngai ngot|so ngot/, text: "Món nào pha tại quầy bạn cũng dặn ít đường hoặc không đường được, đặt trên web thì viết vào phần ghi chú. Các ly vốn ít ngọt:", dishes: ["ca-phe-den", "coldbrew", "nuoc-ep-buoi", "tra-hoa-cuc"] },
  { when: /\bchua\b(?! (biet|co|uong|bao|ro|chon|an|den|mo))|chua chua|chua thanh/, text: "Thích chua thì có chanh leo thơm nồng, nước chanh chua gọn, bưởi chua thanh, còn chanh tuyết vừa chua vừa lạnh buốt.", dishes: ["nuoc-ep-chanh-leo", "nuoc-chanh", "chanh-tuyet", "nuoc-ep-buoi"] },
  { when: /troi lanh|lanh qua|\bret\b|\bam\b(?! thuc)|gio mua|troi mua|do nong|uong nong/, text: "Trời lạnh thì trà gừng cay ấm hoặc trà hoa cúc dịu nhẹ là hợp nhất. Bạn dặn uống nóng khi gọi nhé.", dishes: ["tra-gung", "tra-hoa-cuc", "ca-phe-nau"], post: ["Trà gừng, trà hoa cúc ngày lạnh", "tra-gung-tra-hoa-cuc-ngay-lanh"] },
  { when: /\bnong\b|giai khat|giai nhiet|khat|mat me|mat lanh|\bmat\b(?! ngu)|troi nang/, text: "Nóng thế này thì chọn món nhiều nước và mát: nước dừa, dưa hấu, trà chanh, hoặc chanh tuyết lạnh buốt.", dishes: ["nuoc-dua", "nuoc-ep-dua-hau", "tra-chanh", "chanh-tuyet"], post: ["Uống gì bù nước ngày nóng", "uong-gi-bu-nuoc-ngay-nong"] },
  { when: /\bdoi\b|\bno\b|lot da|thay bua|an nhe|dac dac/, text: "Hơi đói thì Sinh tố bơ no lâu nhất, chuối và xoài nhẹ hơn. Hoặc ăn một phần sữa chua.", dishes: ["sinh-to-bo", "sinh-to-chuoi", "sua-chua"], post: ["Sinh tố thay bữa phụ được không?", "sinh-to-thay-bua-phu-duoc-khong"] },
  { when: /\bbeo\b|ngay beo|tra sua/, text: "Thích béo ngậy thì có Trà Thái đỏ, Trà Thái xanh gần giống trà sữa, Sinh tố bơ, hoặc Cà phê muối với lớp kem phủ trên.", dishes: ["tra-thai-do", "tra-thai-xanh", "sinh-to-bo", "ca-phe-muoi"] },
  { when: /\bdam\b|vi manh|thich dang/, text: "Thích đậm đắng thì gọi cà phê đen. Muốn đậm mà êm hơn thì cà phê nâu, dặn ít sữa.", dishes: ["ca-phe-den", "ca-phe-nau"] },
  { when: /chup (anh|hinh)|mau dep|song ao|dep mat|check ?in/, text: "Lên hình đẹp thì có trà dâu hồng đỏ, nước ép lựu đỏ sẫm, sinh tố việt quất tím và trà Thái đỏ màu cam. Góc cây hoa đào ở tầng 2 là chỗ chụp hợp nhất.", dishes: ["tra-dau", "nuoc-ep-luu", "sinh-to-viet-quat"] },
  { when: /nham nhi|an vat|can hat|goi kem|an kem|kem gi/, text: "Ngồi lâu thì gọi một phần hướng dương 20.000đ đặt giữa bàn, hợp với trà gừng hoặc cà phê nâu. Muốn mát thì sữa chua, hợp với nước ép cam hoặc trà hoa cúc.", dishes: ["huong-duong", "sua-chua"] },
  { when: /buoi sang|sang (nay|som|mai)|an sang/, text: "Buổi sáng hợp cà phê đen hoặc cà phê nâu cho tỉnh. Sáng lạnh mà không uống cà phê thì trà gừng ấm bụng.", dishes: ["ca-phe-den", "ca-phe-nau", "tra-gung"], post: ["Uống gì theo giờ?", "cafe-tay-son-uong-gi-theo-gio"] },
  { when: /buoi trua|trua nay|sau bua trua/, text: "Buổi trưa hợp món mát, dễ uống: trà đào cam sả, trà chanh, hoặc nước ép cam, dứa.", dishes: ["tra-dao-cam-sa", "tra-chanh", "nuoc-ep-dua"], post: ["Uống gì theo giờ?", "cafe-tay-son-uong-gi-theo-gio"] },
  { when: /buoi chieu|chieu nay|xe chieu/, text: "Buổi chiều hơi đói thì sinh tố bơ, xoài hoặc chuối. Cần tỉnh nhẹ thì bạc xỉu hoặc trà Thái.", dishes: ["sinh-to-xoai", "bac-xiu", "tra-thai-xanh"], post: ["Uống gì theo giờ?", "cafe-tay-son-uong-gi-theo-gio"] },
  { when: /tap (gym|the duc|xong)|the thao|chay bo|bu nuoc/, text: "Vận động xong thì bù nước là chính: nước dừa hoặc dưa hấu dễ uống. Trước giờ tập thì sinh tố chuối cho đỡ đói.", dishes: ["nuoc-dua", "nuoc-ep-dua-hau", "sinh-to-chuoi"], post: ["Uống gì bù nước ngày nóng", "uong-gi-bu-nuoc-ngay-nong"] },
  { when: /\bngot\b|hao ngot/, text: "Thích ngọt tự nhiên thì có sinh tố xoài, sinh tố chuối, nước ép dưa hấu. Ngọt béo thì có bạc xỉu.", dishes: ["sinh-to-xoai", "sinh-to-chuoi", "bac-xiu"] },
];

/** Món khách hay hỏi mà menu không có: nói thẳng là chưa có, và chỉ món gần nhất. */
export const NOT_SOLD = [
  [/ca phe trung/, "cà phê trứng", "Muốn cà phê có lớp phủ béo thì bạn thử Cà phê muối.", ["ca-phe-muoi"]],
  [/tra sua|milk ?tea/, "trà sữa", "Gần nhất là Trà Thái đỏ và Trà Thái xanh, cũng béo và ngọt.", ["tra-thai-do", "tra-thai-xanh"]],
  [/latte|cappuccino|capuchino|flat white|mocha|macchiato/, "latte hay cappuccino", "Muốn cà phê nhiều sữa thì Bạc xỉu là gần nhất.", ["bac-xiu", "ca-phe-nau"]],
  [/espresso|americano/, "espresso hay americano", "Muốn cà phê không sữa thì có Cà phê đen và Coldbrew.", ["ca-phe-den", "coldbrew"]],
  [/matcha/, "matcha", "Thích vị trà xanh béo sữa thì bạn thử Trà Thái xanh.", ["tra-thai-xanh"]],
  [/banh|\bcom\b|\bpho\b|\bbun\b|\bmi tom\b|xoi|do an\b|an trua|khoai|kem oc que/, "đồ ăn", "Món nhâm nhi thì có Sữa chua và Hướng dương.", ["sua-chua", "huong-duong"]],
  [/\bbia\b|ruou|cocktail/, "đồ uống có cồn", "Muốn vui miệng cả nhóm thì có Hướng dương và Trà chanh.", ["huong-duong", "tra-chanh"]],
  [/socola|so co la|cacao|ca cao/, "sô cô la hay ca cao", "Thích ngọt béo thì có Bạc xỉu và Sinh tố bơ.", ["bac-xiu", "sinh-to-bo"]],
  [/\bcoca\b|pepsi|nuoc ngot|soda|sting|redbull|bo huc/, "nước ngọt đóng chai", "Muốn mát và ngọt thì có Trà đào cam sả và Chanh tuyết.", ["tra-dao-cam-sa", "chanh-tuyet"]],
];

/** Cách gọi khác của món trên menu. Món nước ép còn được nhận khi khách bỏ chữ "nước". */
export const NICKNAMES = {
  "ca-phe-den": ["den da", "den nong", "cf den", "cafe den", "ca phe phin"],
  "ca-phe-nau": ["ca phe sua", "nau da", "nau nong", "cf sua", "cafe sua", "cafe nau", "cf nau", "sua da"],
  "bac-xiu": ["bac siu", "bac xiu"],
  "ca-phe-muoi": ["cafe muoi", "cf muoi", "ca phe kem muoi"],
  coldbrew: ["cold brew", "ca phe u lanh", "ca phe ngam lanh"],
  "nuoc-ep-dua-hau": ["dua hau"],
  "nuoc-dua": ["dua tuoi", "dua xiem", "trai dua"],
  "nuoc-chanh": ["chanh da", "chanh tuoi"],
  "nuoc-ep-mix": ["ep mix", "mix trai cay"],
  "nuoc-ep-chanh-leo": ["chanh leo", "chanh day"],
  "nuoc-ep-dua": ["ep thom", "ep khom"],
  "tra-hoa-cuc": ["hoa cuc", "tra cuc"],
  "tra-dao-cam-sa": ["tra dao", "dao cam sa"],
  "tra-thai-do": ["thai do"],
  "tra-thai-xanh": ["thai xanh"],
  "sua-chua": ["yaourt", "yogurt", "da ua"],
  "huong-duong": ["hat duong", "hat huong duong"],
};
