// Genera los iconos PNG de la app a partir de public/brand/*.svg: node scripts/brand-icons.mts .
import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";

const root = process.argv[2];
const mark = readFileSync(`${root}/public/brand/mark.svg`, "utf8");
const inner = mark.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/<!--.*?-->/g, "");
const bg = "#12102B";

/** Fondo completo (sin esquinas: el sistema las recorta) y el símbolo ocupando `scale` del lado. */
const square = (scale) => {
  const off = (200 - 200 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="${bg}"/><g transform="translate(${off} ${off}) scale(${scale})">${inner}</g></svg>`;
};
const png = (svg, size, out) =>
  sharp(Buffer.from(svg), { density: 72 * Math.ceil(size / 200) * 2 }).resize(size, size).png({ compressionLevel: 9 }).toFile(`${root}/public/icons/${out}`);

await png(square(0.8), 192, "icon-192.png");
await png(square(0.8), 512, "icon-512.png");
// Maskable: Android recorta hasta un círculo del 80 % del lado; el símbolo cabe en ~62 %.
await png(square(0.62), 512, "icon-maskable-512.png");
await png(square(0.8), 180, "apple-touch-icon.png");
// Favicon: la versión simplificada con esquinas redondeadas.
const icon = readFileSync(`${root}/public/brand/icon.svg`);
await sharp(icon, { density: 300 }).resize(48, 48).png().toFile(`${root}/public/icons/favicon-48.png`);
writeFileSync(`${root}/public/icons/icon.svg`, icon);
console.log("ok");
