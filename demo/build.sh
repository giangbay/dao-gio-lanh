#!/bin/sh
# Tạo bản chơi thử chạy hoàn toàn trong trình duyệt vào demo/dist
cd "$(dirname "$0")/.." && rm -rf demo/dist && mkdir -p demo/dist
cp public/style.css public/game.js public/art.js public/music.js public/editor.js public/manifest.json public/icon.svg demo/shim.js demo/bots.js demo/dist/
{ echo "(function (require, process, __dirname) {"; cat server.js; echo "})(window.__require, window.__process, '');"; } > demo/dist/world.js
sed -e 's#<title>\(.*\)</title>#<title>\1</title>\n<meta name="claude:search" content="Game nhập vai thế giới mở trên trình duyệt: đi lại trên một hòn đảo pixel có thị trấn, rừng, hồ và NPC, chat nhập vai với bong bóng lời thoại, chặt cây, câu cá, buôn bán và mua mũ nón. Có chu kỳ ngày đêm, bản đồ nhỏ và người chơi bot. Kiểu game RPG top-down nhiều người chơi, roleplay sandbox.">#' \
    -e 's#<p class="sub">\(.*\)</p>#<p class="sub">\1</p>\n    <p class="sub" style="font-size:13px;margin-top:-10px">Bản chơi thử: thế giới chạy ngay trong trình duyệt của bạn. Tiểu Vy, Hắc Phong và Mai Anh là người chơi bot.</p>#' \
    -e 's#<script src="art.js"></script>#<script src="shim.js"></script>\n<script src="world.js"></script>\n<script src="bots.js"></script>\n<script src="art.js"></script>#' \
    public/index.html > demo/dist/index.html
