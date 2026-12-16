// Gera os ícones PNG da PWA sem dependências, para o repositório não precisar
// versionar binários. Executado automaticamente em `pnpm dev` e `pnpm build`.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}
function encodePng(size, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bits, RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]);
}
function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i]; const [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function drawIcon(size, inset = 0) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = (size - inset * 2) / 1024;
  const at = (value) => inset + value * scale;
  const star = [[512,150],[604,420],[874,512],[604,604],[512,874],[420,604],[150,512],[420,420]].map(([x,y]) => [at(x), at(y)]);
  const inner = [[512,245],[570,454],[779,512],[570,570],[512,779],[454,570],[245,512],[454,454]].map(([x,y]) => [at(x), at(y)]);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = y / size;
      let [r, g, b] = [6 + 8 * t, 11 + 10 * t, 20 + 28 * t];
      if (x % Math.max(8, Math.round(size / 12)) === 0 || y % Math.max(8, Math.round(size / 12)) === 0) { r += 18; g += 16; b += 34; }
      const dx = (x - at(512)) / (307 * scale); const dy = (y - at(512)) / (182 * scale);
      const ring = Math.abs(Math.sqrt(dx * dx + dy * dy) - 1) < 0.035;
      if (insidePolygon(x, y, star)) [r, g, b] = [145, 132, 217];
      if (insidePolygon(x, y, inner)) [r, g, b] = [99, 236, 255];
      if (ring) [r, g, b] = [99, 236, 255];
      const center = Math.hypot(x - at(512), y - at(512));
      if (center < 60 * scale) [r, g, b] = [6, 11, 20];
      if (center < 60 * scale && center > 48 * scale) [r, g, b] = [233, 232, 244];
      if (center < 20 * scale) [r, g, b] = [233, 232, 244];
      const offset = (y * size + x) * 4;
      pixels[offset] = r; pixels[offset + 1] = g; pixels[offset + 2] = b; pixels[offset + 3] = 255;
    }
  }
  return encodePng(size, pixels);
}

const outDir = path.resolve(import.meta.dirname, "../client/public/icons");
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, "icon-192.png"), drawIcon(192));
writeFileSync(path.join(outDir, "icon-512.png"), drawIcon(512));
writeFileSync(path.join(outDir, "icon-maskable-512.png"), drawIcon(512, 51));
writeFileSync(path.join(outDir, "apple-touch-icon.png"), drawIcon(180));
console.log("Ícones PWA gerados em client/public/icons/");
