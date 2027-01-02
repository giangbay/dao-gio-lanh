/**
 * Số gọi lại được: di động (10 số) hay máy bàn (11 số, bắt đầu bằng 02) của Việt Nam, viết với 0, 84 hay +84;
 * số nước ngoài thì phải có dấu + và mã nước.
 */
export function isCallablePhone(phone) {
  if (!/^[+\d().\s-]{7,40}$/.test(phone)) return false;
  const digits = phone.replace(/\D/g, "");
  if (/^\+(?!84)/.test(phone)) return /^[1-9]\d{7,14}$/.test(digits);
  return /^(?:0|840?)(?:[35789]\d{8}|2\d{9})$/.test(digits);
}
