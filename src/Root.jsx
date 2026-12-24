import { StrictMode } from "react";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { InitialDataProvider } from "./context/initialData.jsx";

/** Phần dùng chung của trình duyệt và máy chủ; bộ định tuyến bọc bên ngoài. */
export default function Root({ data }) {
  return (
    <StrictMode>
      <InitialDataProvider value={data}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </InitialDataProvider>
    </StrictMode>
  );
}
