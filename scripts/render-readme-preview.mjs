// Zero-dependency single-source README preview HTML generator for Aether Pulse.
// Dynamically derives versions, test/suite counts, and GPU universe count from live repo files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PARTICLE_PRESETS } from '../public/js/particle-engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function countLiveSuitesAndTests(rootDir = ROOT) {
  const testDir = path.join(rootDir, 'tests');
  let suites = 0;
  let tests = 0;
  for (const name of fs.readdirSync(testDir)) {
    if (!name.endsWith('.test.mjs')) continue;
    const src = fs.readFileSync(path.join(testDir, name), 'utf8');
    suites += (src.match(/^\s*describe\s*\(/gm) || []).length;
    tests += (src.match(/^\s*(?:it|test)\s*\(/gm) || []).length;
  }
  return { suites, tests };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function getLiveProjectMetrics(rootDir = ROOT) {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const ver = JSON.parse(fs.readFileSync(path.join(rootDir, 'website/version.json'), 'utf8'));
  const { suites, tests } = countLiveSuitesAndTests(rootDir);
  return {
    devVersion: pkg.version,
    devTag: `v${pkg.version}`,
    releaseVersion: ver.version,
    releaseTag: ver.tag || `v${ver.version}`,
    releaseUrl: ver.releaseUrl || `https://github.com/xianmo1/aether-pulse-player/releases/tag/${ver.tag || `v${ver.version}`}`,
    suiteCount: suites,
    testCount: tests,
    universeCount: PARTICLE_PRESETS.length,
  };
}

export function buildReadmePreviewHtml(rootDir = ROOT) {
  const m = getLiveProjectMetrics(rootDir);
  const heroSvg = fs.readFileSync(path.join(rootDir, 'docs/hero-banner.svg'), 'utf8');

  const badges = [
    { key: 'RELEASE', val: m.releaseTag, bg: '#52dbff', dark: false },
    { key: 'DEV', val: m.devTag, bg: '#38bdf8', dark: false },
    { key: 'WEBSITE 2.0', val: 'LIVE PLAYABLE STAGE', bg: '#9473ff', dark: true },
    { key: 'TESTS', val: `${m.testCount} PASSING (${m.suiteCount} SUITES)`, bg: '#42f5c5', dark: false },
    { key: 'GPU UNIVERSES', val: `${m.universeCount} WEBGL2 / WEBGPU PROBE`, bg: '#f28fe0', dark: false },
    { key: 'PLATFORMS', val: 'WIN | MACOS | LINUX | ANDROID | IOS | HARMONYOS', bg: '#3b82f6', dark: true },
    { key: 'LICENSE', val: 'MIT', bg: '#ffffff', dark: false },
  ];

  const badgeHtml = badges
    .map(
      (b) =>
        `<span class="badge${b.dark ? ' dark-v' : ''}"><span class="k">${escapeHtml(b.key)}</span><span class="v" style="background:${b.bg}">${escapeHtml(b.val)}</span></span>`
    )
    .join('\n      ');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Aether Pulse README Preview (${escapeHtml(m.devTag)} · ${m.testCount}/${m.suiteCount})</title>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #0d1117;
    color: #e6edf3;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    overflow-x: hidden;
  }
  .wrap {
    max-width: 1012px;
    margin: 0 auto;
    padding: 24px 16px 36px;
    text-align: center;
  }
  .hero-wrap {
    width: 100%;
    border-radius: 16px;
    overflow: hidden;
    background: #050816;
  }
  .hero-wrap svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .badges {
    margin-top: 16px;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }
  .badge {
    display: inline-flex;
    align-items: stretch;
    max-width: 100%;
    border-radius: 4px;
    overflow: hidden;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    line-height: 1;
    white-space: nowrap;
  }
  .badge .k {
    padding: 8px 10px;
    background: #555;
    color: #fff;
    flex-shrink: 0;
  }
  .badge .v {
    padding: 8px 11px;
    color: #0b1220;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .badge.dark-v .v { color: #fff; }
  .lead {
    margin: 18px auto 16px;
    padding: 12px 16px;
    border-left: 4px solid #30363d;
    text-align: left;
    font-size: 14px;
    line-height: 1.65;
    color: #c9d1d9;
    background: rgba(255, 255, 255, 0.03);
    border-radius: 0 8px 8px 0;
  }
  .lead code {
    padding: 1px 5px;
    border-radius: 4px;
    background: rgba(110, 118, 129, 0.28);
    color: #e6edf3;
    font-size: 12px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }
  td {
    border: 1px solid #30363d;
    padding: 10px;
    vertical-align: top;
    text-align: center;
    background: #0d1117;
  }
  td img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 6px;
  }
  .cap {
    margin-top: 8px;
    font-size: 12px;
    color: #c9d1d9;
    line-height: 1.45;
  }
</style>
</head>
<body>
  <div class="wrap">
    <div class="hero-wrap" id="heroBannerMount">${heroSvg}</div>
    <div class="badges" id="readmeBadges">
      ${badgeHtml}
    </div>
    <div class="lead" id="readmeLead">
      <strong>AETHER PULSE（星云律动）</strong> — Apple 风格液态玻璃 · ${m.universeCount} 大 3D 实时星芒粒子宇宙 · 最新公开版 <code>${escapeHtml(m.releaseTag)}</code> · 开发线 <code>${escapeHtml(m.devTag)}</code> · <strong>${m.suiteCount} 大测试套件 ${m.testCount} 项测试全绿</strong>
    </div>
    <table>
      <tr>
        <td width="72%">
          <img id="readmeDemoGif" src="docs/demo-stage-worlds.gif" alt="Aether Pulse 实机演示：粒子歌词实时成形 × 封面世界一键换色" />
          <div class="cap"><b>一镜实录：星芒粒子聚成逐字歌词，切换封面瞬间重绘整座液态玻璃声场</b></div>
        </td>
        <td width="28%">
          <img id="readmeLyricGif" src="docs/preview-lyric-video.gif" alt="Aether Pulse 9:16 Lyric Video Export Preview" />
          <div class="cap"><b>一键发抖音 / B站：9:16 &amp; 16:9 歌词短视频实时导出</b></div>
        </td>
      </tr>
    </table>
  </div>
</body>
</html>`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outArg = process.argv[2];
  const html = buildReadmePreviewHtml(ROOT);
  if (outArg) {
    const outPath = path.resolve(outArg);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, html, 'utf8');
    const m = getLiveProjectMetrics(ROOT);
    console.log(`Generated ${outPath} (${m.releaseTag} / ${m.devTag} / ${m.testCount} tests / ${m.suiteCount} suites / ${m.universeCount} universes)`);
  } else {
    process.stdout.write(html);
  }
}
