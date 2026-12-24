import { useState } from "react";
import { Link } from "react-router-dom";
import { localSrcSet } from "../../components/blog/BlogCard.jsx";
import { Photo } from "../../components/common/Photo.jsx";
import { TopicChip } from "../../components/blog/StoryTile.jsx";
import { focusStyle } from "../../utils/photoFocus.js";
import { PHOTOS } from "../../photos.js";

// Vị trí các chỗ ngồi trên ảnh tầng 2, tính theo phần trăm của ảnh.
const SEATS = [
  { x: 57, y: 24, title: "Dưới cây hoa đào", text: "Giữa tường gạch và cửa kính, ngồi đây nhìn được cả phòng." },
  { x: 24, y: 53, title: "Sofa xanh cho cả nhóm", text: "Sofa dài kê sát bàn gỗ, đi cả nhóm vẫn ngồi chung." },
  { x: 78, y: 57, title: "Bàn gỗ cạnh tường gạch", text: "Bàn nhỏ với bốn ghế xếp, sát bức tường gạch." },
  { x: 33, y: 40, title: "Cửa kính ra ban công", text: "Kéo cửa là ra ban công nhìn xuống phố Tây Sơn." },
];

/** Tầng 2: ảnh phòng thật có các chỗ ngồi bấm được, trên tường gạch là ba bài viết đóng khung. */
export default function SecondFloor({ posts }) {
  const [seat, setSeat] = useState(0);
  return (
    <section className="second-floor" id="khong-gian" aria-labelledby="home-space" data-floor="Tầng 2">
      <div className="container">
        <div className="second-room">
          <h2 id="home-space">Tầng 2, dưới cây hoa đào</h2>
          <div className="room-photo">
            <Photo photo={PHOTOS.floorTwo} sizes="(max-width: 960px) 100vw, 560px" />
            {SEATS.map(({ x, y, title }, index) => (
              <button key={title} type="button" style={{ left: `${x}%`, top: `${y}%` }} aria-pressed={seat === index} aria-label={title} onClick={() => setSeat(index)} />
            ))}
          </div>
          <p className="seat-note" aria-live="polite"><strong key={seat}>{SEATS[seat].title}</strong>{SEATS[seat].text}</p>
          <p className="room-links"><Link className="button" to="/space#tham-quan-3d">Tham quan quán 3D</Link><Link className="text-link" to="/space">Xem các góc ngồi</Link></p>
        </div>
        {posts.length > 0 && (
          <div className="second-wall" id="bai-viet">
            <h2>Ngồi lại đọc một chút</h2>
            <ul>
              {posts.map((post) => (
                <li key={post.slug}>
                  <article className="wall-frame">
                    <img style={focusStyle(post.cover)} src={post.cover} srcSet={localSrcSet(post.cover)} sizes="(max-width: 960px) 80vw, 300px" alt={post.coverAlt} width="800" height="534" loading="lazy" decoding="async" />
                    <TopicChip post={post} />
                    <h3><Link to={`/blog/${post.slug}`}>{post.title}</Link></h3>
                  </article>
                </li>
              ))}
            </ul>
            <Link className="text-link" to="/blog">Tất cả bài viết</Link>
          </div>
        )}
      </div>
    </section>
  );
}
