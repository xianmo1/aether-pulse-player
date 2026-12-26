import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeCrashText,
  buildCrashIssueUrl,
  createCrashDiagnostics,
} from '../public/js/crash-diagnostics.js';

describe('crash-diagnostics strictly opt-in error capture & PII redaction', () => {
  it('stays strictly OFF by default and records nothing unless explicitly enabled', () => {
    let notified = 0;
    const diag = createCrashDiagnostics({
      getVersion: () => '1.7.0',
      getPlatform: () => 'win32',
      onReportRecorded: () => {
        notified += 1;
      },
    });

    assert.equal(diag.isEnabled(), false);
    assert.equal(diag.recordError('error', new Error('should be ignored')), null);
    assert.equal(diag.getReports().length, 0);
    assert.equal(notified, 0);

    diag.setEnabled(true);
    const entry = diag.recordError('error', new Error('AudioContext failed'));
    assert.ok(entry);
    assert.equal(diag.getReports().length, 1);
    assert.equal(notified, 1);
  });

  it('redacts OS user paths and platform session cookies/tokens before saving or reporting', () => {
    const raw = [
      'Error at C:\\Users\\Alice\\Music\\song.flac',
      'at /Users/bob/Desktop/app.js:12',
      'at /home/charlie/aether/index.mjs:44',
      'headers: MUSIC_U=secret_netease_val; qm_keyst=secret_qq_val&token=abcdef123456',
    ].join('\n');

    const safe = sanitizeCrashText(raw);
    assert.ok(!safe.includes('Alice'));
    assert.ok(!safe.includes('bob'));
    assert.ok(!safe.includes('charlie'));
    assert.ok(!safe.includes('secret_netease_val'));
    assert.ok(!safe.includes('secret_qq_val'));
    assert.ok(!safe.includes('abcdef123456'));
    assert.ok(safe.includes('<USER_HOME>'));
    assert.ok(safe.includes('MUSIC_U=<REDACTED>'));
    assert.ok(safe.includes('qm_keyst=<REDACTED>'));
    assert.ok(safe.includes('token=<REDACTED>'));
  });

  it('builds a pre-filled GitHub Issue URL containing only sanitized diagnostics', () => {
    const url = buildCrashIssueUrl({
      version: '1.7.0',
      platform: 'electron-win32',
      at: '2026-12-26T12:00:00.000Z',
      message: 'Failed loading C:\\Users\\SecretUser\\track.mp3?token=tok999',
      stack: 'TypeError: boom\n    at C:\\Users\\SecretUser\\app.js:99',
    });

    assert.ok(url.startsWith('https://github.com/xianmo1/aether-pulse-player/issues/new?'));
    assert.ok(!url.includes('SecretUser'));
    assert.ok(!url.includes('tok999'));
    assert.ok(url.includes('v1.7.0'));
  });
});
