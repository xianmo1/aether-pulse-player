import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const SRC_PUBLIC = path.join(ROOT, 'public');
const DST_RAWFILE = path.join(ROOT, 'harmonyos', 'entry', 'src', 'main', 'resources', 'rawfile', 'public');

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDir(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

fs.rmSync(DST_RAWFILE, { recursive: true, force: true });
copyDir(SRC_PUBLIC, DST_RAWFILE);

// Rewrite absolute "/styles.css", "/design-tokens.css", "/ui-revolution.css", "/js/app.js", "/icons/..." to relative paths so ArkWeb rawfile:// loads cleanly
const htmlPath = path.join(DST_RAWFILE, 'index.html');
if (fs.existsSync(htmlPath)) {
  let html = fs.readFileSync(htmlPath, 'utf8');
  html = html
    .replaceAll('href="/manifest.webmanifest"', 'href="./manifest.webmanifest"')
    .replaceAll('href="/icons/', 'href="./icons/')
    .replaceAll('href="/design-tokens.css"', 'href="./design-tokens.css"')
    .replaceAll('href="/styles.css"', 'href="./styles.css"')
    .replaceAll('href="/ui-revolution.css"', 'href="./ui-revolution.css"')
    .replaceAll('href="/js/', 'href="./js/')
    .replaceAll('src="/js/', 'src="./js/');
  fs.writeFileSync(htmlPath, html, 'utf8');
}

const gw = (process.env.AETHER_PUBLIC_GATEWAY || '').trim().replace(/\/+$/, '');
if (gw) {
  const cfgPath = path.join(DST_RAWFILE, 'js', 'runtime-config.js');
  if (fs.existsSync(cfgPath)) {
    const src = fs.readFileSync(cfgPath, 'utf8');
    fs.writeFileSync(
      cfgPath,
      src.replace(
        /export const DEFAULT_PUBLIC_GATEWAY = .*?;/,
        `export const DEFAULT_PUBLIC_GATEWAY = ${JSON.stringify(gw)};`
      ),
      'utf8'
    );
  }
}

console.log(`Synced web bundle into HarmonyOS NEXT rawfile: ${DST_RAWFILE}`);
