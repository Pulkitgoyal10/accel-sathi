import fs from "fs";
import path from "path";
import sharp from "sharp";

const publicDir = path.resolve(process.cwd(), "public");
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

function makeSvg(size: number, rx: number, fontSize: number): Buffer {
  const svg = `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${size}" height="${size}" rx="${rx}" fill="#E4002B"/>
    <text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" font-family="system-ui, -apple-system, sans-serif" font-size="${fontSize}" font-weight="900" fill="#FFFFFF">AS</text>
  </svg>`;
  return Buffer.from(svg);
}

async function generateIcons() {
  await sharp(makeSvg(512, 96, 240)).png().toFile(path.join(publicDir, "icon-512.png"));
  await sharp(makeSvg(192, 36, 90)).png().toFile(path.join(publicDir, "icon-192.png"));
  await sharp(makeSvg(180, 36, 84)).png().toFile(path.join(publicDir, "apple-icon.png"));
  await sharp(makeSvg(32, 6, 16)).png().toFile(path.join(publicDir, "favicon.ico"));
  console.log("✅ PWA icons and favicon generated in public/");
}

generateIcons().catch((err) => {
  console.error("Failed to generate icons:", err);
  process.exit(1);
});
