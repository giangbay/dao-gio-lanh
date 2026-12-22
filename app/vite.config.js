import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

function forwardPublicHost(proxy) {
  proxy.on("proxyReq", (proxyRequest, request) => {
    proxyRequest.setHeader("x-forwarded-host", request.headers.host);
    proxyRequest.setHeader(
      "x-forwarded-proto",
      request.headers["x-forwarded-proto"] ?? "http",
    );
  });
}

const api = {
  target: `http://localhost:${process.env.PORT ?? 3001}`,
  configure: forwardPublicHost,
};

export default defineConfig({
  plugins: [react()],
  // Máy chủ phát thẳng thư mục public/, không cần chép thêm một bản vào build/.
  build: {
    // Font nhúng thẳng vào CSS sẽ bị Content-Security-Policy chặn.
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined), copyPublicDir: false, chunkSizeWarningLimit: 700 },
  // Gói cả thư viện vào bản dựng HTML để máy chủ không phải cài React.
  ssr: { noExternal: true },
  server: {
    // cafe-data.json nằm ở thư mục gốc của repo.
    fs: { allow: [".."] },
    proxy: {
      "/api": api,
      "/uploads": api,
      "/blog/rss.xml": api,
      "/sitemap.xml": api,
      "/robots.txt": api,
      "/socket.io": { ...api, ws: true },
    },
  },
});
