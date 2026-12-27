import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyGatewayRoute, createRequestMetrics } from '../server/request-metrics.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('request-metrics (v2.9.2) gateway latency telemetry, HEAD audio proxy & website SHA copy', () => {
  it('classifies API routes cleanly and ignores static assets and /api/health', () => {
    assert.equal(classifyGatewayRoute('/index.html'), null);
    assert.equal(classifyGatewayRoute('/api/health'), null);
    assert.equal(classifyGatewayRoute('/api/search'), 'search');
    assert.equal(classifyGatewayRoute('/api/lyric'), 'lyric');
    assert.equal(classifyGatewayRoute('/api/track/url'), 'track-url');
    assert.equal(classifyGatewayRoute('/api/track/match'), 'track-match');
    assert.equal(classifyGatewayRoute('/api/proxy/audio'), 'proxy-audio');
    assert.equal(classifyGatewayRoute('/api/proxy/image'), 'proxy-image');
    assert.equal(classifyGatewayRoute('/api/charts/kuwo/16'), 'charts');
  });

  it('computes bounded rolling p50/p95 latency and 5xx error rates accurately', () => {
    const m = createRequestMetrics({ windowSize: 10 });
    for (let i = 1; i <= 10; i++) {
      m.record('/api/search', i * 10, i === 10 ? 502 : 200);
    }
    const snap = m.getSnapshot();
    assert.equal(snap.totalRequests, 10);
    assert.equal(snap.totalErrors, 1);
    assert.equal(snap.routes.search.p50Ms, 50);
    assert.equal(snap.routes.search.p95Ms, 100);
    assert.equal(snap.routes.search.errorRate, 0.1);

    // Overflow ring buffer cleanly
    for (let i = 0; i < 15; i++) m.record('/api/search', 5, 200);
    const snap2 = m.getSnapshot();
    assert.equal(snap2.routes.search.count, 25);
    assert.equal(snap2.routes.search.p50Ms, 5);
    assert.equal(snap2.routes.search.p95Ms, 5);
  });

  it('wires requestMetrics, audio HEAD proxy & error guards into server/index.mjs and SHA copy into website', () => {
    const srv = fs.readFileSync(path.join(ROOT, 'server/index.mjs'), 'utf8');
    const webHtml = fs.readFileSync(path.join(ROOT, 'website/index.html'), 'utf8');
    const webMain = fs.readFileSync(path.join(ROOT, 'website/main.js'), 'utf8');

    assert.match(srv, /createRequestMetrics/);
    assert.match(srv, /metrics:\s*requestMetrics\.getSnapshot\(\)/);
    assert.match(srv, /req\.method === 'GET' \|\| req\.method === 'HEAD'/);
    assert.match(srv, /Invalid or upstream audio fetch failed/);
    assert.match(webHtml, /id="btnCopyPrimarySha"/);
    assert.match(webHtml, /id="primaryInstallTip"/);
    assert.match(webMain, /btnCopyPrimarySha/);
    assert.match(webMain, /primaryInstallTip/);
  });
});
