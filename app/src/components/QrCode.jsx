import { encode } from "uqr";

/** Mã QR vẽ bằng SVG nên in ở cỡ nào cũng nét. */
export default function QrCode({ text, label }) {
  const { data, size } = encode(text, { ecc: "M", border: 2 });
  const path = data.flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#0e1d3c" />
    </svg>
  );
}
