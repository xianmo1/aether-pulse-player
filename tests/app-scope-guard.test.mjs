import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('app-scope-guard (v2.5.5) render-loop lexical scope & singleton safety', () => {
  it('ensures no identifier declared inside bindEvents() is referenced in module scope or frame()', () => {
    const src = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    const lines = src.split(/\r?\n/);
    const bindStart = lines.findIndex((l) => /^function bindEvents\(/.test(l));
    assert.ok(bindStart > 0, 'bindEvents() must exist in public/js/app.js');

    let depth = 0;
    let bindEnd = -1;
    for (let i = bindStart; i < lines.length; i++) {
      for (const ch of lines[i]) {
        if (ch === '{') depth += 1;
        else if (ch === '}') {
          depth -= 1;
          if (depth === 0) {
            bindEnd = i;
            break;
          }
        }
      }
      if (bindEnd !== -1) break;
    }
    assert.ok(bindEnd > bindStart, 'bindEvents() closing brace must be balanced');

    const beforeBind = lines.slice(0, bindStart).join('\n');
    const insideBind = lines.slice(bindStart, bindEnd + 1).join('\n');
    const afterBind = lines.slice(bindEnd + 1).join('\n');

    const topLevelDecls = new Set();
    for (const m of beforeBind.matchAll(/^(?:const|let|var|(?:async\s+)?function)\s+([A-Za-z_$][\w$]*)/gm)) {
      topLevelDecls.add(m[1]);
    }
    for (const m of beforeBind.matchAll(/import\s+(?:\{([^}]+)\}|([A-Za-z_$][\w$]*))/g)) {
      if (m[2]) topLevelDecls.add(m[2]);
      if (m[1]) {
        for (const spec of m[1].split(',')) {
          const name = spec.trim().split(/\s+as\s+/).pop().trim();
          if (name) topLevelDecls.add(name);
        }
      }
    }

    const leaked = [];
    for (const m of insideBind.matchAll(/^\s{2}(?:const|let|var|(?:async\s+)?function)\s+([A-Za-z_$][\w$]*)/gm)) {
      const name = m[1];
      if (topLevelDecls.has(name)) continue;
      const re = new RegExp(`\\b${name}\\b`);
      if (re.test(afterBind) || re.test(beforeBind)) {
        leaked.push(name);
      }
    }
    assert.deepEqual(leaked, [], `Identifiers declared inside bindEvents() leaked to outer scope: ${leaked.join(', ')}`);
  });

  it('hoists breathingCoach, audioMeter, and lufsMeter cleanly to module top-level scope', () => {
    const src = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(src, /^const breathingCoach = new BreathingCoachController\(\);/m);
    assert.match(src, /^const audioMeter = new AudioTelemetryMeter\(\);/m);
    assert.match(src, /^const lufsMeter = new LufsLoudnessTracker\(\);/m);
  });
});
