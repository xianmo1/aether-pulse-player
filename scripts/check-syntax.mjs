import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const ROOTS = ['server', 'electron', 'public/js', 'website', 'scripts', 'tests'];
const files = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.isFile() && /\.(mjs|js|cjs)$/.test(entry.name)) {
      files.push(full);
    }
  }
}

for (const rel of ROOTS) {
  walk(path.join(ROOT, rel));
}

let checked = 0;
for (const file of files) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  checked += 1;
}

console.log(`Syntax check passed for ${checked} JS/MJS/CJS files.`);
