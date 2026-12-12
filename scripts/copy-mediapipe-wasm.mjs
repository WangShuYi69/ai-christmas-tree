import fs from 'node:fs';
import path from 'node:path';

const srcDir = path.resolve('node_modules/@mediapipe/tasks-vision/wasm');
const destDir = path.resolve('public/mediapipe/wasm');

if (!fs.existsSync(srcDir)) {
  console.warn('[copy-mediapipe-wasm] Source directory not found:', srcDir);
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });
for (const entry of fs.readdirSync(srcDir)) {
  const srcPath = path.join(srcDir, entry);
  const destPath = path.join(destDir, entry);
  if (fs.statSync(srcPath).isFile()) {
    fs.copyFileSync(srcPath, destPath);
  }
}
console.log('[copy-mediapipe-wasm] Synced MediaPipe WASM files to public/mediapipe/wasm');
