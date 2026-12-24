import { Link } from "react-router-dom";

const STEPS = [
  { title: "Chọn món", text: "Bấm dấu cộng để thêm vào giỏ." },
  { title: "Để lại tên và số điện thoại", text: "Không cần tạo tài khoản." },
  { title: "Ghé quầy nhận món", text: "Đọc mã đơn, trả tiền tại quán." },
];

/** Cầu thang lên tầng 2: ba bậc là ba bước đặt món. */
export default function Stairs() {
  return (
    <section className="stairs" id="dat-truoc" aria-labelledby="home-steps" data-floor="Cầu thang">
      <div className="container">
        <h2 id="home-steps">Đặt trên web, ghé là lấy</h2>
        <ol>
          {STEPS.map((step, index) => (
            <li key={step.title} style={{ "--step": index }}>
              <b aria-hidden="true">{index + 1}</b>
              <strong>{step.title}</strong>
              <span>{step.text}</span>
            </li>
          ))}
        </ol>
        <Link className="button" to="/menu">Bắt đầu chọn món</Link>
      </div>
    </section>
  );
}
