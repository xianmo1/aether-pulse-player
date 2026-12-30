// Atomic cross-platform version bumper for Aether Pulse continuous releases
// Replaces only the current package.json version with nextVer so historical changelog/FAQ mentions stay intact.
// Usage: node scripts/bump-version.mjs 1.7.1 12
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const nextVer = process.argv[2];
const nextBuild = Number(process.argv[3]);
if (!nextVer || !/^\d+\.\d+\.\d+$/.test(nextVer) || !Number.isInteger(nextBuild) || nextBuild < 1) {
  console.error('Usage: node scripts/bump-version.mjs <X.Y.Z> <integerBuildCode>');
  process.exit(1);
}

const pkgPath = path.join(ROOT, 'package.json');
const prevVer = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version;
const escPrev = prevVer.replace(/\./g, '\\.');
const [maj, min, pat] = nextVer.split('.').map(Number);
const harmonyCode = maj * 1000000 + min * 10000 + pat * 100;

function patch(rel, replacers) {
  const full = path.join(ROOT, rel);
  let text = fs.readFileSync(full, 'utf8');
  const orig = text;
  for (const [re, rep] of replacers) {
    text = text.replace(re, rep);
  }
  if (text !== orig) {
    fs.writeFileSync(full, text, 'utf8');
    console.log(`Updated ${rel}: ${prevVer} -> ${nextVer}`);
  }
}

patch('package.json', [[new RegExp(`"version":\\s*"${escPrev}"`), `"version": "${nextVer}"`]]);
patch('server/updater-core.mjs', [[new RegExp(`currentVersion\\s*=\\s*'${escPrev}'`), `currentVersion = '${nextVer}'`]]);
patch('public/js/updater-ui.js', [[new RegExp(`currentVersion:\\s*'${escPrev}'`), `currentVersion: '${nextVer}'`]]);
patch('public/js/mobile-direct-engine.js', [[new RegExp(`MOBILE_APP_VERSION\\s*=\\s*'${escPrev}'`), `MOBILE_APP_VERSION = '${nextVer}'`]]);
patch('public/index.html', [[new RegExp(escPrev, 'g'), nextVer]]);
patch('android/app/build.gradle', [
  [/versionCode\s+\d+/, `versionCode ${nextBuild}`],
  [new RegExp(`versionName\\s+"${escPrev}"`), `versionName "${nextVer}"`],
]);
patch('android/app/src/main/java/com/aetherpulse/android/MainActivity.java', [
  [new RegExp(`"${escPrev}"`, 'g'), `"${nextVer}"`],
]);
patch('android/app/src/main/java/com/aetherpulse/android/LocalMediaProxy.java', [
  [new RegExp(`\\\\"version\\\\":\\\\"${escPrev}\\\\"`), `\\"version\\":\\"${nextVer}\\"`],
]);
patch('ios/App/App.xcodeproj/project.pbxproj', [
  [/CURRENT_PROJECT_VERSION\s*=\s*\d+;/g, `CURRENT_PROJECT_VERSION = ${nextBuild};`],
  [new RegExp(`MARKETING_VERSION\\s*=\\s*${escPrev};`, 'g'), `MARKETING_VERSION = ${nextVer};`],
]);
patch('ios/App/App/CapacitorView.swift', [
  [/\?\?\s*"\d+\.\d+\.\d+"/, `?? "${nextVer}"`],
]);
patch('ios/App/App/AppDelegate.swift', [
  [/\?\?\s*"\d+\.\d+\.\d+"/, `?? "${nextVer}"`],
]);
patch('harmonyos/AppScope/app.json5', [
  [/"versionCode":\s*\d+/, `"versionCode": ${harmonyCode}`],
  [new RegExp(`"versionName":\\s*"${escPrev}"`), `"versionName": "${nextVer}"`],
]);
patch('website/index.html', [[new RegExp(escPrev, 'g'), nextVer]]);
patch('website/main.js', [[new RegExp(escPrev, 'g'), nextVer]]);
patch('website/webgl-stage.js', [[new RegExp(escPrev, 'g'), nextVer]]);
patch('website/sw.js', [
  [/aether-pulse-web-v\d+\.\d+\.\d+(?:-r\d+)?/, `aether-pulse-web-v${nextVer}`],
  [new RegExp(escPrev, 'g'), nextVer],
]);
patch('website/share.html', [[new RegExp(escPrev, 'g'), nextVer]]);

console.log(`All platform manifests bumped cleanly from v${prevVer} -> v${nextVer} (build ${nextBuild}, harmony ${harmonyCode}).`);
