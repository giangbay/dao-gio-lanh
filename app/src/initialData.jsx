import { createContext, useContext } from "react";

// Dữ liệu máy chủ đã nhúng sẵn trong HTML, theo đường dẫn API ("/menu", "/blog"…).
// Trang hiện ngay nội dung này rồi tải lại bản mới ở nền.
const InitialDataContext = createContext({});

export function InitialDataProvider({ value, children }) {
  return (
    <InitialDataContext.Provider value={value}>{children}</InitialDataContext.Provider>
  );
}

export function useInitialData() {
  return useContext(InitialDataContext);
}
