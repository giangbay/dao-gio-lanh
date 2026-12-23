import { rateLimit as createRateLimit } from "express-rate-limit";

// Bộ kiểm thử gọi API dồn dập từ một địa chỉ nên được bỏ giới hạn; máy chủ thật thì không.
export const rateLimit = (options) =>
  createRateLimit({
    standardHeaders: "draft-8",
    legacyHeaders: false,
    ...options,
    skip: () =>
      process.env.NODE_ENV === "test" && process.env.DISABLE_RATE_LIMIT === "1",
  });

export const asyncRoute = (handler) => (request, response, next) => {
  Promise.resolve(handler(request, response, next)).catch(next);
};

/** Lỗi có câu giải thích dành cho người dùng; bộ xử lý lỗi chung trả nguyên câu đó, kèm dữ liệu thêm nếu có. */
export const userError = (status, userMessage, data) =>
  Object.assign(new Error(userMessage), { status, userMessage, data });
