import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import Root from "./Root.jsx";
import "./styles.js";

const container = document.getElementById("root");
const data = JSON.parse(document.getElementById("initial-data")?.textContent ?? "{}");
const app = (
  <BrowserRouter>
    <Root data={data} />
  </BrowserRouter>
);

// Trang công khai có sẵn nội dung từ máy chủ; trang quản trị và bản chạy thử thì chưa.
if (container.firstElementChild) hydrateRoot(container, app);
else createRoot(container).render(app);
