import fs from "fs";
import path from "path";

const srcDir = path.join(process.cwd(), "data", "raw", "kyc_documents");
const destDir = path.join(process.cwd(), "src", "server", "specimens");

if (!fs.existsSync(srcDir)) {
  console.error("Source directory data/raw/kyc_documents does not exist!");
  process.exit(1);
}

if (!fs.existsSync(destDir)) {
  fs.mkdirSync(destDir, { recursive: true });
}

const files = fs.readdirSync(srcDir).filter(f => f.endsWith(".png"));
console.log(`Found ${files.length} images to copy...`);

for (const file of files) {
  const srcFile = path.join(srcDir, file);
  const destFile = path.join(destDir, file);
  fs.copyFileSync(srcFile, destFile);
}

console.log(`Successfully copied ${files.length} images into ${destDir}`);
