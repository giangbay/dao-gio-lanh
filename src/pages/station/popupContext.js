import { createContext, useContext } from "react";

/** Hàm đóng cửa sổ gọi món, hoặc null khi màn hình gọi món là cả trang. */
export const PopupContext = createContext(null);
export const useClosePopup = () => useContext(PopupContext);
