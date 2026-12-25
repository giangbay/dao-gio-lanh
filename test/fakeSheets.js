// Google Sheets giả cho bài kiểm thử: một bảng trong bộ nhớ, trả lời giống phần API mà website dùng.
import { createServer } from "node:http";

export const ROBOT = "lich-noi-dung@thu.iam.gserviceaccount.com";
export const SHEET_ID = "file-gia-cho-bai-kiem-thu-448";
export const HEADER = ["", "Mã bài", "Ngày dự kiến", "Nhóm chủ đề", "Tiêu đề bài viết", "Từ khóa SEO chính", "Trạng thái", "Tóm tắt / Nội dung nháp", "Gợi ý ảnh / Prompt tạo ảnh", "Link bài viết / Nguồn"];
const DAY = 86_400_000;
export const serial = (date) => Date.parse(`${date}T00:00:00Z`) / DAY + 25_569;
export const line = (code, date, title, status, more = {}) =>
  ["", code, date ? serial(date) : "", more.group ?? "Đồ uống", title, more.keyword ?? "", status, more.summary ?? "", more.image ?? "", more.link ?? ""];

export async function startFakeSheets(rows) {
  const grid = [[], ["", "LỊCH NỘI DUNG"], ["", "Quản lý kế hoạch"], [...HEADER], ...rows];
  const fake = { grid, calls: [], fail: null, robot: true };
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => { body += chunk; });
    request.on("end", () => {
      const url = new URL(request.url, "http://localhost");
      const send = (status, value) => { response.writeHead(status, { "Content-Type": "application/json" }); response.end(JSON.stringify(value)); };
      // Máy chủ Google Cloud: địa chỉ robot, quyền của nó và thẻ ra vào.
      if (url.pathname.startsWith("/metadata/")) {
        if (request.headers["metadata-flavor"] !== "Google") return send(403, {});
        const answers = { scopes: fake.robot ? "https://www.googleapis.com/auth/spreadsheets\n" : "https://www.googleapis.com/auth/logging.write\n", email: ROBOT, token: JSON.stringify({ access_token: "the-ra-vao", expires_in: 3600 }) };
        response.writeHead(200);
        return response.end(answers[url.pathname.split("/").at(-1)]);
      }
      fake.calls.push(`${request.method} ${decodeURIComponent(url.pathname)}`);
      if (request.headers.authorization !== "Bearer the-ra-vao") return send(401, {});
      if (fake.fail) return send(fake.fail, { error: { message: "lỗi giả" } });
      if (request.method === "GET" && url.pathname.includes("/values/")) return send(200, { values: grid });
      if (request.method === "GET") return send(200, { sheets: [{ properties: { sheetId: 0, title: "Lịch nội dung" } }] });
      const input = JSON.parse(body);
      if (url.pathname.endsWith("/values:batchUpdate")) {
        for (const { range, values } of input.data) {
          const [, letter, number] = /!([A-Z])(\d+)$/.exec(range);
          const row = Number(number) - 1;
          while (grid.length <= row) grid.push([]);
          const cells = grid[row];
          const at = letter.charCodeAt(0) - 65;
          while (cells.length < at) cells.push("");
          cells[at] = input.valueInputOption === "USER_ENTERED" ? serial(values[0][0]) : values[0][0];
        }
      }
      return send(200, {});
    });
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  fake.url = `http://127.0.0.1:${server.address().port}`;
  fake.row = (code) => grid.find((cells) => cells[1] === code);
  fake.stop = () => new Promise((done) => { server.closeAllConnections(); server.close(done); });
  return fake;
}
