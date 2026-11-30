import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const rootDir = process.cwd();
const standaloneDir = path.join(rootDir, ".next", "standalone");
const staticSrcDir = path.join(rootDir, ".next", "static");
const staticDestDir = path.join(standaloneDir, ".next", "static");
const publicSrcDir = path.join(rootDir, "public");
const publicDestDir = path.join(standaloneDir, "public");

if (!fs.existsSync(standaloneDir)) {
  console.error(
    "Missing .next/standalone directory. Please run 'next build' before preparing E2E standalone.",
  );
  process.exit(1);
}

if (!fs.existsSync(staticSrcDir)) {
  console.error(
    "Missing .next/static directory. Please run 'next build' before preparing E2E standalone.",
  );
  process.exit(1);
}

// Remove old assets in destination before copying to ensure fresh reproducible state
if (fs.existsSync(staticDestDir)) {
  fs.rmSync(staticDestDir, { recursive: true, force: true });
}
fs.mkdirSync(path.dirname(staticDestDir), { recursive: true });
fs.cpSync(staticSrcDir, staticDestDir, { recursive: true });
console.log(`Copied .next/static -> ${staticDestDir}`);

if (fs.existsSync(publicSrcDir)) {
  if (fs.existsSync(publicDestDir)) {
    fs.rmSync(publicDestDir, { recursive: true, force: true });
  }
  fs.cpSync(publicSrcDir, publicDestDir, { recursive: true });
  console.log(`Copied public -> ${publicDestDir}`);
}

console.log("E2E standalone assets successfully prepared.");
