import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { blinkOnTap } from "./utils/lights.js";
import Root from "./Root.jsx";
import "./styles/index.js";

const container = document.getElementById("root");
const data = JSON.parse(document.getElementById("initial-data")?.textContent ?? "{}");
const app = (
  <BrowserRouter>
    <Root data={data} />
  </BrowserRouter>
);

// Website vừa lên bản mới thì các phần tải sau của bản cũ không còn: tải lại trang để lấy bản mới.
window.addEventListener("vite:preloadError", () => window.location.reload());

// Trang công khai có sẵn nội dung từ máy chủ; trang quản trị và bản chạy thử thì chưa.
if (container.firstElementChild) hydrateRoot(container, app);
else createRoot(container).render(app);
blinkOnTap();
