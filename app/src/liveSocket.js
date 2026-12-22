/** Kết nối nhận tin trực tiếp. Thư viện chỉ tải khi có trang cần tới. Trả về hàm ngắt kết nối. */
export function connectLive(setUp) {
  let socket = null;
  let stopped = false;
  import("socket.io-client").then(({ io }) => {
    if (stopped) return;
    socket = io();
    setUp(socket);
  });
  return () => {
    stopped = true;
    socket?.disconnect();
  };
}
