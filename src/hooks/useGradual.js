import { startTransition, useEffect, useState } from "react";

let hasNavigated = false;
export const markNavigated = () => { hasNavigated = true; };

/**
 * Danh sách dài: khi vừa chuyển trang thì chỉ dựng phần nhìn thấy trước (first), phần còn lại dựng sau khi trang đã hiện xong.
 * Lần mở đầu tiên thì có đủ ngay, khớp với bản máy chủ đã dựng.
 */
export function useGradual(total, first) {
  const [isWhole, setIsWhole] = useState(!hasNavigated);
  useEffect(() => {
    if (isWhole) return undefined;
    const timer = setTimeout(() => startTransition(() => setIsWhole(true)), 440);
    return () => clearTimeout(timer);
  }, [isWhole]);
  return isWhole ? total : Math.min(first, total);
}
