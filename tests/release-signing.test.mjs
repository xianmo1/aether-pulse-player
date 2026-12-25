import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  REQUIRED_ANDROID_SIGNING_SECRETS,
  validateAndroidSigningEnv,
} from '../scripts/verify-android-signing-env.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

describe('release signing fail-fast guard (zero hardcoded fallback)', () => {
  it('ensures release.yml and android/app/build.gradle contain zero hardcoded signing fallbacks', () => {
    const releaseYml = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8');
    const buildGradle = fs.readFileSync(path.join(ROOT, 'android', 'app', 'build.gradle'), 'utf8');

    assert.equal(/aetherpulse2026/i.test(releaseYml), false, 'Hardcoded keystore password fallback must not exist in release.yml');
    assert.equal(/keytool\s+-genkeypair/i.test(releaseYml), false, 'Auto-generated throwaway keystore fallback must not exist in release.yml');
    assert.ok(releaseYml.includes('scripts/verify-android-signing-env.mjs'), 'release.yml must invoke verify-android-signing-env.mjs');
    assert.equal(/\?:\s*"aetherpulse"/i.test(buildGradle), false, 'build.gradle must not contain hardcoded fallback signing values');
  });

  it('fails non-zero and names the exact missing secret whenever any of the 4 secrets is omitted', () => {
    const validEnv = {
      ANDROID_KEYSTORE_BASE64: Buffer.alloc(256, 0x30).toString('base64'),
      ANDROID_KEYSTORE_PASS: 'strong-pass-1',
      ANDROID_KEY_ALIAS: 'aetherpulse',
      ANDROID_KEY_PASS: 'strong-pass-1',
    };

    assert.equal(validateAndroidSigningEnv(validEnv).ok, true);

    const scriptPath = path.join(ROOT, 'scripts', 'verify-android-signing-env.mjs');
    for (const omittedKey of REQUIRED_ANDROID_SIGNING_SECRETS) {
      const env = { ...validEnv, [omittedKey]: '' };
      const res = validateAndroidSigningEnv(env);
      assert.equal(res.ok, false);
      assert.deepEqual(res.missing, [omittedKey]);
      assert.ok(res.error.includes(omittedKey));

      const proc = spawnSync(process.execPath, [scriptPath], {
        env: { PATH: process.env.PATH, ...env },
        encoding: 'utf8',
      });
      assert.notEqual(proc.status, 0, `Script must exit non-zero when ${omittedKey} is missing`);
      assert.ok((proc.stderr || '').includes(omittedKey), `Error output must name missing secret ${omittedKey}`);
    }
  });
});
