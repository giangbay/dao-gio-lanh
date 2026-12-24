// Kích thước căn nhà, tính bằng mét. x là bề ngang, y là chiều cao, z hướng ra phố.
export const HW = 1.93; // nửa bề ngang
export const ZB = -4.225; // tường sau
export const ZF0 = 4.225; // mặt tiền, mép trái
export const ZF1 = 3.475; // mặt tiền, mép phải (mặt tiền xiên)
export const FH = 3.3; // chiều cao một tầng
export const TH = Math.atan2(ZF0 - ZF1, 2 * HW); // góc xiên của mặt tiền

/** Mép mặt tiền tại bề ngang x. */
export const frontAt = (x) => ZF0 - ((ZF0 - ZF1) * (x + HW)) / (2 * HW);

/** Số tầng khách vào xem được, tính từ dưới lên. Các tầng cao hơn tạm thời chỉ hiện mờ. */
export const OPEN_FLOORS = 2;
