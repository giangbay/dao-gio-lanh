import { useState } from "react";
import { Link } from "react-router-dom";
import { useApiResource } from "../api.js";
import { ADDRESS, HOURS_LABEL } from "../data/cafe.js";
import Icon from "../components/common/Icon.jsx";
import { Photo } from "../components/common/Photo.jsx";
import { Doll } from "../components/menu/Vessel.jsx";
import { useSite } from "../context/SiteContext.jsx";
import { BEVERAGE_CATEGORIES, isShopCategory } from "../menuCategories.js";
import { PHOTOS } from "../photos.js";
import { useTimeOfDay } from "../hooks/useTimeOfDay.js";
import StringLights from "./house/StringLights.jsx";

/** Một con số trên biển men xanh, đóng vào góc khung ảnh, kèm chuyện của con số đó. */
function Hook({ id, number, title, photo, children }) {
  return (
    <section className="hook" id={id} aria-labelledby={`${id}-ten`}>
      <div className="container">
        <figure>
          <Photo photo={photo} sizes="(max-width: 860px) 100vw, 560px" width={1200} />
          <span className="plate" aria-hidden="true">{number}</span>
        </figure>
        <div>
          <h2 id={`${id}-ten`}>{title}</h2>
          {children}
        </div>
      </div>
    </section>
  );
}

/** Hai con lật đật ở quầy: bấm vào là lắc lư rồi tự đứng lại. */
function Tumblers() {
  const [pushes, setPushes] = useState([0, 0]);
  const push = (index) => setPushes((all) => all.map((count, place) => (place === index ? count + 1 : count)));
  return (
    <div className="tumblers">
      {pushes.map((count, index) => (
        <button key={index} type="button" aria-label={`Đẩy con lật đật ${index === 0 ? "bên trái" : "bên phải"}`} onClick={() => push(index)}>
          <span key={count} className={count ? "is-rocking" : undefined}><Doll /></span>
        </button>
      ))}
    </div>
  );
}

/** Về quán: đi dọc bức tường gỗ tầng 1, mỗi khung ảnh có một con số kể một điều về quán. */
export default function StoryPage() {
  const { data: items } = useApiResource("/menu");
  const { hasShop } = useSite();
  const time = useTimeOfDay();
  const drinks = items.filter((item) => !isShopCategory(item.category));
  const groups = BEVERAGE_CATEGORIES.map((category) => ({ ...category, count: drinks.filter((item) => item.category === category.value).length })).filter(({ count }) => count > 0);

  return (
    <div className="house story-wall" data-time={time} suppressHydrationWarning>
      <StringLights />
      <header className="story-intro container" id="ve-quan">
        <h1>Quán nhỏ hai tầng ở số 448 Tây Sơn</h1>
        <p>Biển số nhà ở Hà Nội là tấm men xanh chữ trắng. Trang này mượn tấm biển đó để kể về quán, mỗi con số một chuyện.</p>
      </header>
      <Hook id="so-nha" number="448" title="Số nhà cũng là tên quán" photo={PHOTOS.front}>
        <p>{`Cafe 448 nằm ở ${ADDRESS}, mở cửa ${HOURS_LABEL} mỗi ngày.`}</p>
        <p>Bạn nhận ra quán nhờ tấm biển gỗ Café 448 Tây Sơn và dây đèn vàng trước cửa kính. Buổi tối biển sáng đèn.</p>
        <Link className="text-link" to="/visit">Tìm đường đến quán</Link>
      </Hook>
      <Hook id="o-quan-co-gi" number="2" title={"Hai tầng: gọi ở tầng\u00a01, ngồi lại ở tầng\u00a02"} photo={PHOTOS.floorTwo}>
        <p>Tầng 1 có quầy bar và bàn cao, hợp với lúc ghé nhanh. Tầng 2 có sofa, bàn dài cho nhóm và ban công nhìn xuống phố Tây Sơn.</p>
        <p>Giữa phòng tầng 2 là một cây hoa đào trang trí, bên cạnh là tường gạch.</p>
        <Link className="text-link" to="/space">Xem các góc ngồi và mô hình 3D</Link>
      </Hook>
      <Hook id="quay-bar" number="1" title="Một quầy bar chữ U, pha ngay trước mặt bạn" photo={PHOTOS.bar}>
        <p>Quầy bar nằm ở tầng 1, có ghế ngồi quầy. Ngồi đó là thấy pha từng ly, từ lúc xay cà phê tới lúc rót ra ly.</p>
        <p>Trái cây để trong tủ mát ngay sau quầy.</p>
      </Hook>
      <Hook id="uong-gi" number={drinks.length || 32} title="Món nào cũng ghi giá" photo={PHOTOS.grinder}>
        <p>Từ ly cà phê đen đến sinh tố bơ, giá trên web đúng với menu tại quán. Thêm topping thì cộng 5.000đ. Bạn có thể đặt trước để ghé lấy, hoặc chọn dùng tại quán và để lại số bàn.</p>
        <ul className="hook-groups">
          {groups.map(({ value, path, label, count }) => <li key={value}><Link to={path}><b>{count}</b> {label.toLowerCase()}</Link></li>)}
        </ul>
        <p className="hook-actions"><Link className="button" to="/menu"><Icon name="cup" /> Xem menu</Link>{hasShop && <Link className="text-link" to="/shop">Xem cửa hàng</Link>}</p>
      </Hook>
      <section className="tumbler-shelf" aria-labelledby="lat-dat">
        <div className="container">
          <div>
            <h2 id="lat-dat">Và hai con lật đật đỏ</h2>
            <p>Chúng đứng trên kệ ô trắng cạnh quầy bar, phía trên là hàng búp bê Nga xếp từ to tới nhỏ. Ghé quán nhớ tìm. Còn ở đây bạn đẩy thử được.</p>
          </div>
          <Tumblers />
          <figure><Photo photo={PHOTOS.dolls} sizes="(max-width: 860px) 100vw, 360px" width={480} /></figure>
        </div>
      </section>
    </div>
  );
}
