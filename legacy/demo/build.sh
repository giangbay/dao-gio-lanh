#!/bin/sh
# Tạo bản chơi thử chạy hoàn toàn trong trình duyệt vào demo/dist
# (server.js chạy ngay trong trang; room.js cho những người đang mở cùng trang trên Claude nhìn thấy nhau)
cd "$(dirname "$0")/.." && rm -rf demo/dist && mkdir -p demo/dist
cp public/style.css public/ui.css public/ui.js public/three.min.js public/r3d.js public/game.js public/pov.js public/art.js public/hero.js public/music.js public/editor.js public/manifest.json public/icon.svg demo/shim.js demo/bots.js demo/room.js demo/dist/
{ echo "(function (require, process, __dirname) {"; cat server.js; echo "})(window.__require, window.__process, '');"; } > demo/dist/world.js
sed -e 's#<title>\(.*\)</title>#<title>\1</title>\n<meta name="claude:search" content="Game nhập vai thế giới mở trên trình duyệt, phong cách chibi pastel: trang giới thiệu, tạo nhân vật, đi lại trên hòn đảo có thị trấn, rừng, hồ, bãi biển và NPC, chat nhập vai với bong bóng lời thoại, chặt cây, câu cá, buôn bán và mua mũ nón. Những người mở cùng trang nhìn thấy nhau; có người chơi bot, ngày đêm, nhạc nền, nút đăng xuất. Kiểu RPG top-down nhiều người chơi, roleplay sandbox.">#' \
    -e 's#<p class="sub mb-0">\(.*\)</p>#<p class="sub mb-0">\1</p>\n          <p class="sub mb-0 small">Bản chơi thử: Tiểu Vy, Hắc Phong và Mai Anh là bot. Người thật mở cùng trang sẽ nhìn thấy nhau.</p>#' \
    -e 's#https://cdn.ckeditor.com/ckeditor5/41.4.2/classic/ckeditor.js#https://cdn.jsdelivr.net/npm/@ckeditor/ckeditor5-build-classic@41.4.2/build/ckeditor.js#' \
    -e 's#</head>#<style>\#authTabs { display: none; }</style>\n</head>#' \
    -e 's#<script src="art.js"></script>#<script src="shim.js"></script>\n<script src="world.js"></script>\n<script src="bots.js"></script>\n<script src="art.js"></script>#' \
    -e 's#<script src="game.js"></script>#<script src="game.js"></script>\n<script src="room.js"></script>#' \
    public/index.html > demo/dist/index.html
