import { Link } from "react-router-dom";
import CommentsSection from "./CommentsSection.jsx";
import Icon from "../components/Icon.jsx";
import { Photo } from "../components/Photo.jsx";
import ShopTour from "../components/ShopTour.jsx";
import { StockPhoto } from "../components/StockPhoto.jsx";
import { PHOTOS } from "../photos.js";

const SPACE_CORNERS = [
  { title: "Quầy bar chữ U, tầng 1", text: "Có ghế ngồi quầy. Hợp khi bạn đi một mình, ghé nhanh hoặc thích xem pha chế.", photo: PHOTOS.barCorner },
  { title: "Bàn cao, tầng 1", text: "Bàn ghế cao, tường gỗ tối và sàn gỗ sáng, ngay sau cửa kính.", photo: PHOTOS.floorOne },
  { title: "Sofa và bàn dài, tầng 2", text: "Đi nhóm bạn, họp nhóm hay muốn ngồi lâu thì lên tầng 2 sẽ thoải mái hơn.", photo: PHOTOS.sofa },
  { title: "Cây hoa đào và ban công", text: "Cửa kính lùa mở ra ban công có quầy tựa, nhìn thẳng xuống phố Tây Sơn.", photo: PHOTOS.blossom },
];

export default function SpacePage() {
  return (
    <>
      <section className="intro space-page" id="khong-gian" data-section-label="Không gian">
        <div className="intro-grid container">
          <div className="intro-copy">
            <span className="eyebrow">Không gian Cafe 448</span>
            <h1>Hai tầng, mỗi tầng một kiểu ngồi.</h1>
            <p>
              Tầng 1 là quầy bar chữ U và bàn cao, ghé nhanh cũng tiện. Tầng 2
              có tường gạch, sofa xanh, bàn gỗ và một cây hoa đào trang trí
              giữa phòng.
            </p>
            <p>Đi hết tầng 2 là cửa kính lùa ra ban công nhìn xuống phố.</p>
            <div className="space-links">
              <Link className="text-link" to="/space#tham-quan-3d">Tham quan quán 3D</Link>
              <Link className="text-link" to="/visit">Tìm đường đến quán</Link>
            </div>
          </div>
          <div className="intro-photo-wrap">
            <Photo className="intro-photo" photo={PHOTOS.floorTwo} sizes="(max-width: 760px) 100vw, 50vw" loading="eager" />
          </div>
        </div>
      </section>
      <ShopTour />
      <section className="space-moments-section" id="chon-cho-ngoi" data-section-label="Chọn chỗ ngồi" aria-labelledby="space-moments-heading">
        <div className="container">
          <header className="space-moments-heading">
            <span className="eyebrow">Chọn chỗ ngồi</span>
            <h2 id="space-moments-heading">Bạn hợp với góc nào?</h2>
          </header>
          <div className="space-moments-grid is-four">
            {SPACE_CORNERS.map((corner) => (
              <article key={corner.title}>
                <Photo photo={corner.photo} sizes="(max-width: 760px) 100vw, 50vw" width={1200} />
                <h3>{corner.title}</h3>
                <p>{corner.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="blog-next" aria-labelledby="space-order-heading">
        <div className="container">
          <StockPhoto name="menu-tra" sizes="(max-width: 900px) 100vw, 520px" />
          <div>
            <h2 id="space-order-heading">Chọn được chỗ rồi, gọi món trước</h2>
            <p>Đặt trên web, chọn dùng tại quán và ghi số bàn. Bạn chưa có bàn thì gọi ở quầy tầng 1 rồi mang lên tầng 2.</p>
            <div className="hero-448-actions">
              <Link className="button" to="/menu"><Icon name="cup" /> Xem menu, đặt món</Link>
            </div>
          </div>
        </div>
      </section>
      <CommentsSection />
    </>
  );
}
