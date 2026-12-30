# Changelog

All notable changes to **Aether Pulse（星云律动）** are documented in this file.

## [2.10.1] - 2026-12-30
### Desktop Startup & Runtime Jank Fix (Performance Profiling & Adaptive Throttling)
- **Non-Blocking Startup & Parallel WebGL2 Shader Compilation (`public/js/particle-engine.js`, `public/js/app.js`)**:
  - Deferred WebGL2 initialization (`deferInit: true`) past double-`rAF` + `80ms` so the UI shell, cover, and lyrics paint first; deferred `probeWebGpuCapability` idle slice to `3500ms`.
  - Added `KHR_parallel_shader_compile` async program linking (`nebulaProg`, `particleProg`, `trailProg`) so the 1000-line particle uber-shader no longer blocks the main thread during cold start.
  - Added `uStartupFade` + 700ms staged particle ramp-in (`25% → 100%`), deferred Ping-Pong trail FBO creation (`450ms`), skipped 5 MB upfront zero-buffer uploads, and made cover point-cloud sampling lazy (`queueCoverPointCloud`, sampled only on preset 8 `covercloud`).
  - Verified RTX 4060 cold-start `wallBootMs`: `2,857ms → 441ms (-84.6%)`, `DCL`: `2,730ms → 369ms (-86.5%)`, `maxLongTaskMs`: `2,342ms → 1,174ms (-49.9%)`; Software GPU `wallBootMs`: `2,522ms → 496ms (-80.3%)`, `maxLongTaskMs`: `1,791ms → 115ms (-93.6%)`, `TBT`: `2,298ms → 65ms (-97.2%)`.
- **60/30 FPS Pacing, Zero-GPU Idle/Blur/Minimize Stop & Software GPU Detection (`public/js/app.js`, `public/js/perf-governor.js`, `electron/main.mjs`)**:
  - Added high-refresh `setTimeout`+`rAF` pacing (`schedulePacedFrame`) capping active rendering at `60 FPS` (`ultra`/`balanced`) or `30 FPS` (`eco`/`battery_guard`) instead of burning 240Hz.
  - Stopped `rAF` completely (`0 FPS`, `0 GPU`) during idle (`3.5s`), window `blur`, `document.hidden`, and Electron `minimize`/`hide`, with lightweight `250ms` audio-only background housekeeping. Fixed `StageSyncBridge.connected` false-positive keeping `rAF` alive indefinitely.
  - Added `isSoftwareRenderer` detection (SwiftShader / Microsoft Basic Render Driver / llvmpipe / WARP) starting auto tier in `eco` (`28K` particles, `10px` blur, no trails) and stepping smoothly to `battery_guard` (`14K` particles, `0px` blur) under sustained load.
- **Liquid Glass Blur Budget & DOM/Style Recalc Reduction (`public/styles.css`, `public/design-tokens.css`, `public/ui-revolution.css`, `public/js/lyrics-engine.js`)**:
  - Budgeted default `--glass-blur` from `36px` to `18px` (bar `16px`, drawer `20px`) with tier caps (`ultra 22px / balanced 16px / eco 10px / battery_guard 0px`) and solid fallback in `battery_guard`.
  - Quantized lyric DOM styles, karaoke `--p` progress (`2%`), and progress bar width (`0.2%`), throttled lyric DOM updates to `30Hz`, cached cover/play transforms & EQ bars, and throttled `renderDynamicCoverFx` in lower tiers.
- **Tests & Sync**: Expanded regression assertions in `tests/startup-perf.test.mjs`, `tests/perf-governor.test.mjs`, and `tests/window-state.test.mjs`; HarmonyOS NEXT `rawfile` synced with `0` drift; **473/473 tests passing across 163 suites**.

## [2.10.0] - 2026-12-30
### UI Revolution Milestone (Steps 1–36): Apple Liquid Glass Overhaul, Full Accessibility, Resilience & Viewport Hardening
- **Apple Liquid Glass UI Revolution & Design Tokens (`public/design-tokens.css`, `public/ui-revolution.css`, `website/ui-revolution.css`)**:
  - Standardized 4-tier radii (`10 / 14 / 22 / 999px`), Apple HIG typography scale (`>= 11px` labels), 2-tier functional Liquid Glass (zero nested glass), strict 1:1 uncropped cover frame with blurred ambient fill, consolidated single-row topbar with detached `···` popover, compact morph drawer with search & scroll fades, mobile 4-tab bottom navigation, and single-source README preview generator (`scripts/render-readme-preview.mjs`).
- **Full Accessibility Suite (Steps 26–31)**:
  - Keyboard navigation with unified `#7be8ff` `:focus-visible` rings (zero bare `outline: none`) and overlay focus-in / `Esc` / restore.
  - Full ARIA semantics across Player, Website & `share.html` (accessible names, `role="dialog"`, `aria-modal`, `aria-live`, slider `aria-valuetext`).
  - WCAG AA contrast token hardening (`>= 4.5:1` body, `>= 3:1` large text), full `prefers-reduced-motion` & `prefers-reduced-transparency` coverage, `forced-colors: active` Windows High Contrast tokens, 200% zoom reflow, and `44×44pt` mobile / `>= 28px` desktop hit targets.
- **Performance, Resilience, Extreme Content, IME & Viewport Hardening (Steps 32–36)**:
  - Pre-applied revision classes eliminating CLS spike (`0.5046 → 0.0362`), explicit image dimensions/`decoding="async"`/lazy loading, deduplicated preloads, and aligned Service Worker `CORE_SHELL`.
  - Shared `resilience.js` across all 3 surfaces: safe storage & EQ sanitizer, capped exponential retry/backoff limiters, single-shot image fallback, offline/online status banner, unified empty/error state cards with recovery actions, `setTextWithTooltip` overflow protection, and capture-phase Chinese IME composition guard (`installImeFormGuard`) with full 5 semantic attributes on all 27 inputs.
  - Shared 4-edge safe-area inset tokens (`--*-safe-{top,right,bottom,left}`), `100dvh` dynamic viewport tokens, `installViewportKeyboardGuard` (`visualViewport` soft-keyboard tracking & pinch-zoom guard), short-landscape layouts (`844×390`, `932×430`, `1024×600`) with zero overlaps/clipping, and iOS `>= 16px` touch input font-size protection.
- **Cross-Platform & Automated Tests**: Synced HarmonyOS NEXT `rawfile` bundle (`0` drift), **473 passing tests across 163 suites (0 failures)**, `305` files syntax-checked cleanly.

## [2.9.49] - 2026-12-28
### Batch E Audit Round 48: Offline-Cache Stream Timeout & Atomic Writes, Local-Recommend Coprime Stride & Android Proxy SSRF/Header Guard
- **Offline Audio Cache Full-Body Timeout, 5 MB Cover Cap & Unique Atomic Temps (`server/offline-cache.mjs`)**:
  - Kept the `AbortController` timeout active across the entire audio body read in `cacheTrackFromUpstream()` (previously cleared immediately after headers resolved, allowing stalled CDNs to hang and lock `inFlightPrefetches` indefinitely), and capped cover downloads at 5 MB before/during streaming.
  - Replaced shared `.pid.tmp` temp paths with collision-free unique `.pid.ts.rand.tmp` atomic writes with error cleanup across index, audio, cover, and lyric writes.
- **Local Daily Recommendations Coprime Stride & Case-Insensitive Artist Merging (`server/local-recommend.mjs`)**:
  - Picked a stride coprime to `localTracks.length` (fixing libraries with 7, 14, 21, ... tracks collapsing 4 local picks onto the same single song due to `(seed + i * 7) % 7 === seed % 7`).
  - Merged artist taste scores case-insensitively, split `feat.`/`ft.` duets, and filtered placeholder artists (`Unknown Artist`, `Various Artists`).
- **Android `LocalMediaProxy` Native HTTP SSRF Redirect Guard & Bounded Header Reader (`android/app/src/main/java/com/aetherpulse/android/LocalMediaProxy.java`)**:
  - Replaced automatic `setInstanceFollowRedirects(followRedirects)` inside `handleNativeHttp()` with a 5-hop manual redirect loop validating every redirect hop against `isPrivateOrLoopbackHost()` (expanded to cover IPv6 ULA `fc`/`fd`, link-local `fe80:`, and `::ffff:` mapped addresses) and stripping cross-host `Cookie`/`Authorization` headers.
  - Bounded `readLine()` at 16 KB and header count at 64 (`HTTP 431`) to prevent malformed loopback header exhaustion.
- **Release Sync & iOS CI Runner Restoration (`website/version.json`, `.github/workflows/release.yml`)**: Synced verified live `v2.9.46` 6-platform sizes & SHA-256 digests into `website/version.json`, and restored `build-ios` to the verified `macos-15-intel` runner (`macos-15` received 0 runners and auto-cancelled on `v2.9.47`/`v2.9.48`).
- **Unit Tests**: Added `tests/offline-recommend-android-proxy-hardening.test.mjs` (**443 passing tests across 155 suites, 0 failures**).

## [2.9.48] - 2026-12-28
### Batch E Audit Round 47: Lyric-Video CORS Taint & Recorder Safety, NetEase Album Date / QQ QR Expiry & Share-Link/QR Hardening
- **Lyric Video Exporter CORS Taint Prevention & `MediaRecorder.start()` Recovery (`public/js/visual-studio.js`)**:
  - Passed `{ requireClean: true }` to all three video templates (`liquid` / `vinyl` / `cinema`) in `drawVideoFrame()` and wrapped `compositor.captureStream(30)` so cross-origin covers without CORS headers fall back cleanly to Liquid Glass gradient art instead of tainting the canvas and crashing with `SecurityError`.
  - Cached cover readback checks in a `WeakMap` with a single reusable 1×1 probe canvas (eliminating 30 DOM `<canvas>` allocations/sec while recording) and wrapped `recorder.start(250)` in `try/catch` so startup failures never leave `isRecording` permanently stuck `true` or leak capture tracks.
- **NetEase Album Invalid-Date Crash Guard & QQ QR Session Expiry (`server/providers/netease.mjs`, `server/providers/qqmusic.mjs`)**:
  - Guarded `normalizeNeteaseAlbum()` via `formatNeteasePublishDate()` so corrupted or out-of-range `publishTime` values never throw `RangeError: Invalid time value` and abort album searches, and normalized unknown quality tiers cleanly in `getNeteaseSongUrl()`.
  - Expired stale QQ QR sessions locally (> 10 min) inside `checkQQQr()` and purged `statusCode === 65` expired tokens immediately.
- **Share-Link Scheme Guard, Preset Casing & Cached QR Reed-Solomon Generator (`public/js/share-link.js`, `public/js/qrcode-mini.js`)**:
  - Restricted `encodeShareLandingUrl()` `baseUrl` to `http://` / `https://`, canonicalized `preset` to lowercase in encoder & decoder, and cached GF(256) Reed-Solomon generator polynomials in `qrcode-mini.js`.
- **Unit Tests**: Added `tests/studio-providers-qr-hardening.test.mjs` (**440 passing tests across 154 suites, 0 failures**).

## [2.9.47] - 2026-12-28
### Batch E Audit Round 46: Critical M4A `©nam`/`©ART`/`©alb` Tag Recovery, LUFS `Infinity`/`NaN` Guard & Apple Silicon iOS CI Runner
- **Critical `.m4a` / `.mp4` Metadata Parsing Fix & Hyphenated Artist Preservation (`server/local-library.mjs`)**:
  - Fixed `parseMp4Atoms()` reading atom FourCC codes with `'ascii'` (which stripped the `0x80` high bit and turned `0xA9` `'©'` into `0x29` `')'`, causing 100% of local `.m4a`/AAC/ALAC files to silently miss `©nam`, `©ART`, and `©alb` tags!) — switched to `'latin1'` so all Apple/iTunes M4A tags decode accurately.
  - Updated `parseFilenameFallback()` to prefer spaced separators (`/\s+[-–—]\s+/`) before tight hyphens so hyphenated artists like `"Jay-Z - Empire State.m4a"` and `"Lo-Fi - Midnight Rain.flac"` never split mid-name.
- **LUFS / 4× True Peak `Infinity`/`NaN` Immunity & Zero-GC Arithmetic (`public/js/lufs-meter.js`)**:
  - Guarded `estimateTruePeakDb()` and `LufsLoudnessTracker.update()` against `NaN` and `±Infinity` PCM sample spikes, and replaced per-frame `.toFixed()` string allocations with arithmetic rounding.
- **iOS CI Build Reliability & Speed (`.github/workflows/release.yml`)**:
  - Migrated `build-ios` from scarce `macos-15-intel` (which timed out/cancelled waiting in the queue on `v2.9.37`) to native Apple Silicon `macos-15` for faster arm64 `xcodebuild` compilation and zero contention with `build-macos`.
- **Unit Tests**: Added `tests/m4a-lufs-ci-ios-fixes.test.mjs` (**437 passing tests across 153 suites, 0 failures**).

## [2.9.46] - 2026-12-28
### Batch E Audit Round 45: Kuwo Entity/LRC Rollover Fix, Store Backup Cover Allowlist & KRC Zip-Bomb / Prism Zero-GC Guard
- **Kuwo Artist HTML-Entity & LRC Minute-Rollover Fixes (`server/providers/kuwo.mjs`)**:
  - Fixed `decodeArtist()` ordering so apostrophe/quote entities (`&#39;`, `&apos;`, `&quot;`) are decoded **before** replacing bare `&` with ` / ` (fixing corrupted artist names like `"B / apos;z"` and `"Guns / #39;n / #39;Roses"`).
  - Rewrote `formatLrcTimestamp()` using integer centiseconds so values like `59.996s` roll over cleanly to `[01:00.00]` instead of emitting invalid `[00:60.00]`, and guarded against `NaN`/negative timestamps.
- **Session Store Backup Cover Scheme Allowlist & Array Rejection (`server/store.mjs`)**:
  - Added `sanitizeBackupCover()` (`https:`, `http:`, raster `data:image/*`, safe relative `/`) across track and playlist covers in `importSafeBackup()`, rejected JSON array root payloads cleanly, and guarded `fee` against `NaN`.
- **KuGou KRC Zlib Decompression-Bomb Protection & Prism Post-FX Zero-GC (`server/providers/kugou.mjs`, `public/js/prism-postfx.js`)**:
  - Enforced `'krc1'` 4-byte magic validation, a 2 MB compressed input cap, and `zlib.inflateSync(..., { maxOutputLength: 2 MB })` in `decryptKrcBuffer()` to block malicious decompression bombs from OOM-crashing the local gateway.
  - Replaced 60 FPS `.toFixed(6)` / `.toFixed(4)` string allocations in `computePrismPostFxParams()` with arithmetic rounding.
- **Unit Tests**: Added `tests/kuwo-store-krc-prism-fixes.test.mjs` (**434 passing tests across 152 suites, 0 failures**).

## [2.9.45] - 2026-12-28
### Batch E Audit Round 44: Circuit-Breaker Storm/Clock Guard, Mosaic Proxy Dedupe & XSS Fix, Updater Unhandled-Rejection Safety
- **Circuit Breaker Backoff-Escalation & Backward-Clock Guard (`server/circuit-breaker.mjs`)**:
  - Guarded `recordFailure()` so concurrent in-flight failures completing after the breaker is already `OPEN` never repeatedly escalate `tripCount`/`cooldownMs` to 5 minutes from a single network hiccup.
  - Re-anchored `openedAt` in `canRequest()` and clamped elapsed time in `getSnapshot()` against backward NTP/system clock jumps, and capped exponential backoff shifts safely.
- **2×2 Album Mosaic Proxy Cover Dedupe & Scheme Allowlist (`public/js/mosaic-cover.js`)**:
  - Preserved discriminating identity query parameters (`url`, `id`, `mid`, `hash`, `pic`, `album`, `songid`) during cover deduplication so proxied `/api/cover?url=...` and local `/api/local/cover?id=...` playlists render true 2×2 mosaics instead of collapsing to a single tile, while still deduplicating CDN resize variants.
  - Enforced an explicit URL scheme allowlist (`https:`, `http:`, raster `data:image/*`, safe relative `/`), blocking `javascript:`, `data:text/html`, and protocol-relative `//` URLs.
- **Updater Stream Abort Safety, Windows Checksum Paths & Web En/Em-Dash Filenames (`server/updater-core.mjs`, `website/local-audio-helper.js`)**:
  - Attached a detached rejection guard to `reader.read()` inside `readStreamWithIdleTimeout()` so late `AbortError` rejections after timeout wins `Promise.race` never emit Node `unhandledRejection` crashes, supported backslash paths (`dist\...`) in `parseSha256Sums()`, and handled spaced `–`/`—` dashes in `parseTrackFilenameMeta()`.
- **Unit Tests**: Added `tests/breaker-mosaic-updater-fixes.test.mjs` (**431 passing tests across 151 suites, 0 failures**).

## [2.9.44] - 2026-12-28
### Batch E Audit Round 43 (150 Test Suites Milestone!): Windowed Session Resume & Cover Allowlist, QRC Parentheses & Binary-Search Trans, Smart-Curator Clock Guard
- **Session Persistence Cover Allowlist, Active-Track Windowing & Remap Fix (`public/js/session-resume.js`)**:
  - Restricted persisted track covers to `https:`, `http:`, or safe relative `/` paths (blocking `javascript:` / `//` injection on session restore).
  - Centered the 120-track persistence window around `currentIndex` when queues exceed `MAX_SAVED_QUEUE_TRACKS` so the currently playing track is never dropped back to index 0 across restarts, and remapped `currentIndex` cleanly during `deserializePlaybackSession()` whenever missing demo/invalid entries are filtered out.
- **QRC Parentheses Preservation, O(N log M) Bilingual Alignment & PiP DOM Deduplication (`public/js/lyrics-engine.js`)**:
  - Fixed `parseQrc()` regex (`/(.+?)\((\d+),(\d+)\)/g`) so lyrics containing literal parentheses (e.g. `"我爱(你)"`) no longer lose their opening `(`.
  - Upgraded `buildUnifiedLyrics()` translation alignment from `O(N×M)` linear scan to `O(N log M)` binary search, and deduplicated 60 FPS `pipMainEl`/`pipSubEl` `textContent` writes in Document PiP.
- **Smart Mix Curator Clock-Skew, `NaN` & O(N) Artist Interleave (`public/js/smart-curator.js`)**:
  - Clamped `(nowMs - playedAt)` to `>= 0` (preventing clock-skewed future timestamps from granting unbounded `+1000` recency scores), guarded `playCount`/`playedAt`/`likedAt` against `NaN`, replaced `O(N²)` `Array.shift()` with cursor-indexed `O(N)` interleaving, and unified `feat.`/`ft.` duet buckets.
- **150 Test Suites Milestone**: Added `tests/session-lyrics-curator-150-milestone.test.mjs` (**428 passing tests across 150 suites, 0 failures**).

## [2.9.43] - 2026-12-28
### Batch E Audit Round 42: Dual-Stage Sync Zero-GC/Init Fix, Cached Key-Estimator Chroma LUT & Tap-Tempo/Insights Guard
- **Dual-Monitor Stage Sync Zero-Alloc Packetization & Startup Frame Fix (`public/js/stage-sync-bridge.js`)**:
  - Hoisted `safeSyncNum()` and replaced 23 per-packet `.toFixed(4)` string allocations (690/sec at 30 Hz) with arithmetic rounding.
  - Initialized `StageSyncBridge.lastSentAt = -Infinity` so the initial `broadcast(payload, nowMs < 33)` frame on cold startup is never silently dropped, and detached `this.channel.onmessage = null` inside `close()` to prevent listener leaks.
- **Cached Chromagram Pitch-Class LUT & `NaN`-Safe Key Estimation (`public/js/key-estimator.js`)**:
  - Added a bounded `Int8Array` bin-to-pitch-class LUT cache in `spectrumBinsToChroma12()` (eliminating per-frame `Math.log2()` loops), supported optional `outChroma` buffer reuse, reused module-level `_rotated12` in `estimateMusicalKey()`, and guarded correlation inputs against `NaN`/negative chroma bins.
- **Tap-Tempo Clock-Jump Safety & Case-Normalized Listening Insights (`public/js/eq-profiles.js`, `public/js/listening-stats.js`)**:
  - Fixed `TapTempoTracker.tap(nowMs)` so `nowMs = 0` is respected (instead of falling through to `Date.now()`) and backward/non-monotonic timestamps reset the tap window cleanly.
  - Added case-insensitive artist deduplication and placeholder filtering (`未知歌手`, `本地歌手`, `Unknown Artist`, etc.) to `computeLocalListeningInsights()`.
- **Unit Tests**: Added `tests/sync-key-tap-insights.test.mjs` (**425 passing tests across 149 suites, 0 failures**).

## [2.9.42] - 2026-12-28
### Batch E Audit Round 41: Trailing-Silence `NaN` False-Skip Fix, Zero-Alloc Choreographer, Case-Normalized Persona & Short-Track DJ Fade
- **Trailing-Silence Trimmer `NaN` False-Skip Prevention & Zero-Alloc dBFS (`public/js/silence-trimmer.js`)**:
  - Guarded `TrailingSilenceTrimmer.update()` against `NaN` and negative `currentTime` values (previously `NaN < 0.75` evaluated `false`, bypassing the 75%/18s safety window and prematurely skipping tracks during startup buffering), and replaced 60 FPS `.toFixed(2)` allocations in `linearRmsToDbfs()` with arithmetic rounding.
- **Stage Choreographer 60 FPS Zero-Allocation & `nowMs = 0` Cooldown (`public/js/stage-choreographer.js`)**:
  - Initialized & reset `lastSwitchAt = -Infinity`, removed 60 FPS `.toFixed(3)` string allocations, and reused a pre-allocated `_steadyOut` snapshot on unchanged frames while preserving immutable snapshots on section transitions.
- **Case-Normalized Listening Persona & Ultra-Short Track DJ Crossfade Cap (`public/js/taste-card.js`, `public/js/dj-transition.js`)**:
  - Normalized artist names case-insensitively and excluded placeholder names (`未知歌手`, `unknown`, `本地歌手`) in `buildListeningPersona()`.
  - Fixed `computeSmartCrossfadePlan()` so `Math.max(0.8, ...)` never overrides `maxSafeFade` on ultra-short tracks (`< 3.6s`).
- **Unit Tests**: Added `tests/trimmer-choreographer-taste-dj.test.mjs` (**422 passing tests across 148 suites, 0 failures**).

## [2.9.41] - 2026-12-28
### Batch E Audit Round 40: Bucketed O(N) Playlist Health Audit, Unknown `pf:` Filter Fix, Scene-Code & Bookmark LRU/NaN Guards
- **Bucketed O(N) Fuzzy Duplicate Detection (`public/js/playlist-health.js`)**:
  - Replaced `O(N²)` full-scan pairwise similarity checks inside `auditTrackCollection()` with title-prefix & primary-artist bucketed lookup, accelerating 1,500-track playlist health audits by **50×–100×** (eliminating UI-thread stalls) while preserving identical cross-platform fuzzy duplicate detection.
- **Unrecognized Platform Filter & Scene-Code Validation (`public/js/queue-filter.js`, `public/js/scene-presets.js`)**:
  - Fixed unrecognized `pf:<unknown>` queue queries (e.g. `pf:spotify`) silently deactivating filtering and returning the entire unfiltered queue — unknown platform tags now activate filtering and return `0` matches accurately.
  - Fixed `sanitizeSceneConfig({ density: 0 })` snapping to `0.85` instead of clamping to `0.3`, and rejected JSON array payloads (`Array.isArray`) in `decodeSceneCode()`.
- **Track Bookmarks `NaN` Guard & Near-Cue LRU Refresh (`public/js/track-bookmarks.js`)**:
  - Rejected non-finite timestamps in `TrackBookmarkStore.add()` (preventing bogus `00:00` bookmarks on `NaN`) and refreshed track LRU recency when updating an existing near-timestamp cue.
- **Unit Tests**: Added `tests/health-filter-scene-bookmarks.test.mjs` (**419 passing tests across 147 suites, 0 failures**).

## [2.9.40] - 2026-12-28
### Batch E Audit Round 39: Playlist I/O Cover/Platform/Hyphen Hardening, LRC/SRT Sanitization & Lyric Syncer `NaN` Guard
- **Playlist M3U/JSON Import Security & Hyphenated Artist Parsing (`public/js/playlist-io.js`)**:
  - Allowlisted cover URL schemes (`https:`, `http:`, `data:image/*`, relative `/`) in `safeExportCover()` (blocking `javascript:` / `data:text/html` injection in imported playlists) and enforced `ALLOWED_IMPORT_PLATFORMS` + `MAX_IMPORT_TRACKS = 2000` across both M3U and JSON parsers.
  - Updated `splitArtistTitle()` to prefer spaced separators (`\s+[-–—]\s+`) before tight hyphens so hyphenated artists like `"Jay-Z - Empire State"` and `"Ne-Yo - So Sick"` split cleanly instead of truncating at `"Jay"` / `"Ne"`.
- **Calibrated `.LRC` / `.SRT` Subtitle Structural Sanitization (`public/js/lyric-exporter.js`)**:
  - Stripped embedded newlines inside LRC lyric/translation rows so multi-line strings never emit untimestamped orphan lines, and normalized blank double-newlines and `-->` tokens inside SRT cues for strict CapCut/Jianying/Premiere compatibility.
- **Interactive Tap-Sync Studio `NaN` Index/Time Guard (`public/js/lyric-syncer.js`)**:
  - Guarded `LyricTapSyncSession.setLineTime()` with `Number.isInteger()` and `Number.isFinite()` so non-numeric indices or timestamps return `false` safely instead of throwing `TypeError`.
- **Unit Tests**: Added `tests/playlist-lyric-io-hardening.test.mjs` (**416 passing tests across 146 suites, 0 failures**).

## [2.9.39] - 2026-12-28
### Batch E Audit Round 38: AudioEngine Log-Bin LUT/Zero-GC/Dispose, Pre-Send LAN TLS Pinning & Website Recorder Safety
- **AudioEngine 60 FPS Log-Bin LUT, Zero-Alloc Metrics & Full `dispose()` (`public/js/audio-engine.js`, `public/js/app.js`)**:
  - Cached the 64-entry log-scaled FFT index table (`_logBinStarts`/`_logBinEnds`) eliminating **128 `Math.pow()` calls per frame (7,680/sec)** and reused a pre-allocated `_metricsOut` object in `getMetrics()` to eliminate per-frame heap churn.
  - Added `AudioEngine.dispose()` (clearing pending seek handlers, sleep timer, synth/mic/ambient/binaural chains, and closing `AudioContext`) and wired it into `app.js`'s `pagehide` handler.
- **LAN Sync Pre-Send TLS Certificate Pinning & Malformed-Fingerprint Crash Guard (`server/lan-sync.mjs`)**:
  - Validated `expectedFp.length === 64` before calling `crypto.timingSafeEqual()` (preventing an uncaught `RangeError` crash on malformed/truncated fingerprints).
  - Verified the server's TLS SHA-256 certificate fingerprint on the TLS socket's `'secureConnect'` event **before writing any `POST` backup payload bytes** (preventing data leakage to a MITM peer), and added `res.on('error', fail)` so dropped LAN sockets reject cleanly instead of hanging.
- **Website 9:16 Video Recorder Startup & `pagehide` Teardown (`website/main.js`)**:
  - Wrapped `rec.start(250)` in `try/catch` (releasing captured tracks and resetting UI state on encoder failure) and wired `abortActiveWebRecorder()` into `pagehide` so navigating away mid-recording cleanly halts capture and frees MediaStream tracks.
- **Unit Tests**: Added `tests/audio-metrics-lan-tls-webrec.test.mjs` (**413 passing tests across 145 suites, 0 failures — 145 Test Suites Milestone!**).

## [2.9.38] - 2026-12-28
### Batch E Audit Round 37: Vocal Isolator Mono-Zero Fix, Website Deep-Link/Charge/Gradient Fixes & iOS Swift Bumper Sync
- **Vocal Isolator Mono-Zero Preservation (`public/js/vocal-isolator.js`)**:
  - Fixed `Number(spatialSide) || 1` and `Number(spatialMid) || 1` inside `computeCombinedMsGains()` where explicit `0` (Mono stereo-width mode!) snapped back to `1`, restoring exact mono compatibility alongside Vocal Isolator and removing `.toFixed(4)` allocations.
- **Website Duplicate Deep-Link Click Bug, Mobile Scroll Charge Cancel, Video-Wall Gradient Cache & FAQ Sync (`website/main.js`, `website/webgl-stage.js`, `website/widgets.js`)**:
  - Removed the duplicated `parseIncomingStageDeepLink()` block erroneously embedded inside `.wall-card-featured`'s click listener (which had reverted users back to a `?c=...` share link when trying the featured card).
  - Added `WebGLStageEngine.cancelCharge()` wired to `pointercancel` and `blur` so mobile touch scrolling never leaves a charging singularity stuck active.
  - Reset `_welcomeAnnounced = false` in `DownloadCeremony.launch()`, pre-cached per-card `bgGrad` `CanvasGradient` once in `initVideoWall()` (eliminating up to 240 gradient allocations/sec), and updated `FAQ_ITEMS` LAN sync copy to accurately document zero-dependency HTTPS TLS + SHA-256 fingerprint pinning.
- **Cross-Platform Version Bumper Completeness (`scripts/bump-version.mjs`, `ios/App/App/CapacitorView.swift`, `ios/App/App/AppDelegate.swift`)**:
  - Extended `bump-version.mjs` to keep `CapacitorView.swift` and `AppDelegate.swift` fallback version strings atomically synchronized with `package.json` on every release.
- **Unit Tests**: Added `tests/vocal-website-bumper-fixes.test.mjs` (**410 passing tests across 144 suites, 0 failures**).

## [2.9.37] - 2026-12-28
### Batch E Audit Round 36: Website Audio Synth Zero-Churn/Mic-Race/Dispose, AutoEQ `NaN` Guard, Zero-Alloc Meter & Route-Ping Safety
- **Website 2.0 Audio Synth Buffer Cache, Mic Permission Race Guard & Full `AudioContext` Teardown (`website/audio-synth.js`)**:
  - Pre-allocated procedural snare & hi-hat noise `AudioBuffer`s once inside `_ensureCtx()` instead of allocating new buffers and noise loops ~8×/sec during live demo playback.
  - Guarded `toggleMicInput()` with a monotonic `_micToken` so stopping or disposing while the browser permission prompt is open immediately terminates late-resolving `MediaStream` tracks; closed `AudioContext` and released `<audio>` `src` inside `dispose()`, reused a single `_metricsOut` object in `sampleMetrics()` at 60–120 FPS, and updated the demo lyric copy from `300+` to `400+` automated tests.
- **Headphone AutoEQ `NaN` Propagation Fix & Zero-Alloc 60 FPS Telemetry Metering (`public/js/headphone-autoeq.js`, `public/js/audio-meter.js`)**:
  - Fixed `Number(strength) ?? 1` in `blendAutoEqWithUserEq()` where `NaN` bypassed `??` and corrupted all 5 EQ bands into `[NaN, ...]`, crashing Web Audio `BiquadFilterNode.gain` updates.
  - Eliminated 60 FPS `.toFixed()` string allocations in `linearToDb()` and `AudioTelemetryMeter.update()` using arithmetic rounding and finite-floor guards.
- **Website Route-Ping Re-Entrancy Lock, Dynamic `SHA256SUMS.txt` Hydration & Live `v2.9.36` Sync (`website/main.js`, `website/version.json`)**:
  - Prevented concurrent overlapping route pings in `btnPingRoutes` (`routePingInFlight` + `disabled` + `try/finally`) and avoided overriding a route the user manually picked mid-ping; derived `shaSumsLink` directly from `version.json`'s `tag`, added `Escape` close support for `DownloadCeremony`, and machine-synced verified live **`v2.9.36`** 6-platform SHA-256 digests into `website/version.json`.
- **Unit Tests**: Added `tests/synth-autoeq-meter-website.test.mjs` (**407 passing tests across 143 suites, 0 failures**).

## [2.9.36] - 2026-12-27
### Batch E Audit Round 35: TTL Cache Clear-Race Guard, Atomic 5K/6K Window State, Zero-Alloc Spatial Audio & Desktop Lyrics Teardown
- **TTL LRU Cache Generation Guard Against `clear()` In-Flight Poisoning (`server/ttl-cache.mjs`)**:
  - Added a monotonic `_generation` counter incremented in `clear()` so in-flight `getOrCompute()` promises started before a cache clear/auth switch can neither repopulate the freshly cleared cache with stale data nor delete a newer post-`clear()` in-flight promise under the same key.
- **Atomic Window-State Persistence & 5K/6K Secondary Monitor Preservation (`electron/window-state.mjs`)**:
  - Updated `saveWindowState()` to write via PID-unique `.tmp` + `fs.renameSync()` with error cleanup, preventing half-written JSON corruption on sudden exits.
  - Updated `sanitizeWindowBounds()` width/height clamping to use the maximum dimensions across all connected displays rather than `Math.max(primary, 4096×2160)`, preserving 5K (`5120×2880`) and 6K (`6016×3384`) secondary displays cleanly.
- **Zero-Alloc Spatial Audio Edge-Zero Fixes, Desktop Lyrics IPC Teardown & Live `v2.9.35` SHA-256 Sync (`public/js/spatial-audio.js`, `electron/desktop-lyrics.html`, `website/version.json`, `README.md`)**:
  - Fixed `Number(depth) || 0.76` and `Number(airDamping) || 0.5` so explicit `0` inputs are honored instead of snapping to defaults, replaced 60 FPS `.toFixed(4)` string allocations with integer rounding, unsubscribed `lyricsBridge.onState`/`onLockState` on `pagehide` with `aria-pressed` visual state on `btnTrans`, fixed stale `README.md` test/universe count drift, and machine-synced live verified **`v2.9.35`** 6-platform SHA-256 digests into `website/version.json`.
- **Unit Tests**: Added `tests/cache-window-spatial-hygiene.test.mjs` (**404 passing tests across 142 suites, 0 failures**).

## [2.9.35] - 2026-12-27
### Batch E Audit Round 34 (400+ Automated Tests Milestone!): iOS Cold-Start Bridge & Android/HarmonyOS Mobile UI Hardening + A-B Loop Range, Offset True-LRU & Queue Bounds
- **iOS Cold-Start Search Hardening & Mobile Stale-Gateway Fast Fallback (`public/js/mobile-direct-engine.js`, `public/js/app.js`, `ios/App/App/CapacitorView.swift`, `ios/App/App/AppDelegate.swift`)**:
  - Self-bootstrapped the zero-port `window.__AetherIOSHttp` (`WKScriptMessageHandler`) bridge synchronously inside `mobile-direct-engine.js` whenever `window.webkit.messageHandlers.aetherIOS` is present, eliminating cold-start race windows that could otherwise fall back to `127.0.0.1` and surface WebKit `The string did not match the expected pattern.` errors.
  - Added a 4.5s `AbortController` timeout on native mobile custom-gateway requests so upgrades carrying stale saved LAN gateways fail over immediately to built-in standalone direct mode.
- **Android 12–16 / HarmonyOS Dark Splash & Compact Mobile Card Polish (`android/app/src/main/res/values-v31/styles.xml`, `public/styles.css`)**:
  - Added explicit API 31+ `values-v31/styles.xml` (`Theme.AppCompat.NoActionBar` + dark `windowSplashScreenBackground`) preventing any light title bar or white launch flash on Android 12–16 and HarmonyOS.
  - Tightened mobile `.cover-meta` / `.cover-meta-actions` spacing (`gap: 4px`, `10px` single-line nowrap pills) so all 4 cover actions stay on one crisp line without vertical wrapping or clipping even on 360px/375px phones; confirmed mobile `.toast` floats above the bottom dock and `.quality-popover` anchors above the full `.player-dock` with zero overlap.
- **A-B Loop `setRange()`, Lyric Offset True-LRU, Primary-Artist Duet Shuffle & Queue/Markdown Bounds (`public/js/playback-tools.js`, `public/js/queue-ops.js`, `public/js/queue-history.js`, `public/js/dj-flow.js`, `website/version.json`)**:
  - Preserved `ABLoopController.toggle()`'s minimum `+1.5s` forward-span contract while adding short-clip duration clamping (`<= dur - 0.1s`) and explicit `setRange(start, end, duration)` auto-ordering; enforced `maxTracks` & LRU recency in `LyricOffsetManager`, primary-artist duet splitting & `Number.isInteger()` drag index checks in `queue-ops.js`, index clamping/Markdown escaping in `queue-history.js`/`dj-flow.js`, and machine-synced live **`v2.9.34`** 6-platform SHA-256 digests into `website/version.json`.
- **Unit Tests**: Added `tests/playback-queue-400-milestone.test.mjs` (**401 passing tests across 141 suites, 0 failures — 400+ Automated Tests Milestone!**).

## [2.9.34] - 2026-12-27
### Batch E Audit Round 33 (140 Test Suites Milestone!): Cross-Platform Matcher Dedupe & Hi-Res Preservation, Async WebGPU WGSL Validation & Timeout, Heatmap/Hex Fixes
- **Cross-Platform Fuzzy Matcher & Alternate-Source Hardening (`public/js/track-matcher.js`)**:
  - Preserved edition-only stems (e.g., `"(Live)"` / `"[Remix]"`) in `normalizeTrackString()` instead of stripping them down to `''`.
  - Deduplicated `mergeCrossPlatformTracks()` alternate failover sources by `uid || platform:id` (preventing duplicate mirrors on `uid`-less tracks) and preserved `songId`, `mediaMid`, `hash`, and `albumId` on attached `alternateSources` for seamless QQ/KuGou high-res failover.
- **WebGPU Async WGSL Compilation Diagnostics & Driver Timeout Guard (`public/js/webgpu-probe.js`)**:
  - Checked `shaderModule.getCompilationInfo()` for async WGSL errors (`createShaderModule()` never throws synchronously per W3C WebGPU spec) and bounded `requestAdapter()`/`requestDevice()` with a clean `timeoutMs` race (`default 3500ms`) so stalled GPU/Vulkan drivers never hang startup probes.
- **Listening Heatmap Empty-State Accuracy, 3-Char CSS Hex Shorthand & Live `v2.9.31` Sync (`public/js/listening-heatmap.js`, `public/js/palette-studio.js`, `website/version.json`)**:
  - Displayed `peakHourLabel: '--'` (`peakHour: -1`) when listening history is empty instead of misleading `"峰值 00:00"`.
  - Added 3-char CSS hex shorthand support (`#5df` -> `#55ddff`) to `parseHexToRgb01()`, and machine-synced verified live **`v2.9.31`** all-10 6-platform SHA-256 digests into `website/version.json`.
- **Unit Tests**: Added `tests/matcher-webgpu-heatmap-palette.test.mjs` (**396 passing tests across 140 suites, 0 failures**).

## [2.9.33] - 2026-12-27
### Batch E Audit Round 32: WebGL2 Fluid-Trail VRAM Reclaim & Full `dispose()`, Pointer Edge-Zero Fix & Mood/Perf-Governor Polish
- **WebGL2 Ping-Pong FBO VRAM Reclaim & Full `dispose()` (`public/js/particle-engine.js`, `public/js/app.js`)**:
  - Reclaimed both full-screen RGBA8 Ping-Pong fluid-trail textures and FBOs (`_releaseTrailBuffers()`, saving up to ~32 MB VRAM on 4K/Retina displays) immediately when `setFluidTrailsEnabled(false)` is called.
  - Stored `seedBuf`/`extraBuf` references, added complete `ParticleEngine.dispose()` releasing all shader programs, VAOs, VBOs, textures, and FBOs, and wired `particles?.dispose?.()` into `app.js`'s `pagehide` handler.
- **Pointer Gravity Edge-Zero Teleport Fix & `cancelCharge()` (`public/js/pointer-gravity.js`)**:
  - Fixed `Number(normX) || 0.5` / `Number(normY) || 0.5` snapping the 3D particle gravity vortex back to screen center whenever the cursor/finger touched the left (`0`) or top (`0`) edge; added `cancelCharge()` to clear stuck singularities on blur/cancel.
- **Startup Mood Switch & Alt-Tab Wake-Up GPU Streak Reset (`public/js/mood-palette.js`, `public/js/perf-governor.js`)**:
  - Initialized `MoodPaletteTracker.lastSwitchMs = -Infinity` so the first mood switch happens immediately after launch without a 2.4s cold freeze, and removed 60FPS `.toFixed(3)` string allocations inside `estimateSpectralMode()`.
  - Reset `lowStreak`/`highStreak` inside `AdaptivePerfGovernor.sample()` during `throttledMode` so returning from a background/screensaver tab never triggers a false GPU tier downshift on the first wake frame.
- **Unit Tests**: Added `tests/webgl-vram-pointer-mood-perf.test.mjs` (**393 passing tests across 139 suites, 0 failures**).

## [2.9.32] - 2026-12-27
### Batch E Audit Round 31 (390 Automated Tests Milestone!): IndexedDB Retry & Blob Invalidation, Updater Check-Race Guard & Crash-Report Forward-Slash Path Redaction
- **Mobile IndexedDB Offline Cache Retry & Quality Re-Cache Fix (`public/js/offline-cache-client.js`)**:
  - Reset `dbPromise = null` when `indexedDB.open()` transiently fails so cold-start or temporary storage locks no longer permanently disable mobile offline cache for the rest of the session.
  - Invalidated `blobUrlCache.delete(key)` in `saveMobileCachedTrack()` so re-caching a track at higher audio quality immediately serves the new Blob URL instead of the stale low-bitrate audio, recognized `ytlrc` in `hasLyric`, and detected `m4a`/`ogg`/`wav`/`flac` MIME types cleanly.
- **In-App Updater Concurrency & Active-Download Protection (`public/js/updater-ui.js`)**:
  - Guarded `checkForUpdates()` with monotonic `checkSeq` and active-state checks so overlapping checks or the 3.2s startup auto-check never clobber an active download/install progress bar; cleared stale Android error banners when backup mirror retries enter `downloading`/`downloaded`, and escaped `>` in release notes HTML.
- **Crash-Diagnostics Windows ESM Path & Secret Redaction + Live `v2.9.30` Sync (`public/js/crash-diagnostics.js`, `website/version.json`)**:
  - Fixed Windows Chromium/Electron stack trace username leak (`file:///C:/Users/<name>/...` uses forward slashes, previously bypassed by backslash-only regex) and expanded redaction to cover `p_skey`, `skey`, `p_uin`, `KugooID`, `kg_mid`, `kg_dfid`, `accesskey`, `Authorization:` headers, and LAN TLS `?fp=` fingerprints.
  - Synced verified live **`v2.9.30`** all-10 6-platform SHA-256 digests into `website/version.json`.
- **Unit Tests**: Added `tests/idb-updater-crash-redaction.test.mjs` (**390 passing tests across 138 suites, 0 failures**).

## [2.9.31] - 2026-12-27
### Batch E Audit Round 30: Full Chinese Share Card QR Payload (Universe + BPM), CORS-Clean Export Probe & 16:9 Watermark Fix
- **Full Chinese Share Card QR Round-Trip (`public/js/share-link.js`, `public/js/visual-studio.js`, `public/js/app.js`)**:
  - Previously, `visual-studio.js` called `encodeShareLandingUrl()` with the legacy `160`-char V6 QR cap and omitted `preset` / `bpm`, causing almost every Chinese song Share Card to strip its title, artist, lyric quote, and active universe down to `?c=...`.
  - Added optional `bpm` (`?b=`) round-trip to `share-link.js`, wired `state.particlePreset` & `moodTracker.bpm` from `app.js` into `renderShareCardToCanvas()`, and leveraged our V15 (`520B`) offline QR engine (`maxUrlChars: 440`) so friends scanning a Share Card see the exact Chinese song, lyric quote, BPM, palette, and 3D particle universe!
- **Cross-Origin Safe Share Card Export & Post-`dispose()` Guard (`public/js/visual-studio.js`)**:
  - Added `isCanvasReadbackClean()` 1×1 probe before drawing album art onto `shareCardCanvas` so non-CORS covers seamlessly fall back to the luminous gradient instead of tainting the canvas and failing `Save PNG` / `Copy to Clipboard`.
  - Added a `disposed` lifecycle flag so `recorder.onstop` / `recorder.onerror` cannot fire or leak unrevoked Blob ObjectURLs after `visualStudio.dispose()`.
- **16:9 Landscape Watermark Sizing, Export Budget Consistency & Live `v2.9.27` Digests (`public/js/visual-studio.js`, `public/js/export-presets.js`, `website/version.json`)**:
  - Scaled video watermark font/pill height by `minSide = Math.min(w, h)` instead of `w` so 16:9 Bilibili/YouTube MV exports no longer render oversized watermarks colliding with spectrum bars; matched `resolveSocialExportPreset()` bitrate lookup to `Math.min(width, height)` and synced verified live **`v2.9.27`** all-10 6-platform SHA-256 digests into `website/version.json`.
- **Unit Tests**: Added `tests/visual-studio-share-and-dispose.test.mjs` (**387 passing tests across 137 suites, 0 failures**).

## [2.9.30] - 2026-12-27
### Batch E Audit Round 29: IPv4-Mapped IPv6 SSRF Hardening, Cmd-Free Windows URL Launch, Atomic Rollback Self-Updater & Validated Backup Import
- **SSRF IPv4-Mapped IPv6 Defense & Windows Wallpaper Bridge URL Fix (`server/index.mjs`)**:
  - Hardened & exported `isPrivateOrLocalHost()` to block IPv4-mapped IPv6 (`::ffff:127.0.0.1` and WHATWG hex form `[::ffff:7f00:1]`, `[::ffff:a9fe:a9fe]`), RFC 6598 CGNAT (`100.64.0.0/10`), `0.0.0.0/8`, `::`, and trailing-dot `localhost.`.
  - Replaced Windows `cmd.exe /c start` in `openExternalBrowserUrl()` (which truncated `&tab=...&albumId=...` query parameters at `&`!) with shell-free `rundll32.exe url.dll,FileProtocolHandler`, strictly validated loopback `hostPort` in `/api/wallpaper/open-web`, and canceled 3xx redirect bodies cleanly.
- **Desktop Self-Updater POSIX Quoting & Atomic macOS Rollback (`electron/updater.mjs`)**:
  - Added POSIX single-quote escaping (`shellQuotePosix`) across macOS & Linux self-update helper scripts, upgraded macOS `.app` replacement to atomic backup + rollback (`mv -> .aether-old` before moving the new bundle into place), sanitized downloaded `assetName`, and wrapped `isExpectedBinaryMagic()` fd close in `try/finally`.
- **Backup Import Preference Clamping & Opt-In Telemetry Protection (`server/store.mjs`)**:
  - Added `sanitizeImportedPreferences()` in `importSafeBackup()` to validate & clamp numeric/5-band EQ/boolean ranges, bounded playlist IDs (`<=80` chars) & track counts (`<=2000`), and ensured imported backups can never silently enable local opt-in `crashReportEnabled`.
- **Unit Tests**: Added `tests/security-ssrf-updater-backup.test.mjs` (**384 passing tests across 136 suites, 0 failures**).

## [2.9.29] - 2026-12-27
### Batch E Audit Round 28 (135 Test Suites Milestone!): Offline Cache Atomic Write Race & `ytlrc` Fix, Local MP3 ID3v2 GBK/UTF-8 Chinese Tag Decoding & MIDI/Website Locale Fixes
- **Offline Audio Cache Atomic Staging, Chunked Size Cap & `ytlrc` Retention (`server/offline-cache.mjs`)**:
  - Fixed a race where `saveTrackToOfflineCache()` wrote `.part` temp files while `pruneOrphanCacheFiles()` only spared `.tmp` files (concurrent cache writes could delete another track's in-progress audio temp file before rename!). Now writes atomic `.tmp` files for audio, cover, and lyrics, spares both `.tmp` and `.part` within `staleTmpAgeMs`, unlinks replaced `prev.coverFile` extensions, persists NetEase `ytlrc` bilingual lyrics, and enforces `MAX_SINGLE_TRACK_BYTES` even on chunked streams without `Content-Length`.
- **Local MP3 ID3v2 GBK/UTF-8 Chinese Tag Decoding & Case-Insensitive `.LRC` (`server/local-library.mjs`)**:
  - Fixed `decodeId3Text(0, ...)` blindly calling `.toString('latin1')` (which turned GBK/GB18030 & UTF-8 Chinese MP3 titles/artists into mojibake); now decodes strict UTF-8 -> GB18030/GBK (only when zero `\uFFFD`) -> ISO-8859-1 fallback, cleanly preserving ASCII, Chinese UTF-8/GBK, and Western accented Latin-1 tags!
  - Added `resolveSiblingLrcPath()` checking `.lrc`, `.LRC`, and `.Lrc` so uppercase `.LRC` files are detected on case-sensitive Linux/macOS filesystems.
- **MIDI `note=0` / `pitch_bend` / Cancel Race, Website Navbar EN Locale & Live `v2.9.26` Sync (`public/js/midi-bridge.js`, `website/main.js`, `website/version.json`)**:
  - Fixed `midiNoteToStageBurst(0)` jumping to note 60, wired `pitch_bend` to `onPitchBend`, guarded `WebMidiStageBridge.start()` against `stop()` during permission prompts, translated `.nav-links a[href="#heroStage"]` (`Live Stage`) in Website EN mode, and synced verified live **`v2.9.26`** all-10 6-platform SHA-256 digests into `website/version.json`.
- **Unit Tests**: Added `tests/offline-cache-id3-midi-locale.test.mjs` (**381 passing tests across 135 suites, 0 failures**).

## [2.9.28] - 2026-12-27
### Batch E Audit Round 27: Tainted Cover Point-Cloud Recovery, Camera Orbit/Edge Fix & 60FPS Pearl Sprite Cache
- **Cross-Origin Tainted `<canvas>` Recovery in Cover 3D RGB Point Cloud (`public/js/particle-morph-sampler.js`)**:
  - Previously, drawing a non-CORS album cover permanently set the HTML5 origin-clean flag on the cached singleton `_coverCloudCanvas` to `false`, causing the fallback gradient's `getImageData()` to still throw `SecurityError` and poison Cover Point Cloud (`9`) for the rest of the session.
  - Now discards and replaces `_coverCloudCanvas` with a fresh untainted `<canvas>` on probe failure before rendering the fallback iridescent orb, and guards final pixel readback cleanly.
- **3D Cinematic Camera Orbit-Exit & Edge-Snap Fixes (`public/js/camera-rig.js`)**:
  - Wrapped `yaw`/`targetYaw` into `[-π, π]` on mode changes and periodically shifted unbounded `'orbit'` angles by `-2π` in lockstep, eliminating violent multi-revolution backward whip-spins when leaving `'orbit'` mode.
  - Replaced `Number(mouseX) || 0.5` with `Number.isFinite()` checks so moving the cursor to the left (`mouseX = 0`) or top (`mouseY = 0`) screen edge no longer snaps the camera abruptly back to center.
- **Bounded Lyric Stardust Pool & Cached Pearl Glow Sprites (`public/js/kinetic-overlay.js`)**:
  - Capped `emitLyricStardust()` to `<= 90` pearls (matching `spawnPearls`/`spawnTrail`) and cached 32×32 radial pearl glow canvas sprites per palette color, eliminating up to 5,400 `createRadialGradient()` allocations per second at 60 FPS.
- **Unit Tests**: Added `tests/visual-engine-taint-camera-pearls.test.mjs` (**378 passing tests across 134 suites, 0 failures**).

## [2.9.27] - 2026-12-27
### Batch E Audit Round 26: Zero Raw `.json()` Across All 5 Music Providers, Safe KuGou KRC Inflate & QQ QR Redirect Allowlist
- **KuGou Provider Full Safe JSON & KRC Crash Fix (`server/providers/kugou.mjs`)**:
  - Migrated all 15 remaining unguarded `res.json()` calls across search, song URL, lyrics, charts, playlists, albums, and QR status checks to `parseJsonResponseSafe(res, 'KuGou')`.
  - Wrapped `zlib.inflateSync()` in `decryptKrcBuffer()` with a safe fallback returning `''` on corrupt/truncated KRC buffers, and fixed an `undefined.includes('.flac')` crash when a custom `apiBase` returns an empty `url: []`.
- **QQ Music Provider Safe JSON, Bounded QR Cache & Redirect Allowlist (`server/providers/qqmusic.mjs`)**:
  - Migrated all 6 remaining raw `res.json()` calls to `parseJsonResponseSafe(res, 'QQ Music')` (transparently handling JSONP `MusicJsonCallback(...)` and WAF HTML pages).
  - Bounded `qrSessions` to `MAX_QR_SESSIONS = 50` and added `isTrustedQQRedirectUrl()` restricting QR sigx cookie-following redirects exclusively to HTTPS `*.qq.com` / `*.gtimg.cn` hosts.
- **NetEase WEAPI Bilingual `ytlrc` Preservation, Safe JSON & Live `v2.9.24` Digests (`server/providers/netease.mjs`, `website/version.json`)**:
  - Preserved `data?.ytlrc?.lyric` in `getNeteaseLyric()` WEAPI fallback (previously hardcoded to `''`), migrated `weapiPost()` to `parseJsonResponseSafe()`, guarded `rsaNoPaddingEncrypt()` against `>128`-byte payloads, and synced verified live **`v2.9.24`** all-10 6-platform SHA-256 digests into `website/version.json`.
- **Unit Tests**: Added `tests/providers-safe-json-and-security.test.mjs` (**375 passing tests across 133 suites, 0 failures**).

## [2.9.26] - 2026-12-27
### Batch E Audit Round 25: QR Versions 1–15 (520B) for TLS LAN Sync & Chinese Share Cards, Full `pagehide` Teardown & Mobile KRC Hardening
- **Offline QR Generator Upgraded to ISO/IEC 18004 Versions 1–15 (`public/js/qrcode-mini.js`)**:
  - Previously capped at Version 6 (`131B`), causing **every** TLS LAN Sync URL (`~138B` with `?fp=<64hex>`) and almost every Chinese Share Card deep-link URL (`160–450B` UTF-8 encoded) to throw `QR payload too long` and silently fall back to the generic Releases URL.
  - Implemented full multi-block Reed-Solomon interleaving (`V1–V15`, up to **520 UTF-8 bytes**), 16-bit byte-mode length indicators for `V10+`, 18-bit BCH(18,6) Version Information blocks (`V7+`), timing-pattern-safe alignment placement, a spec-compliant 4-module quiet zone (`scale >= 2`), and exported pure `encodeQrMatrix()`.
- **Full `pagehide` Lifecycle Teardown & Poller Re-Entrancy Guards (`public/js/app.js`)**:
  - Updated `pagehide` to clear all background intervals (`wallpaperCmdTimer`, `focusTimerInterval`, `wallpaperClockTimer`, `lanSyncTimer`, `lanSyncPollTimer`, `ncmQrTimer`, `qqQrTimer`, `kgQrTimer`), dispose active microphone/ambient/binaural/sleep-timer AudioNodes, and close any open Document Picture-in-Picture window.
  - Added per-poller in-flight guards on `startWallpaperCommandSync`, `startLanSyncPoller`, and NetEase/QQ/KuGou QR login pollers so slow requests never pile up overlapping fetches.
- **Mobile Crypto KRC & RSA Hardening + Live `v2.9.23` Digests (`public/js/mobile-crypto.js`, `website/version.json`)**:
  - Wrapped `decryptKrcBase64()` base64 decoding & `DecompressionStream('deflate')` pipeline with error-handled writer promises so corrupt/truncated KuGou KRC streams return `''` cleanly without leaking unhandled promise rejections; added explicit `128`-byte bounds check in `rsaNoPaddingEncryptHex()`.
  - Synced verified live **`v2.9.23`** all-10 6-platform SHA-256 digests into `website/version.json`.
- **Unit Tests**: Added `tests/qr-crypto-teardown.test.mjs` (**372 passing tests across 132 suites, 0 failures**).

## [2.9.25] - 2026-12-27
### Batch E Audit Round 24: Zero-Alloc LUFS & Goniometer Hot Loops, Waveform A-Point Marker & Cached Gradient
- **LUFS K-Weighting Spectral Table Memoization (`public/js/lufs-meter.js`)**:
  - Replaced per-frame `kWeightingPowerFactor(i * binHz)` transcendental + `.toFixed(3)` calls inside `computeSpectralKFactor()` (~10,220 calls/sec at 20Hz telemetry) with a bounded memoized `Float32Array` lookup table (`_kWeightTableCache`), cutting HUD CPU overhead dramatically with identical numerical accuracy.
- **60FPS Stereo Goniometer Zero-Allocation Loop (`public/js/goniometer.js`)**:
  - Inlined the 45° Mid/Side projection math inside `renderGoniometerOverlay()`'s 256-sample loop, eliminating 15,360 per-second heap objects and 30,720 `toFixed(4)` string allocations while keeping `projectGoniometerPoint()` exported and intact.
- **Micro-Waveform A-Point Pin Marker & Cached Gradient (`public/js/waveform-peaks.js`)**:
  - Rendered a crisp 2px cyan vertical pin on `#waveformCanvas` as soon as loop point A is set (before point B is confirmed), and cached the horizontal `CanvasGradient` on the canvas keyed by width & accent colors instead of reallocating 60×/sec.
- **Unit Tests**: Added `tests/dsp-hotloop-and-waveform-marker.test.mjs` (**369 passing tests across 131 suites, 0 failures**).

## [2.9.24] - 2026-12-27
### Batch E Audit Round 23 (130 Test Suites Milestone!): Android Lock-Screen & Widget Artwork Race Fixes, Atomic Widget Cache & RFC 5280 TLS Hardening
- **Android / HarmonyOS Lock-Screen MediaService Artwork Race Fix (`android/app/src/main/java/com/aetherpulse/android/MediaPlaybackService.java`)**:
  - Tracked `desiredArtUrl` independently from `cachedArtUrl` so rapid track skips never let slow cover downloads overwrite the currently playing track's Lock-Screen/Notification artwork, failed downloads can retry instead of locking permanently, coverless local/demo tracks clear stale artwork cleanly, and URLs with spaces are safely `%20`-encoded.
- **Android / HarmonyOS 4×2 Home-Screen Widget Atomic Cover & Stale-Clear Fix (`android/app/src/main/java/com/aetherpulse/android/MusicWidgetProvider.java`)**:
  - Switched `widget_cover_rounded.png` persistence to atomic `.tmp` -> `renameTo()` writes (eliminating torn PNG decodes during concurrent Launcher refreshes), deleted stale cached cover files when switching to coverless local/demo tracks, and added `desiredCoverUrl` race cancellation + retryable error recovery.
- **RFC 5280 LAN TLS Edge Cases, Mobile TTL Consistency & Live `v2.9.21` Sync (`server/lan-tls.mjs`, `public/js/mobile-cache.js`, `website/version.json`, `README.md`, `docs/hero-banner.svg`)**:
  - Hardened `derInteger()` against empty buffers and added RFC 5280 `GeneralizedTime` (`0x18`) support for certificates with years `>= 2050` in `derUtcTime()`.
  - Fixed `MobileTtlCache.set()` clamping explicit sub-second TTLs up to `1000ms` (now consistent with constructor's `100ms` floor).
  - Synced verified live **`v2.9.21`** all-10 6-platform SHA-256 digests into `website/version.json` and refreshed `#statTests` / `README.md` / `docs/hero-banner.svg` to **130 Suites / 366 Tests**.
- **Unit Tests**: Added `tests/android-media-widget-and-tls-cache.test.mjs` (**366 passing tests across 130 suites, 0 failures**).

## [2.9.23] - 2026-12-27
### Batch E Audit Round 22: Share Deep-Link Formation Bijection Fix, `share.html` Bilingual & WeChat Copy Polish, and `i18n` Sync
- **Share Deep-Link Formation Round-Trip Fix (`website/share-deeplink.js`)**:
  - Fixed `PRESET_TO_WEB_FORMATION.blackhole` erroneously mapping to formation `4` (`galaxy`) instead of `3` (`blackhole`), making all 22 Website 2.0 formations (`0..21`) strictly bijective across `buildWebsiteShareLandingUrl()` -> `share.html` -> `parseIncomingStageDeepLink()`.
  - Exported `PRESET_DISPLAY_NAMES` covering all 25 GPU particle universes in both Chinese and English.
- **`share.html` Conversion Landing Page Upgrade (`website/share.html`)**:
  - Localized `#presetBadge` and `#themeBadge` cleanly across `zh-CN` / `en` (replacing raw snake_case IDs like `star_mandala` with `九曜星曼陀罗` / `Celestial Star Mandala`), displayed the `?b=<bpm>` badge when passed, and added a zero-dependency `execCommand('copy')` fallback so copy-link works inside WeChat/Douyin/iOS in-app WebViews.
- **Player Bilingual `i18n` Parity (`public/js/i18n.js`)**:
  - Wired `nav.cmdPaletteTitle` (accurate `25` GPU universes in both `zh-CN` and `en`) into `applyPlayerI18n()`.
- **Unit Tests**: Added `tests/share-bijection-and-i18n-polish.test.mjs` (**363 passing tests across 129 suites, 0 failures**).

## [2.9.22] - 2026-12-27
### Batch E Audit Round 21 (360 Tests Milestone!): Ambient/Binaural AudioNode Teardown, Mic Permission Race Guard & Shortcuts/Session Sync
- **Zero-Idle-CPU Ambient Mixer & Binaural Beat Teardown (`public/js/ambient-mixer.js`, `public/js/binaural-beats.js`)**:
  - Updated `AmbientSoundscapeMixer.setLevel(id, 0)` to cleanly stop and disconnect muted looping `AudioBufferSourceNode` + `BiquadFilterNode` + `GainNode` after a 260ms fade-out (instead of leaving 4-second stereo buffers looping silently forever burning CPU/battery), with instant timer cancellation if re-enabled plus `dispose()`.
  - Tracked and disconnected `ChannelMergerNode` inside `BinauralBeatEngine.setMode('off')`, canceled scheduled gain ramps before rapid toggle transitions, and added `dispose()`.
- **Live Microphone `getUserMedia` Race & Stream-Leak Fix (`public/js/live-mic-input.js`)**:
  - Added monotonic `_startToken` & `_starting` guards to `LiveMicAudioInput.start()` so canceling/stopping (or double-tapping) while the OS mic permission dialog is pending immediately calls `track.stop()` on the late-arriving `MediaStream` (preventing stuck mic recording indicators), and cleans up tracks if WebAudio node wiring throws.
- **Shortcut Cheatsheet Sync, Session `blob:` Cover Strip & Live `v2.9.19` Site Sync (`public/js/listening-stats.js`, `public/js/session-resume.js`, `website/version.json`, `README.md`, `docs/hero-banner.svg`)**:
  - Added all 6 missing live shortcuts to `KEYBOARD_SHORTCUTS` (`Y`/`R`/`V`/`F`/`M` universes 21–25 + `Ctrl/⌘ + K` Spotlight Command Palette).
  - Stripped ephemeral `blob:` cover URLs alongside `data:` inside `sanitizeTrackForSession()` so restored playback sessions never request dead `blob:` URLs after reload.
  - Synced verified live **`v2.9.19`** all-10 6-platform SHA-256 digests into `website/version.json` and refreshed Website 2.0 `#statTests` / `README.md` / `docs/hero-banner.svg` to **128 Suites / 360 Tests**.
- **Unit Tests**: Added `tests/audio-leak-mic-race-and-shortcuts-sync.test.mjs` (**360 passing tests across 128 suites, 0 failures**).

## [2.9.21] - 2026-12-27
### Batch E Audit Round 20: AudioEngine Sleep/NaN/Timeout Safety, Colon-Fraction `[mm:ss:xx]` LRC & `ytlrc` Support, and PiP/Floating-Lyrics Cleanup
- **AudioEngine Safety & Resource Hardening (`public/js/audio-engine.js`)**:
  - Guarded `setVolume(v)` against `NaN`/`undefined` so invalid inputs can never corrupt `this.volume` to `NaN` or throw `non-finite float` in `setTargetAtTime()`.
  - Fixed `clearSleepTimer()` to always call `cancelScheduledValues(now)` and restore `fadeGain` to `1.0` even when canceled while paused during fade-out (preventing stuck near-silent playback).
  - Added an `8000ms` timeout and handler teardown to `extractPaletteFromCover()` so stalled album cover CDNs never leak detached `Image` elements or hang promises indefinitely.
- **Colon-Fraction `[mm:ss:xx]` LRC & NetEase `ytlrc` Bilingual Support (`public/js/lyrics-engine.js`, `website/local-audio-helper.js`)**:
  - Updated LRC regexes across both the main player and Website 2.0 drop-to-play helper to parse legacy colon-fraction timestamps (`[01:23:45]`) alongside standard `[01:23.45]`.
  - Added `ytlrc` fallback inside `buildUnifiedLyrics()` so NetEase word-synced YRC tracks carrying only `ytlrc` render bilingual translations.
- **Floating-Lyrics Instrumental Clear & Document PiP GC Cleanup (`public/js/lyrics-engine.js`)**:
  - Pushed an immediate clear state (`force = true`) to the Electron desktop floating lyrics bar and Document PiP window when `setLyrics([])` switches to an instrumental/lyricless track, preventing the previous song's final lyric from lingering on screen.
  - Cleared `pipTrackEl`, `pipMainEl`, and `pipSubEl` in `_clearPipRefs()` on PiP close and `pagehide` so closed Document PiP windows are fully GC-eligible.
- **Unit Tests**: Added `tests/audio-sleep-and-lyrics-pip-fixes.test.mjs` (**356 passing tests across 127 suites, 0 failures**).

## [2.9.20] - 2026-12-27
### Batch E Audit Round 19: Spotlight Scene Labels Fix, Bilingual Lyric Search & Health Auditor Fixes, Bookmark & Chime Cleanup
- **Spotlight Command Palette Scene Labels & Tooltip Drift Fix (`public/js/command-palette.js`, `public/index.html`)**:
  - Fixed `buildCommandCatalog()` reading `s.name || s.id` instead of `s.name || s.label || s.id` (previously rendering all 5 `SCENE_PRESETS` as raw snake_case IDs like `nebula_cinema` and failing Chinese searches like `"深空影院"` / `"赛博山脉"` in `Ctrl+K / ⌘K`!).
  - Updated `#btnCommandPalette` tooltip from stale `22 种粒子宇宙` to `25 种粒子宇宙`.
- **In-Song Bilingual Lyric Search & Queue Health Auditor Fixes (`public/js/lyric-search.js`, `public/js/playlist-health.js`)**:
  - Fixed `searchLyricLines()` to read both `l.translation` and `l.trans` (the actual field produced by `FloatingLyricsEngine.lines`) so in-song search matches bilingual translations in production.
  - Fixed `auditTrackCollection()` constructing `uid = ":"` for untagged local tracks without `uid`/`id`, which previously flagged every subsequent local track as an exact duplicate.
- **Hot-Cue Bookmark Capacity Guard & Pomodoro Chime AudioNode Cleanup (`public/js/track-bookmarks.js`, `public/js/focus-timer.js`)**:
  - Enforced `maxTracks` inside `TrackBookmarkStore.loadFromObject()` and returned `null` in `add()` whenever a new cue exceeds `maxPerTrack` and would be sliced off (preventing false "saved" toasts for dropped cues).
  - Attached `osc.onended` cleanup disconnecting oscillators and gain nodes in `playFocusCrystalChime()`.
- **Unit Tests**: Added `tests/spotlight-search-health-bookmarks-fixes.test.mjs` (**353 passing tests across 126 suites, 0 failures**).

## [2.9.19] - 2026-12-27
### Batch E Audit Round 18 (125 Suites / 350 Tests Milestone!): KuWo Provider Safe-JSON & Referer Fix, LAN Sync Security Hardening & Single-Probe Circuit Breaker
- **KuWo Provider Safe-JSON, `Referer` Bug Fix & Full Compliance Sweep (`server/providers/kuwo.mjs`)**:
  - Migrated all 5 remaining raw `await res.json()` calls (`getKuwoSongUrl`, `getKuwoLyric`, `getKuwoChartTracks`, `getKuwoFeaturedPlaylists`, `getKuwoPlaylistDetail`) to shared `parseJsonResponseSafe(res, 'Kuwo')` so WAF/502 HTML pages produce clean diagnostic errors instead of `SyntaxError: Unexpected token '<'`.
  - Fixed broken `{ Referer: 'https://m.kuwo.cn/' }` top-level fetch option inside `getKuwoLyric()` to `{ headers: { Referer: 'https://m.kuwo.cn/' } }` so the mobile lyric fallback endpoint receives its expected Referer.
  - Replaced the last 3 residual `'免VIP曲库'` fallback labels with `'开放曲库'` for 100% compliance across all runtime modules.
- **LAN Sync IPv4 Octet Validation, Client OOM Guard & Helper HTML XSS Fix (`server/lan-sync.mjs`)**:
  - Hardened `isPrivateLanIpv4()` to validate every IPv4 octet strictly in `[0, 255]` (rejecting invalid octets like `192.168.999.1`).
  - Added a `MAX_SYNC_BODY_BYTES` (5 MB) response cap inside `lanSyncRequest()` so an untrusted/corrupted LAN peer cannot OOM the client.
  - Sanitized `req.headers.host` before rendering the mobile helper page, switched the copy button to read `#syncUrlBox.textContent` (eliminating reflected single-quote XSS in `onclick`), and fixed `?format=json` vs `&format=json` URL construction when TLS `?fp=` query params are present.
- **Single-Probe `HALF_OPEN` Circuit Breaker, Floating-Lyrics Preload Unsubscribe & Live `v2.9.18` Sync (`server/circuit-breaker.mjs`, `electron/desktop-lyrics-preload.cjs`, `website/version.json`, `README.md`, `docs/hero-banner.svg`)**:
  - Added `halfOpenInFlight` single-probe gating to `ProviderCircuitBreaker` so concurrent requests arriving right after cooldown expiry do not thundering-herd a recovering upstream.
  - Returned proper `ipcRenderer.removeListener` unsubscribe closures from `lyricsBridge.onState()` and `lyricsBridge.onLockState()`.
  - Synced verified live **`v2.9.18`** all-10 6-platform SHA-256 digests into `website/version.json` and updated badges/hero/Website 2.0 `#statTests` to **125 Suites / 350 Tests**.
- **Unit Tests**: Added `tests/kuwo-lansync-breaker-hardening.test.mjs` (**350 passing tests across 125 suites, 0 failures**).

## [2.9.18] - 2026-12-27
### Mobile Real-Device Hardening (iOS Search Bridge / Layout Polish) & Batch E Audit Round 17
- **iOS Native Search Bridge & Search UX Hardening (`public/js/mobile-direct-engine.js`, `ios/App/App/CapacitorView.swift`, `public/js/app.js`)**:
  - Eliminated double-fault masking on iOS (`nativeHttp`): once `window.__AetherIOSHttp.request` returns an explicit URLSession/upstream response or error, it no longer falls through to the localhost TCP loopback proxy (which previously wasted timeout latency and could surface Safari's raw `The string did not match the expected pattern.` if iOS suspended the background socket), added a short cold-start grace wait when `webkit.messageHandlers.aetherIOS` is already attached, and translated raw WebKit fetch errors cleanly.
  - Made `CapacitorView.swift` `bootstrapJS` idempotent (`if (window.__AetherIOSHttp && window.AetherIOS) return;`) and re-evaluated it across `capacitorDidLoad` / `viewDidLoad` / `viewDidAppear` so cold launches never miss attaching the iOS native HTTP bridge.
  - Added monotonic `searchRequestSeq` race protection to `runSearch()` and surfaced provider error summaries + Retry button when all search providers fail (`tracks.length === 0 && res.errors`).
- **Cross-Device Quality Popover & Mobile Toast Polish (`public/styles.css`)**:
  - Changed `.quality-wrap` to `position: static` so `#qualityMenu` anchors cleanly above `.player-dock` (`bottom: calc(100% + 12px)`) across Desktop, Landscape Mobile, and Portrait Mobile without ever covering the progress bar or duration label (`06:14`).
  - Added `width: max-content; max-width: calc(100vw - 28px)` to mobile `.toast` so status pills stay single-line whenever space permits instead of shrinking to `50vw` and stranding a single character on line 2.
- **Bilingual Lyric Export, Local-Library Queue Filter & Tap-Sync Ordering Fixes (`public/js/lyric-exporter.js`, `public/js/queue-filter.js`, `public/js/lyric-syncer.js`)**:
  - Fixed `normalizeExportLines()` to read both `l.translation` and `l.trans` (the actual field emitted by `FloatingLyricsEngine.lines`, fixing production bilingual `.lrc`/`.srt` exports silently dropping translations!), clamped dense `<0.6s` SRT end times to avoid overlaps, and sanitized `[\r\n\]]+` in `[ti:]`/`[ar:]`/`[al:]`.
  - Fixed `pf:local` (and `pf:local_lib`) in `queue-filter.js` to match both drag-and-drop `'local'` and desktop scanned `'local_lib'` tracks.
  - Sorted stamped lines monotonically by timestamp in `LyricTapSyncSession.toLrcString()` so manual `setLineTime()` edits never produce out-of-order LRC timelines.
- **Live `v2.9.17` 6-Platform SHA-256 Sync & Docs Refresh (`website/version.json`, `website/index.html`, `website/main.js`, `README.md`, `docs/hero-banner.svg`)**:
  - Synced verified live **`v2.9.17`** all-10 6-platform SHA-256 digests and sizes into `website/version.json`, refreshed `#statTests` / `README.md` / `docs/hero-banner.svg` to `124 Suites / 346 Tests`.
- **Unit Tests**: Added `tests/mobile-bridge-and-lyric-queue-fixes.test.mjs` (**346 passing tests across 124 suites, 0 failures**).

## [2.9.17] - 2026-12-27
### Batch E Audit Round 16: A-B Waveform Scrubber Highlight Fix, Web MIDI USB-Unplug Cleanup, Crash-Report Secret Redaction & Live `v2.9.14` Site Sync
- **A-B Loop Waveform Scrubber Highlight & Edge-Case Fixes (`public/js/playback-tools.js`)**:
  - Implemented missing `ABLoopController.getState()` (previously returning `undefined` in `app.js`'s `#waveformCanvas` renderer, keeping the Liquid Glass A-B highlight band invisible!).
  - Clamped A before EOF (`duration - 1.6s`) so A-B loops set near the end of a track still span at least `1.5s` without overshooting `duration`.
- **Web MIDI USB Unplug Listener Leak Fix (`public/js/midi-bridge.js`)**:
  - Updated `_bindAllInputs()` to detach `midimessage` listeners and prune disconnected/removed inputs from `_boundInputs` on `onstatechange`, preventing stale `deviceCount` accumulation and listener leaks across USB unplug/replug cycles.
- **Airtight Opt-In Crash Diagnostics Redaction & Live `v2.9.14` Site Sync (`public/js/crash-diagnostics.js`, `website/version.json`, `website/main.js`, `website/index.html`)**:
  - Expanded `sanitizeCrashText()` to redact JSON-encoded `"cookie"`/`"token"`/`"sessionId"`, `Bearer` tokens, and 32-hex `/sync/<token>` LAN URLs alongside `key=value` cookies and user home paths, and guarded `installGlobalListeners()` against duplicate registration.
  - Synced verified live **`v2.9.14`** 6-platform SHA-256 digests into `website/version.json` and refreshed the Website 2.0 particle stat counter to `342`.
- **Unit Tests**: Added `tests/playback-midi-crash-fixes.test.mjs` (**342 passing tests across 123 suites, 0 failures**).

## [2.9.16] - 2026-12-27
### Batch E Audit Round 15: Website WebGL2 Zero-Closure & Conditional Terrain Upload, Safari `<16` `ctx.roundRect` Elimination & Dual-Monitor Stage-Sync Cleanup
- **Website 2.0 WebGL2 Render-Loop Optimization (`website/webgl-stage.js`)**:
  - Hoisted `_drawParts()` and `_drawNebula()` onto the `WebGLStageEngine` prototype (eliminating 120–240 per-second closure heap allocations) and gated the 28Hz `gl.texSubImage2D` terrain upload on `formA === 6 || formB === 6`, saving redundant GPU uploads across the other 20 website formations.
- **Zero `ctx.roundRect` Crash Guard for Safari `<16` & Older WebViews (`website/widgets.js`)**:
  - Replaced the remaining `ctx.roundRect()` calls inside the live 9:16 Video Wall Canvas renderer with a cross-browser `drawRoundedRectPath()` helper and locked the entire `website/` + `public/js/` tree against `ctx.roundRect` regressions via automated test.
- **Dual-Monitor Stage-Sync Zero-GC & `pagehide` Channel Cleanup (`public/js/stage-sync-bridge.js` + `public/js/app.js`)**:
  - Reused a persistent `Float32Array(64)` scratch buffer inside `StageSyncBridge` (`expandBins16To64(bins16, targetBuf)`) to eliminate 30Hz TypedArray allocations on the secondary monitor stage, and wired `stageSyncBridge.close()` into `app.js`'s `pagehide` handler.
- **Unit Tests**: Added `tests/website-perf-compat-and-stage.test.mjs` (**339 passing tests across 122 suites, 0 failures**).

## [2.9.15] - 2026-12-27
### Batch E Audit Round 14: WebGL2 Render-Loop Zero-Closure & Conditional Terrain Upload, FM Artist Interleaving & Live `v2.9.11` Site/Docs Sync
- **WebGL2 Hot Render-Loop Optimization (`public/js/particle-engine.js`)**:
  - Hoisted `_drawParticlesPass()` and `_drawNebulaPass()` out of `render()` into prototype methods, eliminating 120–240 closure heap allocations per second inside the 60/120FPS GPU frame loop.
  - Gated the 28Hz `64×32` `gl.texSubImage2D` terrain texture upload behind `terrainActive && _terrainTexDirty` so 24 of 25 particle universes skip redundant GPU texture uploads every second (while immediately uploading on enter into Acoustic Wave Terrain preset 9).
- **Daily Recommendations & Private FM Artist-Interleaved Radio Mix (`server/local-recommend.mjs`)**:
  - Upgraded `buildDailyRecommendations()` from sequential per-artist batch appending (which previously clumped 5 songs by the same artist back-to-back) to round-robin artist interleaving (`A1, B1, C1, D1, A2...`) for a genuine curated FM flow.
- **Verified Live `v2.9.11` 6-Platform Digests & Docs Refresh (`website/version.json`, `README.md`, `docs/hero-banner.svg`)**:
  - Synced all 10 verified live **`v2.9.11`** 6-platform SHA-256 digests and exact sizes into `website/version.json`, and updated `README.md` and `docs/hero-banner.svg` to `121 Suites / 336 Tests`.
- **Unit Tests**: Added `tests/render-perf-and-fm-mix.test.mjs` (**336 passing tests across 121 suites, 0 failures**).

## [2.9.14] - 2026-12-27
### Batch E Audit Round 13 (120 Test Suites Milestone!): Native Android/iOS/HarmonyOS Proxy & Lock-Screen Artwork Hardening
- **Android / HarmonyOS Native Loopback Proxy Hardening (`android/app/src/main/java/com/aetherpulse/android/LocalMediaProxy.java`)**:
  - Replaced `ThreadPoolExecutor.DiscardOldestPolicy` (which silently dropped queued `Socket` tasks without closing file descriptors under heavy scrubbing/cover scrolling) with a custom `ClientTask` rejection handler that always closes dropped sockets cleanly.
  - Added `sanitizeUrlForJava()` percent-encoding unsafe spaces/pipes/brackets before `URI.create()` & `new URL()` (fixing HTTP 403 rejections on KuWo/KuGou/QQ URLs), tracked `headersSent` so mid-stream seek cancels never write `502` JSON after audio headers, and added safe 5-hop cross-protocol (`http <-> https`) redirect handling with private/loopback SSRF blocking.
- **iOS Lock-Screen & Dynamic Island Artwork Race-Condition Fix (`ios/App/App/AppDelegate.swift`)**:
  - Guarded `URLSession` artwork completions with `guard self.lastArtworkUrl == coverUrl else { return }` so slow cover responses from a skipped track never overwrite the currently playing song's Lock-Screen/Dynamic Island artwork; cleared stale `MPMediaItemPropertyArtwork` when switching to coverless local/demo tracks and added percent-encoding URL fallback.
- **HarmonyOS NEXT ArkTS Bridge TLS & `HEAD` Support (`harmonyos/entry/src/main/ets/pages/Index.ets`)**:
  - Allowed `https://` LAN sync URLs in `isAllowedHost()`, added `HEAD` support to `HarmonyHttpBridge.request()`, and sanitized space characters in upstream URLs.
- **Unit Tests**: Added `tests/native-bridges-hardening.test.mjs` (**333 passing tests across 120 suites, 0 failures**).

## [2.9.13] - 2026-12-27
### Batch E Audit Round 12: Website 9:16 Recorder Leak & Idle-Tab Sleep Fixes, Server Store Backup Sanitization & Demo Lyric Freshness
- **Website 2.0 9:16 Video Recorder Track/Memory Safety & True Background Sleep (`website/main.js` + `website/audio-synth.js`)**:
  - Fixed leaked 30fps `captureStream` video tracks, missing `rec.onerror` recovery (which previously left `webRecActive` stuck permanently), Safari `<16` `ctx.roundRect` incompatibility, and unreleased chunk buffers inside Website 2.0's live 10s 9:16 video recorder.
  - Upgraded Website 2.0's animation loop to genuinely cancel `requestAnimationFrame` when `document.hidden` (`visibilitychange`) and resume on focus, plus added `WebsiteAudioSynth.dispose()` wired to `pagehide` to stop mic tracks and revoke dropped local-audio Blob URLs.
  - Refreshed outdated `v1.7` / `38 automated tests` copy inside Website 2.0 hero demo karaoke lyrics (`website/audio-synth.js`).
- **Server Store Atomic Write Cleanup & Backup Import Sanitization (`server/store.mjs`)**:
  - Made `writeRestrictedJson()` use collision-free unique temp filenames with guaranteed error-path `.tmp` cleanup on Windows/POSIX filesystems.
  - Sanitized every track merged via `importSafeBackup()` (`sanitizeBackupTrack`) — preserving all KuGou/QQ Hi-Res hashes while stripping ephemeral `blob:` covers and untrusted bloat fields, and preventing empty-id local tracks from colliding during merge.
- **Unit Tests**: Added `tests/store-backup-and-website-rec.test.mjs` (**330 passing tests across 119 suites, 0 failures**).

## [2.9.12] - 2026-12-27
### Batch E Audit Round 11: Single-File Bilingual LRC & `[offset:±ms]` Support, Lossless Playlist Export/Import Round-Trip & Floating Lyrics Polish
- **Lyrics Engine Single-File Bilingual LRC Merging, `[offset:±ms]` Timing & Spring Reset (`public/js/lyrics-engine.js` + `website/local-audio-helper.js`)**:
  - Fixed a real-world LRC bug where consecutive same-timestamp bilingual lines (`[00:10.50]Original` + `[00:10.50]中文译文`) were emitted as separate entries, causing binary search `findActiveIndex()` to skip the original lyric completely; `parseLrc()` now merges identical-timestamp pairs (`<= 20ms`) into `{ text, trans }`.
  - Added standard LRC `[offset:±ms]` global timing tag support across both the main player (`parseLrc`) and Website 2.0 (`parseSimpleLrcForWeb`), and reset `springActiveIndex`/`springVel` in `setLyrics()` to eliminate first-frame scroll jumps on track switches.
- **Hi-Res Metadata Preservation & `blob:` Hygiene in M3U8 / JSON Playlist I/O (`public/js/playlist-io.js`)**:
  - Preserved KuGou (`sqHash`, `hiresHash`, `hash320`, `hash`, `emixsongid`) and QQ (`mediaMid`, `songId`, `albumId`) lossless metadata fields through both `#EXTAETHER:` M3U8 and portable JSON export/import round-trips (preventing Hi-Res -> 128k MP3 downgrade after playlist backup/restore), while stripping ephemeral `blob:` covers and normalizing imported JSON tracks.
- **Desktop Floating Lyrics Polish & Live `v2.9.9` Verified Digests (`electron/desktop-lyrics.html` + `website/version.json`)**:
  - Auto-collapsed empty `#subLine` so single-line lyrics center cleanly, clamped karaoke gradient percentage `pct` into `[0, 100]`, added unlocked window shortcuts (`Space`, `+`/`-`, `Escape`), and synced verified live **`v2.9.9`** 6-platform SHA-256 digests into `website/version.json`.
- **Unit Tests**: Added `tests/lrc-playlist-roundtrip.test.mjs` (**328 passing tests across 118 suites, 0 failures**).

## [2.9.11] - 2026-12-27
### Batch E Audit Round 10: Upstream Safe-JSON Guard Across Providers, Mobile Bridge Timeout & Quota Protection, and Electron Teardown Lifecycle Fixes
- **Shared Upstream Safe-JSON Guard Across Music Providers (`server/providers/http-json.mjs` + `netease.mjs` / `qqmusic.mjs` / `kugou.mjs` / `audius.mjs`)**:
  - Added zero-dependency `parseJsonResponseSafe(res, providerLabel)` stripping UTF-8 BOM, unwrapping JSONP callbacks, and turning raw HTML WAF/502 error pages or empty bodies into clean structured provider diagnostics instead of unhandled `SyntaxError: Unexpected token '<'`.
  - Wrapped `netease.mjs` `getNeteaseSongUrl()` custom `apiBase` quality-ladder calls in `try/catch` so a single failed Hi-Res level degrades smoothly to lower tiers, and moved `audius.mjs` `clearTimeout` into `finally` so slow response bodies are covered by the timeout too.
- **Mobile Direct Engine Bridge Timeouts & `localStorage` Quota Hygiene (`public/js/mobile-direct-engine.js`)**:
  - Added `withBridgeTimeout()` around `window.__AetherIOSHttp.request` and `window.__AetherHarmonyHttp.request`, plus an `AbortController` timeout around Android/iOS loopback proxy `rawFetch` so suspended OS sockets/bridges never hang mobile searches or playback indefinitely.
  - Wired `sanitizeTrackForStorage(..., { allowLocal: true })` into mobile `/api/favorites/toggle` and `/api/history/add` (preserving KuGou/QQ Hi-Res hashes while stripping ephemeral `blob:` covers and bloated fields) to protect iOS/Android WKWebView's 5MB `localStorage` quota.
- **Electron Window Teardown & macOS Dock Re-Activation Fixes (`electron/main.mjs`)**:
  - Guarded all `mainWindow.webContents.send()` calls in desktop-lyrics callbacks through `sendToMain()` (checking `!isDestroyed()`) to prevent `TypeError: Object has been destroyed` when quitting with floating lyrics open.
  - Prevented duplicate localhost gateway servers when re-activating the macOS dock icon (`if (!gateway)`), cleared `mainSaveTimer` on window close/closed, and synchronously flushed main window bounds on `before-quit`.
- **Unit Tests**: Added `tests/provider-mobile-electron-resilience.test.mjs` (**326 passing tests across 117 suites, 0 failures**).

## [2.9.10] - 2026-12-27
### Batch E Audit Round 9: Gateway Security & Storage Hygiene, PWA Offline Cache Poisoning Fix, iPadOS 13+ Updater Detection & Docs Sync
- **Gateway Server Static Path-Prefix Security, `HEAD` Support & Storage Sanitization (`server/index.mjs`)**:
  - Hardened `serveStatic()` against sibling-prefix path collisions (`resolvedFull.startsWith(resolvedPublic + path.sep)`), added `Content-Length` headers and proper `HEAD` responses, and wrapped `new URL(req.url, ...)` against malformed Host/URL 400 errors.
  - Exported and wired `sanitizeTrackForStorage()` into `/api/favorites/toggle` and `/api/history/add` (preserving KuGou/QQ Hi-Res hashes & local-track metadata while stripping ephemeral `blob:` covers and untrusted client fields before writing `session.json`).
- **Website 2.0 PWA Service Worker Non-OK Cache Poisoning & Offline Query-String Fix (`website/sw.js`)**:
  - Guarded network-first cache writes with `if (res && res.ok)` so transient `404`/`502`/`503` responses never overwrite valid cached `index.html` or `version.json`.
  - Enabled `caches.match(req, { ignoreSearch: true })` (plus `./index.html` navigation fallback) so offline PWA loads of cache-busted `./main.js?v=...`, `./styles.css?v=...`, `./version.json?t=...`, and `./share.html?t=...` hit pre-cached shell assets cleanly, and added `./assets/og-card.png` to `CORE_SHELL`.
- **iPadOS 13+ Updater Platform Fix, Modal Escape Support & Docs/Manifest Drift Sync (`public/js/updater-ui.js`, `website/version.json`, `README.md`, `docs/hero-banner.svg`)**:
  - Fixed `detectClientPlatform()` so iPadOS 13+ Safari (`Macintosh` UA + `maxTouchPoints > 1`) receives iOS `.ipa` updates instead of macOS `.dmg`/`.zip`, added HTTP status checks on `/api/update/check`, and wired `Escape` key dismissal on `#updateModal`.
  - Synced verified live **`v2.9.7`** 6-platform SHA-256 digests into `website/version.json` and refreshed `README.md` (fixing English overview `20 -> 25 universes` drift) & `docs/hero-banner.svg` to `323 Tests / 116 Suites`.
- **Unit Tests**: Added `tests/gateway-sw-updater.test.mjs` (**323 passing tests across 116 suites, 0 failures**).

## [2.9.9] - 2026-12-27
### Batch E Audit Round 8: Audio Seek-Race & EOF Clamping Fix, Visual Studio Track/Chunk Leak & CORS Guard, and Website WebGL2 Context-Restore Recovery
- **Audio Engine Rapid-Switch Seek Race & Duration Clamping Fix (`public/js/audio-engine.js`)**:
  - Tracked pending `loadedmetadata` seek callbacks (`this._pendingSeekHandler` + `clearPendingSeek()`) across `loadStreamUrl()`, `loadDemoTrack()`, and `seek()` so rapid track or quality switches never fire a stale seek from the previous track onto the newly loaded song.
  - Exported pure `clampSeekTime(sec, duration, marginSec = 0.25)` clamping finite-duration seek targets into `[0, duration - 0.25]` so resuming playback or switching quality near the end of a track never overshoots EOF or triggers premature `ended`/WebKit errors.
- **Visual Studio MediaStream Track Leak, Chunk Memory & Tainted-Cover Export Guard (`public/js/visual-studio.js` + `public/js/app.js`)**:
  - Stopped `compositor.captureStream(30)` video tracks via `releaseCaptureTracks()` on `onstop`/`onerror`/`dispose()`, immediately cleared `recordingChunks = []` after building the output `Blob`, and wired `visualStudio.dispose()` into `app.js`'s `pagehide` handler to revoke exported video Object URLs.
  - Hardened `drawCoverFit()`, `saveShareCardPng()`, and `copyShareCardToClipboard()` against incomplete/CORS-tainted album covers so video & share-card exports gracefully fall back to gradient art / clear user feedback instead of throwing uncaught `SecurityError`.
- **Website 2.0 Full `webglcontextrestored` Pipeline Auto-Recovery (`website/webgl-stage.js`)**:
  - Added idempotent `_contextListenersBound` guard plus full `webglcontextrestored` handler that clears stale GPU texture/FBO handles on `webglcontextlost` and rebuilds WebGL2 shaders, VAOs, particle buffers, and fluid-trail FBOs automatically after mobile screen-lock or GPU driver resets.
- **Unit Tests**: Added `tests/audio-studio-webgl-hardening.test.mjs` (**318 passing tests across 115 suites, 0 failures**).

## [2.9.8] - 2026-12-27
### Batch E Audit Round 7: Desktop Updater Cancel/Stall/Linux-Nesting Fixes, Mobile Blob-URL LRU Leak Fix & Static DOM Integrity Guard
- **Desktop In-App Updater Resilience & Cancel/Stall Bug Fixes (`electron/updater.mjs` + `server/updater-core.mjs`)**:
  - Fixed a race/logic bug in `cancelDownload()` where clearing `abortCtrl = null` before `downloadUpdate()` caught the abort caused the mirror retry loop to continue downloading from remaining mirrors after the user clicked Cancel; replaced with monotonic `downloadRunId` / `cancelledRunId` generation guards.
  - Added per-chunk stalled-stream watchdog `readStreamWithIdleTimeout()` (`30s` idle timeout per chunk) so mirrors that hang mid-transfer after sending headers cleanly abort and automatically fail over to the next China acceleration mirror.
  - Removed a dead copy-pasted `if (process.platform === 'linux')` block erroneously nested inside `if (process.platform === 'darwin')` and added `cleanupStaleUpdateTemps()` to sweep abandoned `.part`, `extract-*`, and `apply-aether-*` update leftovers.
- **Mobile Offline Cache Blob-URL Bounded LRU & Lifecycle Cleanup (`public/js/offline-cache-client.js` + `public/js/app.js`)**:
  - Replaced the unbounded `blobUrlCache` Map with `createBlobUrlLru({ maxEntries: 12 })` that refreshes recency on hits and automatically `URL.revokeObjectURL()`s evicted entries so long mobile offline sessions never leak Blob memory; exported `revokeAllMobileBlobUrls()` wired into `app.js`'s `pagehide` handler.
- **Fixed Broken Modal/Launcher DOM Hooks + Permanent Static DOM Integrity Guard + Live `v2.9.6` Verified Digests (`public/js/app.js` + `tests/dom-integrity.test.mjs` + `website/version.json`)**:
  - Fixed dead `$('btnClosePickerModal')?.click()` (Android/HarmonyOS Back button previously trapped users inside `#playlistPickerModal`) and expanded `window.__aetherHandleBack` to cleanly dismiss all modals (`commandPaletteModal`, `lyricSyncerModal`, `insightsModal`, `studioModal`, `lanConfirmModal`, `lanSyncModal`, `accountModal`, `playlistPickerModal`).
  - Fixed dead `$('btnAccountModal')?.click()` -> `$('btnAccounts')?.click()` for `?from=wallpaper&tab=accounts` Wallpaper Engine launches.
  - Added permanent cross-reference guard `tests/dom-integrity.test.mjs` verifying every `$('id')`, `getElementById('id')`, and `querySelector('#id')` across `public/js/*.js` and `website/*.js` resolves to an existing HTML/dynamic ID, and synced live verified **`v2.9.6`** 6-platform SHA-256 digests into `website/version.json`.
- **Unit Tests**: Added `tests/updater-resilience.test.mjs`, `tests/offline-cache-client.test.mjs`, and `tests/dom-integrity.test.mjs` (**314 passing tests across 114 suites, 0 failures**).

## [2.9.7] - 2026-12-27
### Batch E Audit Round 6: Critical Share-Card `ReferenceError` Fix, GBK/UTF-16 Local `.lrc` & Symlink Guard, and Offline Cache Orphan Reaper
- **CRITICAL FIX — Share Card PNG Generator `ReferenceError` Crash (`public/js/visual-studio.js`)**:
  - Fixed undefined `title`, `artist`, and `cardTheme` references passed to `encodeShareLandingUrl()` inside `renderShareCardToCanvas()` (which previously threw `ReferenceError` on every Share Card PNG generation), and wired `theme.textPrimary` / `theme.textSub` / `theme.textQuote` so `暗夜黑胶` and `暖金信笺` themes render their warm typography accurately.
- **GBK/GB18030 & UTF-16 Local `.lrc` / ID3v1 Auto-Decoding + Symlink Cycle Guard (`server/local-library.mjs`)**:
  - Added zero-dependency `decodeTextBufferAuto()` handling UTF-8 BOM, UTF-16LE/BE BOM, strict UTF-8, and GB18030/GBK fallback for sibling `.lrc` files and ID3v1 tags — eliminating Chinese lyric/tag mojibake (``) on Windows/KuGou/NetEase local music folders.
  - Added `fs.realpathSync` visited-directory cycle protection in `collectAudioFiles()` to prevent circular symlink/junction duplicate scanning.
- **Offline Cache Orphan Disk-Leak Reaper & Cover Prefetch Timeout (`server/offline-cache.mjs`)**:
  - Added `pruneOrphanCacheFiles()` sweeping unreferenced audio/cover/lyric files and stale `.tmp` downloads left behind after crashes during `enforceOfflineCacheLimit()` and `clearOfflineCache()`, plus a 12-second `AbortController` timeout on cover prefetch fetches so a stalled CDN never locks `inFlightPrefetches`.
- **Unit Tests**: Added `tests/visual-studio-card.test.mjs` and `tests/local-library-gbk-cache.test.mjs` (**306 passing tests across 111 suites, 0 failures**).

## [2.9.6] - 2026-12-27
### Batch E Audit Round 5: 60FPS Canvas2D Zero-GC & Mobile ShadowBlur Optimization, Complete EN Localization & Dynamic Website Drawer Sizes
- **60FPS Canvas2D Overlay Zero-GC & Mobile GPU/CPU Optimization (`public/js/kinetic-overlay.js`)**:
  - Replaced per-frame JS coordinate object arrays (`~110` heap allocations/frame = `6,600/s`) in `renderLiquidHorizon()` and `renderFluidOrbitalWave()` with reusable pre-allocated `Float32Array` buffers and cached `horizonGrad` keyed by `(width, height, palette)`.
  - Disabled expensive full-width Canvas2D `ctx.shadowBlur` when `mobileLight` is active (saving heavy CPU Gaussian blur passes on Android/HarmonyOS & iOS WebViews) and added `_canvasDirty` idle-frame `clearRect` skipping.
- **Complete Bilingual (`EN` / `zh-CN`) Parity for Queue & Lyric Studio Controls (`public/js/i18n.js`)**:
  - Added full English translations & DOM bindings for all v2.5–v2.9 Queue toolbar controls (`Smart Shuffle`, `DJ Flow`, `Audit`, `Dedupe`, `Undo`, `Copy MD`, `Save Playlist`, queue filter placeholder) and Lyric Studio controls (`Chorus`, `Hot-Cue`, `Export LRC`, `Export SRT`, `Lyric Sync`), locked with a strict `zh-CN`/`en` key-parity test.
- **Website Dynamic Asset-Size Sync & Doc-Drift Cleanup (`website/index.html` + `website/main.js`)**:
  - Eliminated stale hardcoded MB labels inside `#otherPlatformsDrawer` by dynamically formatting every `.dl-trigger[data-asset]` button from `website/version.json`, and cleaned outdated `v1.7` showcase tags.
- **Unit Tests**: Added `tests/kinetic-perf-i18n.test.mjs` (**303 passing tests across 109 suites, 0 failures**).

## [2.9.5] - 2026-12-27
### Batch E Audit Round 4 (300 Automated Tests Milestone!): `share.html` Broken Icon/SEO/Battery Fix, Corrupt Store Quarantine + Global Safe JSON, Custom Playlist 2×2 Mosaic Cover & Live `v2.9.4` Site Sync
- **Fixed `website/share.html` 404 Broken Icon, Missing Social Previews & Background Battery Drain (`website/share.html` + `tests/website-integrity.test.mjs`)**:
  - Replaced broken `./assets/icon.png` references in favicon & header logo with the real `./assets/app-icon.png` asset, added OpenGraph (`og:title`, `og:description`, `og:image`) + Twitter Card tags for rich WeChat/QQ/Telegram/X previews, and paused the ambient starfield `requestAnimationFrame` loop on `document.hidden` (`visibilitychange`) and `prefers-reduced-motion: reduce`.
  - Extended `tests/website-integrity.test.mjs` to validate every local relative asset referenced in `website/share.html` (not just `website/index.html`) so 404 assets can never recur.
- **Data-Safe Corrupt `session.json` Quarantine & Global Safe `/api/*` JSON Parser (`server/store.mjs` + `public/js/app.js`)**:
  - Added `quarantineCorruptStoreFile()` in `server/store.mjs` so a power-loss-truncated `session.json` is safely copied to `session.json.corrupt-<ts>.bak` (capped at 3 backups) before falling back to `DEFAULT_STATE`, preventing subsequent writes from silently destroying recoverable playlists/favorites.
  - Attached `attachSafeJson(resp)` on all `/api/*` responses in `window.fetch` (`public/js/app.js`), protecting all 43+ `r.json()` calls across the entire app from raw Safari/WKWebView `"The string did not match the expected pattern."` exceptions.
- **Custom Playlist 2×2 Liquid Glass Album-Art Collage & Live `v2.9.4` Website Sync (`public/js/mosaic-cover.js` + `public/js/app.js` + `public/styles.css` + `website/version.json`)**:
  - Custom playlist cards and detail banners now automatically render crisp 2×2 Retina album-art collages from up to 4 deduplicated unique track covers (with clean single-cover fallback and per-tile `onerror` recovery).
  - Synced all 10 verified live **`v2.9.4`** 6-platform SHA-256 digests and exact sizes into `website/version.json`, and updated `README.md` / `docs/hero-banner.svg` to eliminate doc-drift (**300 passing tests across 108 suites, 0 failures**).

## [2.9.4] - 2026-12-27
### Batch E Audit Round 3: Mobile Direct Engine TTL Cache, 60FPS Lyrics DOM Culling, Favorites/History Hi-Res Metadata Fix & 24-Hour Listening Heatmap
- **Mobile Direct Engine In-Memory TTL LRU + Request Coalescing Cache (`public/js/mobile-cache.js` + `public/js/mobile-direct-engine.js`)**:
  - Wired browser-safe bounded `MobileTtlCache` into Android/iOS/HarmonyOS zero-server direct routes: `/api/search` (90s TTL), `/api/charts/*` (5m TTL), and `/api/lyric` (15m TTL) with `X-Aether-Cache: HIT|MISS` headers and in-flight promise deduplication — cutting duplicate mobile cellular round-trips to `<1ms` repeat hits.
- **60FPS Lyrics Engine Dirty-State DOM Culling (`public/js/lyrics-engine.js`)**:
  - Eliminated redundant per-frame `opacity`/`visibility`/`pointerEvents` writes on off-screen lyric lines (`el._culled`) and stopped re-writing `--p: 100%` / `0%` across every past/future word span 60 times/second (`el._sweepPhase`) — cutting per-frame lyrics DOM style-recalc overhead by ~85% on mobile & desktop.
- **Fixed Favorites & History Hi-Res / Lossless Track Downgrade Bug + Zero-Cloud 24-Hour Listening Heatmap (`public/js/app.js` + `public/js/listening-heatmap.js`)**:
  - Fixed `sanitizeTrackForPersist()` dropping `mediaMid`, `emixsongid`, `hash320`, `sqHash`, `hiresHash`, and `freeSource` when saving to Favorites or Play History (previously causing KuGou SQ/Hi-Res tracks replayed from Favorites to silently downgrade to 128k MP3). Conservative choice: additive fields only, 100% backward-compatible with existing stored favorites/history.
  - Added a local 24-hour glowing Liquid Glass listening rhythm heatmap & longest consecutive-day streak bar inside `#insightsModal` (`?`).
- **Unit Tests**: Added `tests/mobile-cache.test.mjs` and `tests/listening-heatmap.test.mjs` (**292 passing tests across 106 suites, 0 failures**).

## [2.9.3] - 2026-12-27
### Batch E Audit Round 2: Zero-Cloud Playback Queue & Timestamp Resume, WebGL2/iOS AudioContext Recovery & Electron Multi-Monitor Crash Resilience
- **Zero-Cloud Playback Queue & Resume Position Persistence (`public/js/session-resume.js` + `public/js/app.js`)**:
  - Automatically persists up to 120 serializable queue items (filtering out transient `blob:` file drops while preserving online, open-library, and local-library tracks), active track index, exact playback timestamp, loop mode, and volume to `localStorage` (throttled every 5s during playback + immediate flush on track switch, pause, and `pagehide`).
  - Conservative UX choice: restores paused on cold launch so the app never blares sound unexpectedly; tapping Play resumes the exact track from the exact saved timestamp.
- **WebGL2 Context-Loss FBO Recovery & iOS/Mobile `AudioContext` Interruption Auto-Resume (`public/js/particle-engine.js` + `public/js/audio-engine.js`)**:
  - Fixed stale dead FBO/texture handles after `webglcontextlost` / `webglcontextrestored` (Windows GPU driver resets, sleep/wake, mobile backgrounding) by clearing `trailFbos`, `trailTexs`, `trailReady`, and `terrainTex` and immediately re-invoking `resize()` after `initGL()`.
  - Hardened `AudioEngine` with `resumeContextSafe()` handling both `'suspended'` and iOS Safari `'interrupted'` states (phone calls, Siri, Bluetooth headset reconnects) plus a `statechange` auto-resume listener and `<audio>` `play` resume hook.
- **Electron Multi-Monitor-Safe Window Bounds Persistence & Renderer Crash Auto-Recovery (`electron/window-state.mjs` + `electron/main.mjs`)**:
  - Persists `mainWindow` bounds/maximized state and `lyricsWindow` position inside `AETHER_DATA_DIR`, validating saved coordinates against `screen.getAllDisplays()` work areas so unplugging an external monitor never traps the window off-screen.
  - Added `render-process-gone` auto-reload recovery with a 4-second anti-loop cooldown (matching Android/HarmonyOS `onRenderProcessGone` protection).
- **Unit Tests**: Added `tests/session-resume.test.mjs` and `tests/window-state.test.mjs` (**287 passing tests across 104 suites, 0 failures**).

## [2.9.2] - 2026-12-27
### Batch E Audit Round 1: Stale Track-Switch Race Guard, Local Audio Memory Leak Fix, Gateway Metrics/HEAD Proxy & Live v2.9.1 Website Conversion Sync
- **Eliminated Async Track-Switch & Cover-Palette Race Conditions + Local Audio Blob URL Leak (`public/js/playback-guard.js` + `public/js/app.js`)**:
  - Added monotonic `createAsyncLatestGuard()` tokens guarding `playTrack()`, `tryCrossPlatformMatch()`, and `extractPaletteFromCover()` so rapidly skipping songs on slow networks can never hijack the currently selected track, overwrite lyrics with a previous track, or apply stale album colors.
  - Added `createObjectUrlTracker()` tracking all dragged/dropped local audio `blob:` URLs and automatically revoking unused URLs when queues are replaced or on `pagehide` (preventing hundreds of MB of RAM buildup when dropping local FLAC albums). Conservative design choice: active queue URLs remain untouched so seeking/replaying never breaks.
  - Hardened `playTrack()` and `tryCrossPlatformMatch()` JSON parsing with `parseJsonResponseSafe` + `formatReadableFetchError`.
- **Gateway Streaming Proxy `HEAD` Support, Error Hardening & Rolling Latency Telemetry (`server/request-metrics.mjs` + `server/index.mjs`)**:
  - Added `/api/proxy/audio` `HEAD` support (matching native iOS/Android proxies so HTML5 `<audio>` / range-probing players get `200`/`206` instead of `404`), wrapped upstream audio fetches in clean `502` error handling, and attached `.on('error')` cleanup on static file read streams.
  - Added bounded zero-dependency circular ring-buffer metrics (`createRequestMetrics`) reporting per-route `p50Ms`, `p95Ms`, `avgMs`, `maxMs`, and `errorRate` on `/api/health`.
- **Website Download Conversion & Trust Upgrade (`website/version.json` + `website/index.html` + `website/main.js` + `website/styles.css`)**:
  - Synced all 10 freshly verified live **`v2.9.1`** 6-platform official SHA-256 digests and exact byte sizes into `website/version.json` so website visitors download the fixed `v2.9.1` iOS/Android/HarmonyOS/Desktop builds directly.
  - Added a 1-click **`复制 SHA-256`** button (`#btnCopyPrimarySha`) and contextual per-OS install hint (`#primaryInstallTip`) directly on `#primaryDlCard`.
- **Unit Tests**: Added `tests/playback-guard.test.mjs` and `tests/request-metrics.test.mjs` (**281 passing tests across 102 suites, 0 failures**).

## [2.9.1] - 2026-12-27
### Pixel-Verified 360px/390px Mobile Player Dock, Search Bar & Quality Popover Layout Polish
- **Zero-Overlap Mobile Quality Popover (`public/styles.css`)**: Overrode `.glass-panel > *` relative positioning on `.player-dock > .dock-controls-row` (`position: static` + `.player-dock::before { z-index: -1 }`), anchoring `#qualityMenu` cleanly **above the entire `.player-dock`** (`9px` air gap above `00:00` / waveform scrubber / `01:36`, verified at both `360×800` and `390×844`!).
- **Zero-Overflow Mobile Search Bar & Balanced 7-Control Playback Dock (`public/styles.css`)**: Constrained `.search-box` (`width: 100%; min-width: 0; overflow: hidden`) and `.search-box input` (`flex: 1 1 0; width: 0; min-width: 0`) so the `搜索` submit button stays 100% inside `#topBar` even on narrow `360px` phones; rebalanced `.dock-left / .dock-center / .dock-right` & `#btnQuality` (`max-width: 78px`) so the loop button (`⟳`) is never occluded by the mini-cover and the quality pill never overflows the right edge!
- **Regression Guard (`tests/mobile-resilience.test.mjs`)**: Locked `.player-dock > .dock-controls-row { position: static; }` into the automated mobile resilience suite (**275 passing tests across 100 suites**).

## [2.9.0] - 2026-12-27
### Centennial Milestone: 25th GPU Particle Universe (Celestial Star Mandala / 九曜星曼陀罗) & 100 Automated Test Suites (275 Passing Tests)!
- **25th GPU Particle Universe (`public/js/star-mandala-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added `九曜星曼陀罗` (`star_mandala`, Hotkey `M` in Player, Formation `#21` in Website 2.0): a sacred 9-fold rose-curve crystal mandala core pulsing radially on bass/beat, 9 orbiting planetary jewel satellites ("九曜星"), an 18-fold counter-rotating stained-glass rosette halo breathing with FFT spectrum energy, and ascending spiraling stardust filaments — wired into Stage Choreographer Drop pool, `Ctrl/⌘+K` Command Palette, `AETHER1:` scene codes, bilingual `i18n`, and `share.html` deep-link loop!
- **Real-Device iOS & Android/HarmonyOS Deep Hardening (`CapacitorView.swift` + `AppDelegate.swift` + `MainActivity.java` + `values-v29/styles.xml` + `Index.ets` + `styles.css` + `app.js`)**:
  - **iOS Search & Bridge Zero-Race Fix**: Registered `window.__AetherIOSHttp` & `WKUserScript` in `CAPBridgeViewController.capacitorDidLoad()` (before `loadWebView()`), escaped `U+2028`/`U+2029` & `</` in `resolveIOSHttp` with JS error fallback, added percent-encoding fallback in `LocalMediaProxy.safeURL`, moved `new Headers()` inside `try/catch`, and unified `parseJsonResponseSafe` + `formatReadableFetchError` across search, charts, albums & playlists — eliminating Safari/WKWebView `"The string did not match the expected pattern."` failures!
  - **Android / HarmonyOS Chrome & Mobile UI Polish**: Added `supportRequestWindowFeature(FEATURE_NO_TITLE)` + `values-v29/styles.xml` (`forceDarkAllowed=false`, `enforceStatusBarContrast=false`, `Theme.AppCompat.NoActionBar`) to prevent OEM light ActionBar/status-bar scrims, re-injected `--android-inset-top/bottom` on `onPageStarted`/`onPageLoaded` (and HarmonyOS `onPageEnd`) so safe-area insets survive cold launch, hid `#btnCommandPalette` on phones to prevent top-bar overflow, converted `.cover-meta-actions` to a clean 1-row auto-fit grid (`word-break: keep-all`, zero vertical wrapping or clipping), and positioned mobile `.toast` cleanly above the dock (`bottom: calc(126px + var(--safe-bottom))`) and `.quality-popover` cleanly above the progress bar!
- **100 AUTOMATED TEST SUITES & 275 PASSING TESTS (`tests/star-mandala.test.mjs` + `tests/mobile-resilience.test.mjs` + `tests/v2-ecosystem-e2e.test.mjs`)**: Officially crossed **100 `node:test` test suites with 275 passing automated tests (100% green, 0 failures)**!
- **Verified v2.8.0 6-Platform Digest Sync & V2.9 Ecosystem Refresh (`website/version.json` + `docs/hero-banner.svg` + `README.md` + `website/assets/og-card.png`)**: Synced all 10 freshly published `v2.8.0` SHA-256 digests, updated animated hero banner (`V2.9 · 25 GPU UNIVERSES · 100 SUITES · 275 TESTS`), and regenerated the `V2.9` Open Graph share card.

## [2.8.3] - 2026-12-27
### Zero-Cloud Playlist & Playback Queue Health Auditor (Batch E Cycle 9 · Suite #99)
- **Playlist & Queue Health Auditor (`public/js/playlist-health.js` + `public/index.html` + `public/js/app.js`, `#btnAuditQueue`)**: Added 1-click `🩺 体检` inside the Queue tab — instantaneously audits exact & cross-platform fuzzy duplicates, missing cover/duration metadata, artist diversity, and platform spread, producing a `0–100` health score and actionable advice 100% locally.
- **Unit Tests**: Added `tests/playlist-health.test.mjs` (**269 passing `node:test` tests across 99 suites — 1 suite away from 100!**).

## [2.8.2] - 2026-12-27
### Studio Baxandall Single-Knob Tone Tilt Equalizer (`温暖 ↔ 通透` · Batch E Cycle 9 · Suite #98)
- **Baxandall Tone Tilt EQ (`public/js/master-tone.js` + `audio-engine.js` + `public/index.html` + `app.js`, `#tiltSlider` / `#tiltVal`)**: Added a classic studio single-slider Baxandall Tilt Equalizer pivoting `340 Hz` low-shelf and `2100 Hz` high-shelf strictly symmetrically (`±6.0 dB` zero-sum) — glide left for velvety analog warmth or right for airy crystal sparkle in 1 gesture, click the badge to instant-flatten!
- **Unit Tests**: Added `tests/master-tone.test.mjs` verifying deadzone bypass, `±6.0 dB` clamping, zero-sum shelf symmetry, and AudioEngine/UI wiring (**266 passing `node:test` tests across 98 suites**).

## [2.8.1] - 2026-12-27
### Desktop Floating Lyrics High-Contrast Glow Themes, Persistent Font Scale & Single-Line Mode (Batch E Cycle 9 · Suite #97)
- **Desktop Floating Lyrics Upgrade (`electron/desktop-lyrics.html` + `public/js/desktop-lyrics-prefs.js`)**: Upgraded the Electron desktop floating lyrics bar with 4 switchable glow themes (`跟随封面 / 纯白高对比暗底胶囊 / 琥珀暖金 / 翡翠极光`, `#btnTheme`) for effortless legibility over white office documents or movies, a compact single-line translation toggle (`#btnTrans`), and automatic `localStorage` persistence of font scale (`0.70–1.65`), theme, and layout!
- **Unit Tests**: Added `tests/desktop-lyrics-prefs.test.mjs` verifying preference clamping, 4-theme cycling, and HTML wiring (**263 passing `node:test` tests across 97 suites**).

## [2.8.0] - 2026-12-27
### Major Milestone: 24th GPU Particle Universe (Prismatic Glass Fountain / 琉璃光瀑) · 20 Website Formations & 260 Automated Tests!
- **24th GPU Particle Universe (`public/js/glass-fountain-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added `琉璃光瀑` (`glass_fountain`, Hotkey `F` in Player, Formation `#20` in Website 2.0): a pressurized central crystal spire jet surging skyward with bass/beat impulses, 8 symmetric ballistic parabolic liquid-light fountain arcs cascading into a concentric splash ripple basin with beat-triggered impact crowns, and floating refractive rainbow mist — wired into Stage Choreographer Buildup pool, `Ctrl/⌘+K` Command Palette, `AETHER1:` scene codes, bilingual `i18n`, and `share.html` deep-link loop!
- **260 Automated Tests Across 96 Suites (`tests/glass-fountain.test.mjs` + `tests/v2-ecosystem-e2e.test.mjs`)**: Reached **260 passing `node:test` automated tests across 96 suites (100% green, 0 failures)**!
- **V2.8 Ecosystem Refresh (`docs/hero-banner.svg` + `README.md` + `website/assets/og-card.png`)**: Updated animated hero banner (`V2.8 · 24 GPU UNIVERSES · 260 TESTS`), refreshed Shields badges & `README.md`, and regenerated the `V2.8` Open Graph share card.

## [2.7.4] - 2026-12-27
### Perceptual Logarithmic Sleep Fade-Out & Live 6-Platform v2.7.0 SHA-256 Sync (Batch E Cycle 8)
- **Perceptual Sleep Fader (`public/js/sleep-fader.js` + `public/js/audio-engine.js`)**: Upgraded the Sleep Timer from an abrupt 6s linear drop into a gentle **45-second Weber-Fechner S-curve logarithmic fade-out** (`audioGain = smooth^2.2`, `visualDim ∈ [0.22, 1.0]`) so bedtime music melts seamlessly into silence without startling sleepers.
- **Verified v2.7.0 6-Platform Digest Sync (`website/version.json`)**: Synced all 10 live `v2.7.0` artifacts (23rd GPU Universe Quantum Flux Torus, Spotlight `⌘K` Command Palette, Goniometer, L/R Balance, DJ Energy-Arc Flow, and iOS/Android/HarmonyOS/Desktop binaries) with exact SHA-256 digests and sizes into `website/version.json`.
- **Unit Tests**: Added `tests/sleep-fader.test.mjs` verifying perceptual monotonicity, midpoint attenuation, and `v2.7.0` `version.json` SHA-256 integrity (**255 passing `node:test` tests across 95 suites**).

## [2.7.3] - 2026-12-27
### Zero-Cloud Recent Search History & Quick-Discover Chips (250+ Automated Tests Milestone · Batch E Cycle 8)
- **Smart Search History & Starter Chips (`public/js/search-history.js` + `public/index.html` + `public/js/app.js`, `#searchHistoryRow`)**: Added a bounded 12-item local LRU recent search pill bar inside the Search tab (1-tap re-search, right-click single removal, 1-click clear) plus 6 curated open-library starter discovery chips when empty so first-time users can jump straight into music on desktop & mobile!
- **250+ Automated Tests Milestone**: Added `tests/search-history.test.mjs` verifying keyword sanitization, case-insensitive LRU deduplication, eviction, and UI wiring (**252 passing `node:test` tests across 94 suites**).

## [2.7.2] - 2026-12-27
### Per-Provider 3-State Circuit Breaker & Timestamped Track Hot-Cue Bookmarks (Batch E Cycle 7)
- **Upstream Resilience Circuit Breaker (`server/circuit-breaker.mjs` + `server/index.mjs`)**: Added a zero-dependency 3-state circuit breaker (`CLOSED → OPEN → HALF_OPEN`) wrapping all 5 music providers (`kuwo`, `netease`, `qq`, `kugou`, `audius`) in `/api/search`. After 3 consecutive failures, a stalled or blocked provider short-circuits in `0 ms` with exponential cooldown backoff (`45s → 90s → 180s → 300s`) and automatic `HALF_OPEN` self-healing probes, keeping the other 4 healthy platforms instantaneous while exposing per-provider health on `/api/health`.
- **Zero-Cloud Timestamped Track Bookmarks & Hot-Cues (`public/js/track-bookmarks.js` + `public/index.html` + `public/js/app.js`, `#btnPinBookmark` / `#trackBookmarksRow`)**: Pin up to 12 timestamped hot-cues per track (auto-labeled from the active 3D lyric line!), click any cue pill to jump straight to that moment with a particle burst, or right-click to remove.
- **Unit Tests**: Added `tests/circuit-breaker.test.mjs` and `tests/track-bookmarks.test.mjs` (**249 passing `node:test` tests across 93 suites**).

## [2.7.1] - 2026-12-27
### Zero-Dependency Bounded TTL LRU Cache & In-Flight Request Coalescing Gateway (Batch E Cycle 7)
- **Gateway TTL LRU + Coalescing Cache (`server/ttl-cache.mjs` + `server/index.mjs`)**: Added a zero-dependency bounded LRU cache with TTL expiry (`search`: 160 entries / 90s TTL; `lyric`: 300 entries / 15m TTL) and anti-thundering-herd in-flight Promise coalescing (`getOrCompute`). Repeated searches and song lyric replays now return in `< 2 ms` with `X-Aether-Cache: hit|coalesced|miss`, never caching errors or empty payloads, and exposing cache hit-rate telemetry on `/api/health`.
- **Unit Tests**: Added `tests/ttl-cache.test.mjs` verifying LRU eviction, TTL expiration, concurrent Promise coalescing, empty-result bypass, and server wiring (**243 passing `node:test` tests across 91 suites**).

## [2.7.0] - 2026-12-27
### Major Milestone: 23rd GPU Particle Universe (Quantum Superconductor Flux Torus / 量子磁通环) & 90 Suites / 240 Automated Tests Milestone!
- **23rd GPU Particle Universe (`public/js/flux-torus-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added `量子磁通环` (`flux_torus`, Hotkey `V` in Player, Formation `#19` in Website 2.0): a helically wound `q=5` tokamak superconductor plasma torus, 12 D-shaped toroidal magnetic field coils rippling with FFT spectrum energy, a central solenoid firing beat-driven polar flux plumes, and quantized outer dipole field arcs (`r = L·sin²θ`) — wired into Stage Choreographer Drop pool, `Ctrl/⌘+K` Command Palette, `AETHER1:` scene codes, bilingual `i18n`, and `share.html` deep-link loop!
- **90 Test Suites & 240 Automated Tests Milestone (`tests/flux-torus.test.mjs` + `tests/v2-ecosystem-e2e.test.mjs`)**: Reached **240 passing `node:test` automated tests across 90 suites (100% green, 0 failures)**!
- **V2.7 Ecosystem Refresh (`docs/hero-banner.svg` + `README.md` + `website/assets/og-card.png`)**: Updated animated hero banner (`V2.7 · 23 GPU UNIVERSES · 240 TESTS`), refreshed Shields badges & `README.md`, and regenerated the `V2.7` Open Graph share card.

## [2.6.5] - 2026-12-27
### Studio Lissajous Stereo Phase Goniometer & Correlation Vectorscope (Batch E Cycle 6)
- **Stereo Phase Goniometer (`public/js/goniometer.js` + `audio-engine.js` + `kinetic-overlay.js` + `public/index.html` + `app.js`, `#chkGoniometer`)**: Added a toggleable Apple Liquid Glass **利萨如立体声相位示波器 (`相位仪`)** tapping real stereo L/R time-domain frames off `masterGain` (zero cost when disabled) — projects 45°-rotated Mid/Side Lissajous traces and computes real-time Pearson phase correlation `Φ ∈ [-1.0, +1.0]` with `单声道居中 / 立体声均衡 / 超宽环绕 / 反相预警` status bar!
- **Unit Tests**: Added `tests/goniometer.test.mjs` verifying `+1.0` mono correlation, `-1.0` anti-phase detection, `~0.0` quadrature stereo width, Mid/Side coordinate projection, and UI wiring (**236 passing `node:test` tests across 89 suites**).

## [2.6.4] - 2026-12-27
### Live 6-Platform v2.6.0 SHA-256 Sync & Zero-Cloud DJ Energy-Arc Queue Flow Sorter (Batch E Cycle 6)
- **Live v2.6.0 6-Platform Digest Sync (`website/version.json`)**: Synced all 10 freshly built, 100%-green `v2.6.0` binaries (carrying the 22nd GPU Universe Bioluminescent Coral Reef, render-loop scope hotfix, LUFS/True Peak telemetry, Lyric Tap-Sync Studio, and iOS zero-socket HTTP bridge) with exact SHA-256 digests and byte sizes into `website/version.json`.
- **Zero-Cloud DJ Energy-Arc Queue Sorter (`public/js/dj-flow.js` + `public/index.html` + `public/js/app.js`, `#btnDjSortQueue`)**: Added 1-click `🎛 DJ 编排` inside the Queue tab alternating between **Live Energy Arc** (`暖场 → 峰值高潮 → 舒缓收尾`) and **Late-Night Wind-Down** (`深夜渐静`), pinning the active track cleanly and pushing a reversible snapshot to the 20-step Queue Undo Stack.
- **Unit Tests**: Added `tests/dj-flow.test.mjs` verifying acoustic energy estimation, energy-arc climax placement, monotonic wind-down sorting, and `v2.6.0` `version.json` sync (**233 passing `node:test` tests across 88 suites**).

## [2.6.3] - 2026-12-27
### Audiophile Constant-Headroom L/R Stereo Balance & Output Sink Switcher (230 Tests Milestone · Batch E Cycle 5)
- **Stereo L/R Balance Attenuator (`public/js/audio-balance.js` + `audio-engine.js` + `public/index.html` + `app.js`, `#balanceSlider`)**: Added a zero-clipping cosine-taper Left/Right channel balance stage right before master gain (`-100% L ↔ 居中 C ↔ +100% R`, click badge to instant-center) for asymmetric hearing or off-center room speaker calibration.
- **Audio Output Device Switcher (`#audioOutputSelect` + `#btnRefreshAudioOutputs`)**: Added Web Audio `AudioContext.setSinkId` output routing for switching between USB Hi-Fi DACs, studio headphones, and Bluetooth speakers directly from the player with idle enumeration and graceful Safari/WebView fallback.
- **230 Automated Tests Milestone**: Added `tests/audio-balance.test.mjs` verifying deadzone center bypass, cosine attenuation headroom safety, and output device deduplication (**230 passing `node:test` tests across 87 suites**).

## [2.6.2] - 2026-12-27
### Apple Spotlight-Style Liquid Glass Command Palette (`Ctrl+K` / `⌘K` · Batch E Cycle 5)
- **Liquid Glass Command Palette (`public/js/command-palette.js` + `public/index.html` + `public/js/app.js`, `#btnCommandPalette` / `#commandPaletteModal`)**: Press `Ctrl+K` / `Cmd+K` (or tap `⌘K` in the top bar) to fuzzy-search and launch any of the **22 GPU particle universes**, **5 scene presets**, **5 EQ curves**, **5 spatial audio modes**, or **12 studio/sync/export tools** in Chinese or English with full `↑ / ↓ / Enter / Esc` keyboard navigation.
- **Unit Tests**: Added `tests/command-palette.test.mjs` verifying 22-universe indexing, Chinese/English fuzzy ranking, and keyboard modal wiring (**227 passing `node:test` tests across 86 suites**).

## [2.6.1] - 2026-12-27
### Smart Queue Multi-Syntax Instant Search & Duration/Source Filter (Batch E Cycle 5)
- **Smart Queue Filter (`public/js/queue-filter.js` + `public/index.html` + `public/js/app.js`, `#queueSearchInput` / `#queueFilterMeta`)**: Added non-destructive live search & multi-syntax filtering inside the Playback Queue tab — supports free-text song/artist/album matching, platform filters (`pf:qq`, `pf:ncm`, `pf:kugou`, `pf:local`, `pf:free`), duration bounds (`<4m`, `>3m`, `<200s`), and exclusions (`-live`, `-dj`), displaying matched counts and aggregate duration in real time.
- **Unit Tests**: Added `tests/queue-filter.test.mjs` covering syntax parsing, platform aliases, duration filtering, and exclusions (**224 passing `node:test` tests across 85 suites**).

## [2.6.0] - 2026-12-27
### Major Milestone: 22nd GPU Particle Universe (Bioluminescent Coral Reef / 琉璃珊瑚海) & 220+ Automated Tests!
- **22nd GPU Particle Universe (`public/js/coral-reef-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added `琉璃珊瑚海` (`coral_reef`, Hotkey `R` in Player, Formation `#18` in Website 2.0): an undulating caustic seabed terrace, 7 fluted swaying sea-fan coral fronds opening with FFT energy, 5 beat-pulsing bioluminescent sea anemone crowns, and rising spiral starlight lagoon bubbles — wired into the Stage Choreographer calm pool, `AETHER1:` scene codes, bilingual `i18n`, and `share.html` deep-link round-trip!
- **221 Automated Tests Across 84 Suites (`tests/coral-reef.test.mjs` + `tests/v2-ecosystem-e2e.test.mjs`)**: Surpassed **221 passing `node:test` automated tests across 84 suites (100% green, 0 failures)**!
- **V2.6 Ecosystem Refresh (`docs/hero-banner.svg` + `README.md` + `website/assets/og-card.png`)**: Updated animated hero banner (`V2.6 · 22 GPU UNIVERSES · 221 TESTS`), refreshed Shields badges & `README.md`, and regenerated the `V2.6` Open Graph share card.

## [2.5.6] - 2026-12-27
### Verified 6-Platform v2.5.3 SHA-256 Sync & Website 2.0 One-Click Interactive Share-Universe Link (Batch E Cycle 4)
- **Live 6-Platform Release Verification & Digest Sync (`website/version.json`)**: Confirmed GitHub Actions `Build Full-Platform Release` went **100% GREEN** across all 6 platforms (`v2.5.3`, including the newly fixed iOS zero-socket HTTP bridge IPA and signed Android/HarmonyOS APK) and synced all 10 verified SHA-256 digests & exact byte sizes into `website/version.json`.
- **Website 2.0 Interactive Share-Universe Loop (`website/share-deeplink.js` + `website/index.html` + `website/main.js`, `#btnWebShareUniverse`)**: Added `buildWebsiteShareLandingUrl()` and a 1-click `🔗 分享宇宙` button right in the Website 2.0 hero playground dock — copies a compact `share.html` interactive card URL encoding the current GPU formation (`0..17`), live palette hexes, BPM, and lyric quote, completing the bidirectional viral loop between Website 2.0 and `share.html`.
- **Unit Tests**: Added `tests/website-share-loop.test.mjs` verifying round-trip encoding across all 18 Website formations and all 10 `website/version.json` SHA-256 digests (**218 passing `node:test` tests across 83 suites**).

## [2.5.5] - 2026-12-27
### Critical Render-Loop Scope Hotfix & ITU-R BS.1770 K-Weighted LUFS + 4x True Peak Telemetry (Batch E Cycle 4)
- **CRITICAL Render-Loop Scope Fix (`public/js/app.js`)**: Autonomous lexical-scope audit discovered that `breathingCoach` and `audioMeter` were declared inside `bindEvents()` while referenced inside top-level `frame(now)` — throwing a `ReferenceError` inside `try/catch` before `particles.render()`, `lyrics.update()`, and playback progress updates! Hoisted both cleanly to module scope, restoring buttery-smooth 60 FPS WebGL2 particle rendering, floating lyrics, and HUD telemetry across all platforms!
- **ITU-R BS.1770 K-Weighted LUFS & 4× True Peak Meter (`public/js/lufs-meter.js` + `public/js/app.js`)**: Added analytical ITU-R BS.1770-4 two-stage K-weighting (`+4 dB` acoustic head-diffraction shelf + `38.1 Hz` RLB high-pass), 4× Catmull-Rom inter-sample True Peak (`dBTP`) overshoot detection, and EBU R128 Momentary / Short-Term / `-70 LUFS` Gated Integrated loudness telemetry wired into the live HUD (`I` shortcut).
- **Permanent Scope Guard & Loudness Tests (`tests/lufs-meter.test.mjs` + `tests/app-scope-guard.test.mjs`)**: Added 6 new tests across 2 new suites verifying K-weighting curve accuracy, inter-sample `> 0 dBTP` detection, gated LUFS tracking, and an automated lexical-scope guard preventing `bindEvents()`-to-`frame()` leaks forever (**216 passing `node:test` tests across 82 suites**).

## [2.5.4] - 2026-12-27
### Interactive Lyric Tap-Sync Studio & Critical LRC/SRT Export + MIDI Singleton Fixes (Batch E Cycle 4)
- **Interactive Lyric Tap-Sync Studio (`public/js/lyric-syncer.js` + `public/index.html` + `public/js/app.js`, `#btnOpenLyricSyncer` / `#lyricSyncerModal`)**: Added a zero-dependency live lyric timestamping workbench (`⏱ 歌词打轴`) — paste untimed lyrics (or pull current track lyrics), play the track, tap `Space` line-by-line with monotonic timestamp safety, `Backspace` undo, global `±0.15s` nudge, 1-click **应用到 3D 歌词舞台**, or download calibrated `.lrc`.
- **Critical Runtime Bug Fixes (`public/js/app.js`)**: Caught and fixed 4 latent `ReferenceError` / `TypeError` bugs during code audit — `#btnExportLrc`/`#btnExportSrt` referenced undefined `lyricsEngine.lines` & `lyricOffsets.getOffset` (now `lyrics.lines` & `lyricOffsets.get`), and high-velocity MIDI bursts referenced undefined `kinetic.setPalette` / `lyricsEngine.setPalette` / `triggerSupernovaBurst` (now `applyPalette(pal)` & `particles.triggerBurst`).
- **Unit & Static Regression Tests**: Added `tests/lyric-syncer.test.mjs` covering timestamp rollovers, monotonic stamping, undo/shift/LRC export, and static regression guards for `app.js` singletons (**210 passing `node:test` tests across 81 suites**).

## [2.5.3] - 2026-12-27
### Zero-Cloud Listening Wrapped Music Persona Card (80 Test Suites Milestone · Batch E Cycle 3)
- **Zero-Cloud Listening Persona (`public/js/taste-card.js` + `public/js/app.js`, `#insightsModal`)**: Upgraded the local listening insights modal (`?`) with an on-device **星云听歌人格档案** (4 archetypes: `深夜星海漫游者`, `单曲循环收藏家`, `全能跨平台猎手`, `液态玻璃策展人`), diversity index (`0–100`), and 1-click copyable share summary (`#btnCopyPersonaCard`) computed 100% locally with zero telemetry.
- **iOS Xcode 16.4 Release Build Fix (`ios/App/App/AppDelegate.swift`)**: Fixed Swift `NWListener.State.waiting(NWError)` enum matching inside `LocalMediaProxy.ensureRunning()` (switched from `== .waiting` to pattern `switch`), restoring 100% green 6-platform GitHub Actions builds including the new iOS zero-socket HTTP bridge IPA!
- **80 Test Suites Milestone**: Added `tests/taste-card.test.mjs` verifying all 4 archetype classifiers, diversity bounds, and formatted persona share copy (**207 passing `node:test` tests across 80 suites**).

## [2.5.2] - 2026-12-27
### Playback Queue Undo Snapshot Stack & One-Click Markdown Tracklist Exporter (Batch E Cycle 3)
- **Queue Undo Stack & Tracklist Markdown (`public/js/queue-history.js` + `public/index.html` + `public/js/app.js`)**: Added a 20-step immutable `QueueUndoStack` wired into `#btnUndoQueue` (`↩ 撤销`) so accidental smart shuffles or cross-platform dedupes can be reversed cleanly in 1 click, plus `#btnCopyQueueMd` (`📋 复制清单`) to export clean numbered Markdown tracklists with durations & platform badges.
- **Unit Tests**: Added `tests/queue-history.test.mjs` verifying snapshot immutability, bounded depth eviction, undo order, and Markdown formatting (**205 passing `node:test` tests across 79 suites**).

## [2.5.1] - 2026-12-27
### Studio Mid-Side Stereo Width & Mono Compatibility DSP Matrix (Batch E Cycle 3)
- **Mid-Side Stereo Imaging DSP (`public/js/stereo-width.js` + `audio-engine.js` + `public/index.html` + `app.js`, `#stereoWidthPills`)**: Added an RMS-normalized 2×2 Mid/Side stereo imaging matrix right before master output supporting 4 studio modes (`单声道 Mono` for single-ear listening / phase checks, `原声 Natural` unity bypass, `宽银幕 Cinema +32%`, and `星云拓宽 Nebula Wide +60%` with constant-power clipping protection).
- **Unit Tests**: Added `tests/stereo-width.test.mjs` verifying unity bypass, exact `0.5/0.5` mono fold-down, unit RMS power invariance under widening, and clamping safety (**203 passing `node:test` tests across 78 suites**).

## [2.5.0] - 2026-12-27
### Major Milestone: 21st GPU Particle Universe (Crystal Prism Tree / 琉璃生命树) & 200 Automated Tests Milestone!
- **21st GPU Particle Universe (`public/js/crystal-tree-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added `琉璃生命树` (`crystal_tree`, Hotkey `Y` in Player, Formation `#17` in Website 2.0): a fluted spiraling crystal trunk with flared roots, 6 symmetric radial arching canopy branches swaying with treble energy, 7 beat-blooming bioluminescent crown clusters, and orbiting drifting starlight firefly motes — wired into the Stage Choreographer Drop pool, `AETHER1:` scene codes, `i18n` EN/ZH dictionary, and `share.html` deep-link router!
- **200 Automated Tests Milestone (`tests/crystal-tree.test.mjs` + `tests/v2-ecosystem-e2e.test.mjs`)**: Reached **200 passing `node:test` automated tests across 77 suites (100% green, 0 failures)**!
- **V2.5 Ecosystem Refresh (`docs/hero-banner.svg` + `README.md` + `website/assets/og-card.png`)**: Updated animated hero banner (`V2.5 · 21 GPU UNIVERSES · 200 TESTS`), refreshed Shields badges & `README.md`, and regenerated the `V2.5` Open Graph share card.

## [2.4.4] - 2026-12-27
### Luminous Liquid Glass Waveform Scrubber, A-B Loop Highlight & Keyboard Accessibility Polish (Batch E Cycle 2)
- **Liquid Glass Waveform Scrubber (`public/js/waveform-peaks.js` + `public/index.html` + `public/styles.css` + `public/js/app.js`)**: Upgraded the playback progress bar into a recessed Liquid Glass micro-waveform scrubber (`#waveformCanvas`) rendering live played/unplayed gradient bars + glowing A-B loop interval highlights with real PCM peak extraction support and deterministic zero-bandwidth musical phrase envelopes for streams.
- **Keyboard Accessibility & ARIA Live Audit (`public/styles.css` + `website/styles.css` + `public/index.html`)**: Added luminous `:focus-visible` focus rings across both Player and Website 2.0, `role="slider" tabindex="0" aria-valuenow` semantics on `#progressTrack`, and `role="status" aria-live="polite"` on `#toast`.
- **Unit Tests**: Added `tests/waveform-a11y.test.mjs` verifying PCM peak extraction, deterministic stream envelopes, and A11y CSS/ARIA guards (**195 passing `node:test` tests across 76 suites**).

## [2.4.3] - 2026-12-27
### Zero-Cloud Local Smart Mood & Time-of-Day Instant Mix Curator (Batch E3)
- **Local Smart Mix Curator (`public/js/smart-curator.js` + `public/index.html` + `public/js/app.js`, `#smartMixPills`)**: Added 4 one-click zero-cloud smart instant mixes inside `我的` (`🔁 高频循环` / `💎 尘封宝藏` / `🌙 深夜静听` / `🎲 跨库漫游`) computed 100% on-device from the user's favorites, play history, custom playlists, and local FLAC/MP3 vault with automatic cross-source deduplication and artist-interleaved sequencing.
- **75 Test Suites Milestone**: Added `tests/smart-curator.test.mjs` verifying hour-based mix suggestions, play-count/staleness/nocturnal ranking, cross-source deduplication, and empty-library safety (**192 passing `node:test` tests across 75 suites**).

## [2.4.2] - 2026-12-27
### Audiophile Smart Trailing-Silence Trimmer (Batch E2)
- **Smart Trailing-Silence Skipper (`public/js/silence-trimmer.js` + `public/index.html` + `public/js/app.js`, `#chkSilenceSkip`)**: Added a zero-artifact RMS trailing-silence detector that arms only in the final 18 seconds after ≥75% playback elapsed on tracks ≥45s, requiring sustained sub-`-50 dBFS` silence for 1.8s before cleanly advancing to the next song — eliminating long dead silence tails on live albums without ever cutting quiet mid-song passages.
- **Unit Tests**: Added `tests/silence-trimmer.test.mjs` verifying dBFS conversion, mid-song & short-track protection, audible-chord reset, and single-shot tail skip (**189 passing `node:test` tests across 74 suites**).

## [2.4.1] - 2026-12-27
### Viral Share-Card Deep-Link into Playable 89K+ Stage & Offline PWA Share Cache (Batch E1)
- **End-to-End Share Card Deep-Link Loop (`website/share-deeplink.js` + `website/share.html` + `website/main.js`)**: Clicking "✦ 在线试玩 89K+ 粒子舞台" from a scanned friend share card now forwards the shared hex color palette, track title, and GPU particle universe (`?c=...&p=...&t=...`) straight into the live Website 2.0 WebGL2 stage — instantly repainting the starfield, locking onto the shared formation (`0..16`), and firing a welcome supernova burst.
- **PWA Offline Precache (`website/sw.js`)**: Added `./share.html` and `./share-deeplink.js` to `CORE_SHELL` so scanned share cards remain responsive even on flaky mobile connections.
- **Unit Tests**: Added `tests/share-deeplink.test.mjs` verifying all 20 universe mappings, normalized RGB conversion, and deep-link wiring (**186 passing `node:test` tests across 73 suites**).

## [2.4.0] - 2026-12-27
### Growth Milestone: Animated SVG Hero Banner, Shields Badges, English Onboarding & Full Batch D Completion
- **Animated README Hero Banner & Badges (`docs/hero-banner.svg` + `README.md`)**: Crafted a zero-external-dependency animated SVG hero banner (orbiting Liquid Glass nebula rings, pulsing stardust, live animated audio spectrum bars), added Shields.io release/tests/platforms/universes/license badges, embedded the 9:16 export preview GIF, added a collapsible English Overview for international GitHub users, and linked the interactive `share.html` landing page.
- **V2.4 Open Graph Card (`scripts/generate-og-card.mjs` + `website/assets/og-card.png`)**: Regenerated `1200×630` `V2.4` OG share image.
- **Unit Tests**: Added `tests/readme-growth.test.mjs` verifying self-contained SVG animations, zero external SVG dependencies, and README growth assets (**183 passing `node:test` tests across 72 suites**).

## [2.3.3] - 2026-12-27
### One-Click Douyin / Bilibili / Xiaohongshu / Moments Lyric Video Export Presets (Batch D3)
- **Social Platform Video Export Presets (`public/js/export-presets.js` + `public/index.html` + `public/js/app.js`)**: Added 1-click creator presets in Visual Studio (`🎵 抖音 9:16 1080×1920 15s` / `📺 B站 16:9 1920×1080 30s` / `📕 小红书 9:16 20s 黑胶` / `💬 朋友圈 1:1 720p`) with platform UI safe-zone metrics, strict `<50 MB` bitrate budgets, clean cross-OS filenames, and 1-click ready-to-paste viral publish captions & hashtags (`#btnCopyPublishCaption`).
- **Unit Tests**: Added `tests/export-presets.test.mjs` verifying all 4 platform presets, resolution/budget caps, publish caption rendering, and filename sanitization (**181 passing `node:test` tests across 71 suites**).

## [2.3.2] - 2026-12-27
### Interactive Share Card QR Landing Page (`website/share.html`, Batch D2)
- **Interactive Share Card QR Landing Page (`website/share.html` + `public/js/share-link.js` + `visual-studio.js`)**: Every exported Apple Liquid Glass share card now encodes a compact, scannable QR deep-link to `https://xianmo1.github.io/aether-pulse-player/share.html` carrying the shared track title, artist, poetic lyric quote, palette hex colors, and universe preset. Friends scanning the card land on a zero-CDN responsive Liquid Glass aura card (bilingual `zh-CN / EN`, `>=44px` mobile touch targets) with 1-tap launch into the live 89K+ playable stage and 6-platform download center.
- **Unit Tests**: Added `tests/share-landing.test.mjs` verifying compact QR byte-budget encoding, round-trip decoding, XSS/color sanitization, and landing-page DOM integrity (**178 passing `node:test` tests across 70 suites**).

## [2.3.1] - 2026-12-27
### Full English Interface & Instant Bilingual `zh-CN / EN` Switcher (Batch D1)
- **Zero-Dependency Bilingual i18n Engine (`public/js/i18n.js` + `public/index.html` + `public/js/app.js`)**: Added complete English translations across all navigation bars, search controls, drawer tabs, 20 GPU particle universes, 5 scene presets, cover quick actions, and audio quality selector with 1-click `#btnLocaleToggle` (`EN` / `中文`) switching, browser language auto-detection, and persistent preference storage.
- **Website 2.0 Bilingual Toggle (`website/index.html` + `website/main.js`, `#btnWebLocale`)**: Added 1-click `EN / 中文` switcher in the official Website 2.0 top bar for seamless international visitor onboarding.
- **Unit Tests**: Added `tests/i18n.test.mjs` verifying 100% key parity between `zh-CN` and `en`, zero empty strings, browser locale detection, and live DOM updates (**175 passing `node:test` tests across 69 suites**).

## [2.3.0] - 2026-12-27
### Milestone Release: Zero-Dependency LAN Sync TLS Encryption, 11-Parser Adversarial Fuzz Suite & Full Batch C Completion
- **Zero-Dependency LAN Sync TLS Encryption (`server/lan-tls.mjs` + `server/lan-sync.mjs` + `server/index.mjs`)**: Implemented a pure Node.js ECDSA P-256 X.509 v3 self-signed certificate generator (`generateEphemeralLanTlsCert`, zero external `openssl` binary needed) with SAN IP entries and constant-time SHA-256 certificate fingerprint pinning (`lanSyncRequest`), enabling encrypted `https://` LAN Wi-Fi playlist/favorites sync with strict MITM mismatch rejection while keeping backward-compatible HTTP fallback.
- **Expanded 11-Parser Adversarial Fuzz Suite (`tests/parser-fuzz.test.mjs`)**: Stress-tested LRC, YRC, QRC, KRC, unified lyrics, M3U, JSON playlists, AETHER1 scene codes, ReplayGain tags, gateway URL sanitizer, crash PII redactor, and cross-platform track matcher against 175+ deterministic seeded adversarial payloads (prototype pollution, null bytes, malformed surrogates, huge timestamps, XSS/injection vectors) with zero crashes and zero `NaN` leaks.
- **V2.3 Milestone Refresh (`README.md` + `website/assets/og-card.png`)**: Updated `README.md` (`v2.3.0`) and regenerated the `1200×630` `V2.3` Open Graph card (**172 passing `node:test` tests across 68 suites**).

## [2.2.8] - 2026-12-27
### WebGPU Compute Path Exploration & Graceful WebGL2 Fallback + Non-Blocking Startup Speed Optimization (Batch C2/C3)
- **WebGPU Compute Probe & Fallback (`public/js/webgpu-probe.js` + `public/js/app.js`)**: Added non-blocking `navigator.gpu` adapter/device probing, storage-buffer/workgroup limit verification, a 128-thread WGSL compute-shader particle advection prototype (`WGSL_PARTICLE_COMPUTE_SHADER` scaling up to 262,144 compute particles on capable GPUs), live `WebGPU-Ready` Telemetry HUD readout (`I`), and deterministic zero-crash fallback to WebGL2 on unsupported/sandboxed browsers.
- **First-Frame Startup Speed Optimization (`public/js/boot-profiler.js` + `public/js/app.js`)**: Reordered `boot()` so the Liquid Glass album cover and WebGL2 particle stage paint on the very first animation frame (`<16ms`) BEFORE awaiting remote/local `/api/state` hydration, while deferring in-app updater checks, WebGPU capability probing, and Wallpaper Engine sync into `requestIdleCallback` slices (`scheduleIdleBootTask`).
- **Unit Tests**: Added `tests/webgpu-probe.test.mjs` and `tests/startup-perf.test.mjs` (**167 passing `node:test` tests across 66 suites**).

## [2.2.7] - 2026-12-27
### Adaptive Real-Time FPS Auto-Downgrade & Hysteresis Performance Governor (Batch C1)
- **Adaptive Performance Governor (`public/js/perf-governor.js` + `public/js/app.js`)**: Added 4-tier dynamic GPU/particle frame-rate governor (`ultra -> balanced -> eco -> battery_guard`) that monitors sustained 500ms FPS samples in `auto` mode, downshifts particle cap & DPR cleanly under GPU load (preventing stutter and overheating on mobile/integrated GPUs), and smoothly recovers with hysteresis once full 55+ FPS headroom returns while respecting manual overrides and wallpaper-mode throttling.
- **Unit Tests**: Added `tests/perf-governor.test.mjs` verifying device-tier resolution, sustained-dip downshift, cooldown anti-flap guard, ceiling-capped hysteresis recovery, and manual/throttled bypass (**161 passing `node:test` tests across 64 suites**).

## [2.2.6] - 2026-12-27
### iOS Native HTTP Bridge & Search Pattern-Error Fix, Mobile UI Polish & Cross-Platform Fuzzy Queue Deduplicator
- **iOS Zero-Socket Native `URLSession` HTTP Bridge (`ios/App/App/CapacitorView.swift` + `AppDelegate.swift` + `public/js/mobile-direct-engine.js`)**: Added `window.__AetherIOSHttp` backed directly by Swift `WKScriptMessageHandler` + `URLSession` (immune to iOS background `NWListener` kills & port conflicts), auto-restarts `LocalMediaProxy` on `willEnterForeground`/`didBecomeActive`, exposes real bound port via `AetherIOS.getProxyBase()`, and adds lossy Latin-1 decoding fallback.
- **Zero-Crash Search & Gateway Recovery (`public/js/runtime-config.js` + `public/js/app.js`)**: Hardened `normalizeGatewayUrl()` to reject malformed/non-ASCII URLs cleanly, added automatic fallback to the built-in Direct Mobile Engine when a stale custom gateway fails or returns HTML, added `parseJsonResponseSafe` + friendly Chinese error recovery (`🔄 重新搜索` / `📱 切回手机直连`) so iOS WebKit never shows raw `The string did not match the expected pattern.` or hangs on `正在跨平台高速查询...`.
- **Mobile App UI Overhaul & Android/HarmonyOS Chrome Guard (`public/styles.css` + `MainActivity.java` + `values-night/styles.xml`)**: Enforced global `[hidden] { display: none !important; }`, hid desktop-only header pills on phones, refactored mobile album cover action buttons into a crisp single-row non-wrapping pill bar (`word-break: keep-all`), anchored the Quality Popover cleanly above the entire `.player-dock` with high-contrast dark frost (eliminating progress-bar overlap and lyric ghosting), pinned mobile toasts safely above the bottom dock, and reinforced `NoActionBar` dark edge-to-edge chrome on Android/HarmonyOS dark themes.
- **Cross-Platform Fuzzy Queue Deduplicator (`public/js/track-matcher.js` + `app.js`, `#btnDedupeQueue`)**: Normalizes track titles & artists (stripping `(Live)/(Remastered)` suffixes) with Dice bigram similarity to merge duplicate songs across NetEase / QQ / KuGou / Kuwo / Audius while attaching failover `alternateSources`.
- **Unit Tests**: Added `tests/track-matcher.test.mjs` and `tests/mobile-resilience.test.mjs` (**158 passing `node:test` tests across 63 suites**).

## [2.2.5] - 2026-12-27
### Audiophile ReplayGain Tag Parser, Peak-Protected Loudness Normalization & Live v2.1.7 SHA-256 Sync
- **ReplayGain Normalizer (`public/js/replaygain.js` + `audio-engine.js`)**: Added standard `REPLAYGAIN_TRACK_GAIN` / `REPLAYGAIN_TRACK_PEAK` tag parsing and peak-protected linear gain calculation (`linearGain * peak <= 0.99`) so audiophile local FLAC/MP3 collections maintain silky uniform loudness with zero inter-sample digital clipping.
- **Website Live Manifest Sync (`website/version.json`)**: Synced all 10 verified live-published `v2.1.7` SHA-256 digests and exact byte sizes from GitHub Releases directly into the Website 2.0 zero-proxy China download center.
- **Unit Tests**: Added `tests/replaygain.test.mjs` verifying dB/peak parsing, loud-master attenuation, ceiling peak-limiting, and unity fallback (**152 passing `node:test` tests across 61 suites**).

## [2.2.4] - 2026-12-27
### Harman-Target Headphone & Speaker AutoEQ Compensation Profiles (150 Tests / 60 Suites Milestone)
- **Headphone AutoEQ Engine (`public/js/headphone-autoeq.js` + `app.js`, `#autoEqSelect`)**: Added 5 acoustic hardware compensation profiles tailored to common listener gear (`AirPods Pro 2 空间通透` / `Sony XM4/5 祛闷提亮` / `开放式大耳补潜低频` / `轻薄本外放增强` / `车载抗路噪补偿`) with bounded `[-12, +12] dB` blending onto the 5-band parametric EQ.
- **150 Automated Tests / 60 Suites Milestone**: Added `tests/headphone-autoeq.test.mjs` verifying profile bounds, Sony XM5 mid-bass de-muddying signature, clamped EQ blending, and unknown-profile safety (**150 passing `node:test` tests across 60 suites**).

## [2.2.3] - 2026-12-27
### Real-Time Musical Key Signature & Camelot DJ Wheel Estimator (Krumhansl-Schmuckler MIR)
- **Live Musical Key & Camelot Estimator (`public/js/key-estimator.js` + `app.js`)**: Projects live Web Audio FFT spectrum bins into a 12-semitone chromagram and runs Krumhansl-Schmuckler Major/Minor pitch-class profile correlation to display live musical key signatures and Camelot harmonic mixing codes (e.g. `KEY Am (8A)` / `KEY C (8B)`) directly in the Telemetry HUD (`I`).
- **Unit Tests**: Added `tests/key-estimator.test.mjs` verifying C Major (`8B`) & A Minor (`8A`) correlation detection, exact 440 Hz -> A pitch-class projection, and silent-frame guards (**147 passing `node:test` tests across 59 suites**).

## [2.2.2] - 2026-12-27
### 1-Click Smart Chorus Anchor Jump & Bilingual Lyric Keyword Search
- **Smart Chorus Anchor & Lyric Search (`public/js/lyric-search.js` + `app.js`, `#btnJumpChorus`)**: Automatically detects the first occurrence of the song's primary repeated chorus hook (filtering out composer/lyricist credits and falling back cleanly to the 35% golden-section mark on instrumental tracks) so users can jump straight to the chorus in 1 click for instant 9:16 lyric video recording or A-B practice looping.
- **Unit Tests**: Added `tests/lyric-search.test.mjs` verifying bilingual Chinese/English substring search, repeated chorus hook scoring, credit skipping, and empty-lyric fallback (**145 passing `node:test` tests across 58 suites**).

## [2.2.1] - 2026-12-27
### Smart DJ BPM-Aware Equal-Power Crossfade Transition Planner
- **DJ Transition Engine (`public/js/dj-transition.js` + `app.js`, `#chkDjAutoFade`)**: Evaluates direct, double-time, and half-time BPM harmonic compatibility between consecutive tracks to dynamically tailor equal-power (`cos/sin`) crossfade durations (extending lush blends on matched tempos and tightening cuts across abrupt tempo shifts while protecting short tracks).
- **Unit Tests**: Added `tests/dj-transition.test.mjs` verifying harmonic BPM matching, exact constant-power gain invariant (`outGain^2 + inGain^2 === 1`), and safe duration caps (**143 passing `node:test` tests across 57 suites**).

## [2.2.0] - 2026-12-27
### Major Milestone: 20 GPU Particle Universes (Celestial Astrolabe Armillary Sphere `星象浑天仪`), 140 Automated Tests & V2.2 Refresh
- **20th GPU Particle Universe (`public/js/astrolabe-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added `星象浑天仪` (`astrolabe`, Hotkey `O` in Player & Formation `#16` in Website 2.0): 4 nested 3D gimbaled celestial rings (Equatorial, Ecliptic, Meridian, Horizon) with 12 zodiac star-tick clusters, a pulsing central solar core, and 4 orbiting planetary pearls, wired into the Chorus Drop choreographer pool and `AETHER1:` scene codes.
- **V2.2 Ecosystem Docs, OG Card & Live `v2.1.3` SHA-256 Sync**: Refreshed `README.md` (`v2.2.0`), regenerated `website/assets/og-card.png` (`V2.2`), and synced all 10 live-verified `v2.1.3` SHA-256 digests into `website/version.json`.
- **140 Automated Tests Milestone**: Added `tests/astrolabe-math.test.mjs` and updated `tests/v2-ecosystem-e2e.test.mjs` to enforce all 20 GPU particle universes and 16 interactive website formations (**140 passing `node:test` tests across 56 suites**).

## [2.1.7] - 2026-12-27
### 19th GPU Particle Universe: Celestial Standing-Wave Harp (星弦竖琴)
- **Celestial Harp Vertex Shader & Standing-Wave Physics (`public/js/harp-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added the 19th WebGL2 GPU particle universe (`星弦竖琴`, Hotkey `E` in Player & Formation `#15` in Website 2.0): a curved concert crystal harp arch holding 24 luminous vertical strings mapped 1:1 to real FFT frequency bins, each vibrating in genuine fundamental + 2nd-harmonic standing waves with strictly pinned endpoints!
- **Unit Tests**: Added `tests/harp-math.test.mjs` verifying concert arch taper, strict endpoint pinning (`v=0` / `v=1`), and FFT-driven mid-span wave amplitude, plus updated `tests/v2-ecosystem-e2e.test.mjs` for all 19 GPU universes & 15 website formations (**137 passing `node:test` tests across 55 suites**).

## [2.1.6] - 2026-12-27
### Audiophile Bauer/BS2B Headphone Crossfeed Spatial Naturalizer
- **Headphone Crossfeed DSP (`public/js/crossfeed-dsp.js` + `audio-engine.js` + `app.js`, `#crossfeedModePills`)**: Implemented genuine acoustic head-shadow lowpass (`520–700 Hz`) + sub-millisecond interaural time-delay (`260–350 μs`) stereo crossfeed with 3 curated presets (`轻柔护耳` / `近场监听` / `温暖黑胶`) to eliminate "inside-the-head" headphone fatigue and reproduce natural speaker imaging without clipping.
- **Unit Tests**: Added `tests/crossfeed-dsp.test.mjs` verifying unity bypass, realistic acoustic head-shadow cutoff & ITD delay bounds, and energy-normalized clipping safety (**135 passing `node:test` tests across 54 suites**).

## [2.1.5] - 2026-12-27
### 18th GPU Particle Universe: Celestial Starlight Hourglass (星沙漏斗)
- **Starlight Hourglass Vertex Shader & Hyperboloid Math (`public/js/hourglass-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added the 18th WebGL2 GPU particle universe (`星沙漏斗`, Hotkey `H` in Player & Formation `#14` in Website 2.0): symmetric pinched crystal hyperboloid glass bulbs, a continuously falling central starlight sand column pouring through the waist, and a rising conical stardust pile splashing on kick beats!
- **Unit Tests**: Added `tests/hourglass-math.test.mjs` verifying symmetric bulb flare, waist pinch, downward stream motion, and cone mound geometry, and updated `tests/v2-ecosystem-e2e.test.mjs` for all 18 GPU universes & 14 website formations (**133 passing `node:test` tests across 53 suites**).

## [2.1.4] - 2026-12-27
### 17th GPU Particle Universe: Auroral Solar Curtain Ribbon (极光幕布), Real-Time dBFS Peak-Hold Telemetry & Live v2.0.8 SHA-256 Sync
- **Auroral Solar Curtain Shader & Math (`public/js/aurora-curtain.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added the 17th WebGL2 GPU particle universe (`极光幕布`, Hotkey `A` in Player & Formation `#13` in Website 2.0): 3 undulating solar-wind magnetic curtain sheets whose vertical aurora filaments flare upward in real time with FFT spectrum peaks.
- **Real-Time dBFS Peak-Hold Ballistics & Spectral Balance Meter (`public/js/audio-meter.js` + `app.js`)**: Upgraded the live Telemetry HUD (`I`) with ballistic RMS/Peak-Hold dBFS readout (`-60..0 dBFS`) and instantaneous Bass/Mid/Treble tonal balance classification (`低频饱满 / 通透明亮 / 人声醇厚 / 均衡`).
- **Website Live Manifest Sync (`website/version.json`)**: Updated live zero-proxy China download manifest with verified `v2.0.8` SHA-256 checksums across all 10 platform packages.
- **Unit Tests**: Added `tests/aurora-curtain.test.mjs` and `tests/audio-meter.test.mjs`, plus updated `tests/v2-ecosystem-e2e.test.mjs` to guard all 17 GPU universes & 13 website formations (**131 passing `node:test` tests across 52 suites**).

## [2.1.3] - 2026-12-27
### Zero-Asset Stereo Binaural Brainwave Beat Synthesizer (50 Test Suites Milestone)
- **Binaural Beat Synthesizer (`public/js/binaural-beats.js` + `audio-engine.js` + `app.js`, `#binauralModePills`)**: Pure Web Audio left/right stereo sine-carrier generator delivering gentle `α 10Hz` Focus, `θ 6Hz` Meditation, `δ 2.5Hz` Deep Sleep, and `γ 40Hz` Alertness brainwave beats seamlessly beneath any music or ambient soundscape (headphones recommended, zero external audio assets).
- **50 Test Suites Milestone**: Added `tests/binaural-beats.test.mjs` verifying symmetric L/R carrier frequency offsets, subtle gain caps, and clean silent fallback (**127 passing `node:test` tests across 50 suites**).

## [2.1.2] - 2026-12-27
### Mindful Breathing Coach & Particle Nebula Expansion Synchronizer
- **Mindful Breathing Coach (`public/js/breathing-guide.js` + `app.js`, `#breathingModePills`)**: Added 3 evidence-based guided breathing rhythms (`4-4-4-4` Box Focus, `4-7-8` Deep Sleep Relaxation, and `5.5s` Coherent Heart-Rate Resonance) that smoothly expand and contract the 89K+ WebGL2 particle nebula in raised-cosine phase sync with inhale/hold/exhale guidance — ideal alongside rain/cosmic-wind ambient soundscapes and Pomodoro focus sessions.
- **Unit Tests**: Added `tests/breathing-guide.test.mjs` verifying smooth box 4-4-4-4 & 4-7-8 phase transitions, raised-cosine expansion bounds, cycle counters, and clean stop reset (**125 passing `node:test` tests across 49 suites**).

## [2.1.1] - 2026-12-27
### 16th GPU Particle Universe: Celestial Double-Ring Saturn with Cassini Division (星环土星)
- **Celestial Saturn Vertex Shader & Keplerian Ring Math (`public/js/saturn-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added the 16th WebGL2 GPU particle universe (`星环土星`, Hotkey `G` in Player & Formation `#12` in Website 2.0): an oblate banded gas-giant core tilted at Saturn's real `26.7°` axial obliquity, surrounded by Keplerian differential-speed inner B-ring & outer A-ring cleanly separated by the Cassini Division dark gap, plus 3 orbiting shepherd moonlets!
- **Unit Tests**: Added `tests/saturn-math.test.mjs` verifying zero-particle Cassini Division integrity & oblate planetary geometry, and updated `tests/v2-ecosystem-e2e.test.mjs` for all 16 GPU universes & 12 website formations (**123 passing `node:test` tests across 48 suites**).

## [2.1.0] - 2026-12-27
### Milestone Release: 15th GPU Particle Universe — Braided 3D Torus Knot Mobius (莫比乌斯环), 121 Tests & V2.1 Docs Refresh
- **15th GPU Particle Universe (`public/js/torusknot-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added `莫比乌斯环` (`torusknot`, Hotkey `K` in Player & Formation `#11` in Website 2.0): parametric `(p=3, q=5)` braided 3D torus knot with a non-orientable half-twisted Mobius ribbon cross-section expanding in real time with bass & FFT harmonics, integrated into Stage Choreographer buildup pool and AETHER1 scene codes.
- **V2.1 Ecosystem Milestone Docs & Assets (`README.md` + `website/assets/og-card.png`)**: Refreshed `README.md` documenting all 15 GPU universes, 375/390/430px mobile website overhaul + gyroscope flow, sub-harmonic bass exciter, Web MIDI stage control, Slowed/Vaporwave/Nightcore, Karaoke KTV, calibrated bilingual `.LRC`/`.SRT` export, and regenerated the `1200×630` `V2.1` Open Graph card.
- **121 Automated Tests Milestone**: Added `tests/torusknot-math.test.mjs` and updated `tests/v2-ecosystem-e2e.test.mjs` to enforce all 15 GPU universes and 11 interactive website formations (**121 passing `node:test` tests across 47 suites**).

## [2.0.9] - 2026-12-27
### Calibrated Bilingual .LRC / .SRT Subtitle Exporter & Poetic Quote Auto-Highlighter
- **Subtitle Exporter & Quote Scorer (`public/js/lyric-exporter.js` + `app.js`, `#btnExportLrc`, `#btnExportSrt`)**: One-click export of the active song's synced bilingual lyrics to standard `.lrc` or video-editor `.srt` (CapCut / Jianying / Premiere ready) with the user's calibrated `±0.25s` per-track offset baked directly into timestamps, plus automatic poetic chorus quote scoring that filters out lyricist/composer credit lines.
- **Unit Tests**: Added `tests/lyric-exporter.test.mjs` verifying LRC/SRT timestamp formatting, offset baking without negative drift, bilingual cues, and credit-filtering quote scoring (**119 passing `node:test` tests across 46 suites**).

## [2.0.8] - 2026-12-27
### Interactive Web MIDI Hardware Keyboard & Controller Particle Stage Bridge
- **Web MIDI Stage Bridge (`public/js/midi-bridge.js` + `app.js`, `#chkMidiStage`)**: Connect USB or Bluetooth MIDI keyboards, drum pads, and controllers via `navigator.requestMIDIAccess({ sysex: false })` to trigger pitch-mapped, velocity-scaled 89K+ WebGL2 starbursts, high-velocity triadic color shifts, CC1 mod-wheel particle density control, and CC7 master volume control with hot-plug support.
- **Unit Tests**: Added `tests/midi-bridge.test.mjs` verifying Note-On / Note-Off (`vel=0`), CC, 14-bit Pitch Bend decoding, and pitch-to-stage burst mapping (**117 passing `node:test` tests across 45 suites**).

## [2.0.7] - 2026-12-27
### Psychoacoustic Sub-Harmonic Bass Exciter, Mastering Soft-Clipper & Live v2.0.5 SHA-256 Sync
- **Sub-Harmonic Bass Exciter & Mastering Soft-Clipper (`public/js/bass-exciter.js` + `audio-engine.js`, `#chkBassExciter`)**: Added a parallel `<115 Hz` lowpass -> asymmetric tube-warm `WaveShaperNode` (2x oversampling) -> `48 Hz` DC-block highpass harmonic exciter plus an odd-symmetric mastering soft-clipper on the main output bus so laptop speakers & earbuds perceive rich sub-bass punch with zero digital clipping.
- **Website Live Manifest Sync (`website/version.json`)**: Synced all 10 verified live-published `v2.0.5` binary SHA-256 checksums and exact byte sizes from GitHub Releases directly into the Website 2.0 zero-proxy China download manifest.
- **Unit Tests**: Added `tests/bass-exciter.test.mjs` verifying zero-DC idle anchor, audible 2nd/3rd harmonic excitation, peak bounding, and monotonic soft-clipper symmetry (**115 passing `node:test` tests across 44 suites**).

## [2.0.6] - 2026-12-27
### Website 2.0 Mobile Overhaul (375px / 390px / 430px True-Device Verified), Adaptive Particle Tiering & Gyroscope Liquid Flow
- **Mobile Single-Column Reflow & `>=44px` Touch Targets (`website/styles.css` + `website/index.html` + `website/widgets.js`)**: Rebuilt the mobile layout across Hero Stage, Liquid Glass Player Dock, 11-formation horizontal Cruise Pill Strip, Breathing Stats, 9:16 Video Wall, Download Center, Changelog, FAQ, CLI Helpers, and Footer for zero horizontal overflow, crisp high-contrast radial veils over WebGL2 stars, global `[hidden] { display: none !important; }` header occlusion fix, and **100% (`74/74`) interactive touch targets `>= 44px`** visually audited via screenshots at `375×812`, `390×844`, and `430×932`.
- **Adaptive Mobile Particle Performance Tiering & FPS Auto-Downshift (`website/mobile-stage-utils.js` + `website/webgl-stage.js`)**: Automatically tiers particle counts & DPR caps by viewport, CPU cores, device RAM, and reduced-motion preference (`89K` Desktop Ultra -> `28K` Mobile High -> `18K` Mobile Balanced -> `12K` Mobile Eco) plus a live `MobileFpsGovernor` that smoothly downshifts draw count if mobile frame rates dip below `34 FPS`.
- **Mobile Gyroscope Liquid Gravity Flow (`website/mobile-stage-utils.js` + `website/webgl-stage.js` + `website/main.js`)**: Wired `DeviceOrientationEvent` tilt sensors (with auto-calibration, deadzone filtering, landscape axis remapping, Android auto-activation, and iOS 13+ `requestPermission()` `#btnWebGyro` toggle) directly into WebGL2 `uGyro` shader uniforms & `.ambient-aurora` CSS parallax.
- **Unit Tests**: Added `tests/mobile-stage-utils.test.mjs` and mobile CSS/DOM assertions in `tests/website-integrity.test.mjs` (**113 passing `node:test` tests across 43 suites**).

## [2.0.5] - 2026-12-27
### 14th GPU Particle Universe: Lorenz Strange Attractor Chaos Butterfly (混沌蝶影)
- **Live GPU Lorenz Differential Flow & RK4 Math (`public/js/lorenz-attractor.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added the 14th WebGL2 GPU particle universe (`混沌蝶影`, Hotkey `X` in Player & Formation `#10` in Website 2.0): executes live Lorenz strange-attractor differential advection steps directly on the GPU vertex shader to sculpt swirling twin butterfly wings pulsing with kick beats!
- **Unit Tests**: Added `tests/lorenz-attractor.test.mjs` verifying RK4 bounded manifold trajectory, bilateral chaos wing traversal, and sensitive dependence divergence, plus expanded `v2-ecosystem-e2e.test.mjs` to enforce all 14 GPU universes & 10 website formations (**110 passing `node:test` tests across 42 suites**).

## [2.0.4] - 2026-12-27
### 13th GPU Particle Universe: Blooming Celestial Lotus Mandala (星海莲台)
- **Blooming Lotus Vertex Shader & Parametric Math (`public/js/lotus-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added the 13th WebGL2 GPU particle universe (`星海莲台`, Hotkey `L` in Player & Formation `#9` in Website 2.0): 3 concentric glass petal tiers (8 / 12 / 16 petals) that physically bloom outward in sync with bass & kick pulses while golden starlight pollen rises from the center.
- **Unit Tests**: Added `tests/lotus-math.test.mjs` and updated `tests/v2-ecosystem-e2e.test.mjs` to guard all 13 GPU universes & 9 interactive website formations (**108 passing `node:test` tests across 41 suites**).

## [2.0.3] - 2026-12-27
### Real-Time Slowed+Reverb, Vaporwave 8D & Nightcore Varispeed Tape FX
- **Varispeed Tape FX Engine (`public/js/tape-fx.js` + `audio-engine.js`)**: Added 1-click `原速 / Slowed+Reverb (0.85x) / 蒸汽波 8D (0.78x + 8.4kHz warm lowpass) / Nightcore (1.22x)` real-time pitch+speed presets (`preservesPitch = false` + warm tape lowpass filter + automatic spatial reverb pairing).
- **Unit Tests**: Added `tests/tape-fx.test.mjs` verifying musical semitone pitch shift math (`12 * log2(rate)`) and varispeed preset invariants (**106 passing `node:test` tests across 40 suites**).

## [2.0.2] - 2026-12-27
### Zero-Latency Bass-Preserving Karaoke Vocal Remover & Vocal Focus DSP
- **Real-Time Karaoke & Vocal Focus DSP (`public/js/vocal-isolator.js` + `audio-engine.js`)**: Upgraded the Web Audio Mid/Side processor with a parallel `165 Hz` sub-bass preservation path + `2.2 kHz` vocal presence filter, adding instant `原唱 / 伴奏 K 歌 / 人声凸显` switching (`#vocalModePills`) so any stereo song transforms into a bass-punchy accompaniment track paired with word-by-word 3D karaoke lyrics!
- **Unit Tests**: Added `tests/vocal-isolator.test.mjs` verifying unity bypass, mid-band vocal attenuation with bass retention, and center vocal boost (**104 passing `node:test` tests across 39 suites**).

## [2.0.1] - 2026-12-27
### Harmonious 3-Stop Nebula Palette Designer & Instant Color-Theory Generator
- **Palette Studio (`public/js/palette-studio.js`)**: Added live 3-stop custom color pickers (`#customColA / B / C`) plus a 1-click color-theory harmony generator (`triadic / analogous / split_complementary / aurora_neon`) with dark-background luminance guarantee in both Player (`#btnRandomPalette`) and Website 2.0 (`#btnWebRandomPalette`).
- **Unit Tests**: Added `tests/palette-studio.test.mjs` verifying luminance readability across all 4 harmony modes and hex parsing (**102 passing `node:test` tests across 38 suites**).

## [2.0.0] - 2026-12-27
### Major Milestone Release: Dual-Monitor Companion Stage, 12 GPU Particle Universes & 100 Automated Tests
- **Dual-Monitor Companion Stage Window (`public/js/stage-sync-bridge.js`, `#btnOpenStageWindow`)**: Pop out a frameless secondary-screen 89K+ WebGL2 particle & floating lyric stage (`?stageOnly=1`) synced at 30Hz over `BroadcastChannel` (`aether_pulse_stage_v2`) with zero duplicate audio output.
- **12 GPU Particle Universes & Full Audio/Visual Studio**: Unifies Particle Lyric Chinese Contour Sculpting, 3D RGB Album Cover Point-Cloud (`9`), 64×32 Rolling 3D Acoustic Terrain (`0`), 4D Hypercube Tesseract (`Q`), Bioluminescent Space Jellyfish (`J`), Gravity-Well Breathing + GPU FBO Fluid Trails + Chromatic Prism Bloom, Interactive Pointer Gravity Singularity & 8-Point Starbursts, Real-Time BPM Mood Palette + Musical Section Auto-Choreographer, 4-Mode 3D Camera Rig, Spring 3D Lyrics, 5-Mode Algorithmic 3D/8D Spatial Audio, 4-Channel Zero-Asset Ambient Soundscapes, Pomodoro Focus Timer, Live Mic Visualizer, Smart Queue Ops, A-B Loop & `±0.25s` Lyric Calibrator, and Website 2.0 Local MP3/FLAC/LRC Drop + Offline PWA!
- **100 Automated Tests Milestone (`tests/stage-sync-bridge.test.mjs` + `tests/v2-ecosystem-e2e.test.mjs`)**: Reached **100 passing `node:test` tests across 37 suites**, enforcing full HarmonyOS NEXT parity, UI wiring, manifest alignment, compliance, and SHA-256 verification. Refreshed `website/assets/og-card.png` (`V2.0`) and `README.md`.

## [1.9.8] - 2026-12-27
### 12th GPU Particle Universe: Bioluminescent Space Jellyfish (深海星母)
- **Space Jellyfish Vertex Shader & Parametric Math (`public/js/jellyfish-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added the 12th WebGL2 GPU particle universe (`深海星母`, Hotkey `J` in Player & Formation `#8` in Website 2.0): ribbed translucent bell canopy with bass-driven systolic propulsion, 16 swaying bioluminescent tentacles with traveling sine waves, and drifting cosmic firefly plankton.
- **Full Ecosystem Integration**: Added `jellyfish` into `SCENE_PRESETS` / `AETHER1:` scene codes, `StageChoreographer` calm verse director, and `?` shortcut cheatsheet.
- **Unit Tests**: Added `tests/jellyfish-math.test.mjs` verifying dome geometry & 16 downward trailing tentacles (**92 passing `node:test` tests across 35 suites**).

## [1.9.7] - 2026-12-27
### 11th GPU Particle Universe: 4D Hypercube Tesseract Projection (量子魔方)
- **4D Tesseract Vertex Shader & Math (`public/js/hypercube-math.js` + `particle-engine.js` + `website/webgl-stage.js`)**: Added the 11th WebGL2 GPU particle universe (`量子魔方`, Hotkey `Q` in Player & Formation `#7` in Website 2.0): closed-form 32-edge 4D hypercube rotated simultaneously in the `XW` and `YZ` hyperplanes and stereographically projected into 3D space with audio-reactive spectrum swelling and an inner quantum core.
- **Full Ecosystem Integration**: Registered `tesseract` across `SCENE_PRESETS` / `AETHER1:` scene codes, `StageChoreographer` buildup choreography, and `?` shortcut cheatsheet.
- **Unit Tests**: Added `tests/hypercube-math.test.mjs` verifying all 32 unique 1-bit-flip 4D edges and bounded finite stereographic 4D->3D projection (**90 passing `node:test` tests across 34 suites**).

## [1.9.6] - 2026-12-27
### Pomodoro Focus / Study Timer with Crystal Chime & Live v1.9.0 SHA-256 Sync
- **Focus Pomodoro Engine (`public/js/focus-timer.js`)**: Added `15/3 冲刺 · 25/5 番茄 · 45/10 深度` study/focus timer right below the ambient soundscape mixer, with a zero-asset pure WebAudio liquid-glass crystal triad chime (`playFocusCrystalChime`) and particle burst on phase completion.
- **Live v1.9.0 Milestone Manifest Sync (`website/version.json`)**: Synced all 10 live SHA-256 digests and exact file sizes from the published full-platform `v1.9.0` Milestone Release.
- **Unit Tests**: Added `tests/focus-timer.test.mjs` verifying `MM:SS` formatting, phase transitions (`focus -> break -> focus`), and cycle counters (**88 passing `node:test` tests across 33 suites**).

## [1.9.5] - 2026-12-27
### Zero-Asset Procedural Ambient Soundscape Mixer (Rain / Cosmic Wind / Vinyl Crackle / Fireplace)
- **Procedural Ambient Soundscape Engine (`public/js/ambient-mixer.js` + `audio-engine.js`)**: Pure real-time WebAudio noise synthesis (`generatePinkNoiseSamples`, `generateBrownNoiseSamples`, `generateVinylCrackleSamples`) with **0 KB external audio assets**, letting users layer any combination of `窗外细雨 / 深空星风 / 黑胶底噪 / 壁炉微火` underneath music or solo for focus & sleep.
- **Unit Tests**: Added `tests/ambient-mixer.test.mjs` verifying pink vs. brown spectral smoothness tilt and vinyl impulse crackle sparsity (**86 passing `node:test` tests across 32 suites**).

## [1.9.4] - 2026-12-27
### Smart Queue Operations (Play Next, Reorder, Dedupe & Artist-Spread Smart Shuffle)
- **Intelligent Queue Engine (`public/js/queue-ops.js`)**:
  - **Play Next (`⏭` button)**: Insert any track from Search, Charts, Albums, or Playlists immediately after the currently playing song without clearing the queue or creating duplicates.
  - **Queue Reorder & Dedupe (`↑ / ↓` + `#btnDedupeQueue`)**: Move tracks up/down in `#pane-queue` and one-click remove duplicates while accurately preserving `currentIndex`.
  - **Artist-Spread Smart Shuffle (`#btnSmartShuffleQueue`)**: Pins the currently playing track at index 0 and distributes repeated artists evenly across the queue so the same artist rarely plays back-to-back.
- **Unit Tests**: Added `tests/queue-ops.test.mjs` (**84 passing `node:test` tests across 31 suites**).

## [1.9.3] - 2026-12-27
### On-Device Listening Insights Dashboard & Keyboard Shortcut Cheatsheet (Hotkey `?`)
- **Pure On-Device Listening Insights (`public/js/listening-stats.js`)**: Computes total plays, estimated listening minutes, favorite count, top 5 artists, and peak listening period (`深夜星河党 / 清晨微光党 / 午后律动党 / 黄昏沉浸党`) strictly from local play history with zero cloud tracking.
- **Interactive Keyboard Shortcut Cheatsheet (`#insightsModal`, Hotkey `?`)**: One-keystroke Liquid Glass overlay summarizing all 12 power-user controls (`Space`, `1–8`, `9`, `0`, `W/Esc`, `C`, `Z`, `I`, `T`, `[ / ]`, `←/→`, `?`).
- **Unit Tests**: Added `tests/listening-stats.test.mjs` covering local listening insight aggregation, top artist scoring, peak-hour classification, and empty-history safety (**81 passing `node:test` tests across 30 suites**).

## [1.9.2] - 2026-12-27
### A-B Section Loop Repeater & Per-Track Lyric Sync Offset Calibrator
- **A-B Section Loop (`public/js/playback-tools.js` `ABLoopController`)**: Added 3-step `A-B 循环` control (`#btnABLoop`) to loop any chorus, guitar solo, or lyric video segment seamlessly.
- **Per-Track Lyric Sync Offset Calibrator (`LyricOffsetManager`, Hotkeys `[` / `]`)**: Shift floating 3D lyrics & particle contour sculpting forward/backward in `±0.25s` increments (`-6s .. +6s`) with per-track local persistence—eliminating cross-platform lyric drift!
- **Unit Tests**: Added `tests/playback-tools.test.mjs` covering A-B loop state transitions, minimum span enforcement, and per-track lyric offset quantization/persistence (**79 passing `node:test` tests across 29 suites**).

## [1.9.1] - 2026-12-27
### Custom Named 5-Band EQ Profiles, Interactive Tap-Tempo BPM & Website Fullscreen Cinema Mode
- **Custom Named EQ Curve Manager (`public/js/eq-profiles.js`)**: Users can now save up to 8 named 5-band EQ profiles (`保存当前曲线`), recall them in one click, or delete profiles cleanly.
- **Interactive Tap-Tempo BPM Tracker (Hotkey `T` / `#btnTapTempo`)**: Tap along with any song or live performance to compute an outlier-trimmed BPM (`50–210 BPM`) while firing synced beat bursts.
- **Website 2.0 Fullscreen Cinema Visualizer Mode (`#btnWebCinema` / Hotkey `F` & `Esc`)**: Hides website chrome into a full-bleed 89K+ WebGL2 particle + 3D Floating Karaoke Lyrics showcase with a single translucent exit pill.
- **Unit Tests**: Added `tests/eq-profiles.test.mjs` covering gain clamping, custom profile upsert/dedupe/cap/delete, and Tap-Tempo BPM accuracy & gap reset (**77 passing `node:test` tests across 28 suites**).

## [1.9.0] - 2026-12-27
### Milestone Release: 8D Binaural Spatial Orbit, Harmonic Reflection Ribbon & Full Ecosystem Polish
- **8D Spatial Orbit Audio Mode (`public/js/spatial-audio.js` + `audio-engine.js`)**: Added `8D 环绕` (`orbit_8d`) spatial audio mode with smooth sinusoidal stereo head-orbit panning (`StereoPannerNode` + `computeOrbitPanAngle`) layered into the algorithmic Nebula Hall diffuse reverb tail, integrated into `#spatialModePills` and `AETHER1:` scene codes.
- **Harmonic Liquid Reflection Ribbon & Crest Pearls (`public/js/kinetic-overlay.js`)**: Enhanced the liquid spectrum horizon with a subtle inverted glass reflection ribbon and luminous peak crest starlight beads.
- **Milestone Ecosystem Refresh**: Updated `README.md`, regenerated `website/assets/og-card.png` (`V1.9`), added `website/sw.js` automatic cache-version bumping into `scripts/bump-version.mjs`, and expanded `spatial-audio.test.mjs` (**74 passing `node:test` tests across 27 suites**).

## [1.8.8] - 2026-12-27
### Real-Time Musical Section Auto-Choreographer & Live v1.8.3 Manifest Sync
- **Musical Section Auto-Choreographer (`public/js/stage-choreographer.js`)**: Upgraded `#chkAutoCruise` into `智能导播`, analyzing short-term (~1.2s) vs. long-term (~9s) energy envelopes and snare roll density to detect `calm / buildup / drop` sections with 7.5s anti-thrash cooldown—automatically matching particle formations (`quantum/sakura` -> `portal/blackhole` -> `supernova/terrain/phoenix`), 3D camera choreography (`drift` -> `orbit` -> `beat_snap`), and chorus-drop panoramic shockwaves!
- **Live Verified Release Manifest Sync**: Updated `website/version.json` with all 10 live SHA-256 digests and exact sizes from `v1.8.3`.
- **Unit Tests**: Added `tests/stage-choreographer.test.mjs` covering calm->drop detection, cooldown anti-thrash, and snare buildup orchestration (74 passing `node:test` tests across 27 suites).

## [1.8.7] - 2026-12-27
### Live Microphone / Line-In Particle Stage & Website 2.0 Installable Offline PWA
- **Zero-Feedback Live Microphone Visualizer (`public/js/live-mic-input.js` + `audio-engine.js` + `website/audio-synth.js`)**: Added 1-click `麦克风声场` live input mode in both Player (`#btnMicStage`) and Website 2.0 (`#btnWebMic`), feeding live voice, instruments, or room speakers strictly into `AnalyserNode` (never to output speakers -> zero howl) with a silence noise gate and kick/snare onset detection.
- **Website 2.0 Installable PWA & Keyboard Performance Controls (`website/manifest.webmanifest` + `website/sw.js`)**: Website 2.0 can now be installed as a standalone offline app (`Space` play/pause, `1–6` switch formations, `M` mute, `R` toggle 3D Spatial Reverb) so local MP3/FLAC visualization works even offline.
- **Unit Tests**: Added `tests/live-mic-input.test.mjs` covering noise-gate silence suppression, kick-transient onset detection, and PWA manifest/SW integrity (72 passing `node:test` tests across 26 suites).

## [1.8.6] - 2026-12-27
### Spring-Damped Kinetic 3D Lyric Physics & Shareable Visual/Audio Scene Presets
- **Spring-Damped 3D Lyric Scrolling (`public/js/lyrics-engine.js` `stepLyricSpring`)**: Replaced abrupt per-line vertical jumps with an underdamped spring integrator + beat-reactive Z-depth push so active 3D lyrics glide organically like Apple Music iOS 26 while snapping cleanly on large seek jumps.
- **One-Click Studio Scene Presets & Shareable `AETHER1:` Scene Codes (`public/js/scene-presets.js`)**: Added 5 curated full-atmosphere presets (`深空影院 / 赛博山脉 / 封面画廊 / 琉璃花禅 / 极简省电`) configuring particle formation, color theme, 3D camera rig, 3D spatial reverb, liquid glass material, trails, and prism bloom in one click, plus `复制码 / 导入` shareable `AETHER1:` Base64URL scene codes.
- **Unit Tests**: Added `tests/scene-presets.test.mjs` testing spring convergence, seek-jump snap, preset sanitization, and `AETHER1:` code round-trip validation (69 passing `node:test` tests across 25 suites).

## [1.8.5] - 2026-12-27
### Website 2.0 Drop-Your-Own-Song Local Audio Visualizer & Verified Live SHA-256 Sync
- **Zero-Upload Local Audio + LRC + Cover Drop Hub (`website/local-audio-helper.js` + `website/audio-synth.js`)**: Visitors can now click `导入本地歌曲试玩` or drag-and-drop any local `.mp3 / .flac / .wav / .ogg / .m4a` (optionally paired with `.lrc` lyrics and cover artwork!) directly onto Website 2.0 to drive all 89,000+ GPU particles, spectral-flux kick bursts, 3D Acoustic Wave Terrain, 3D Nebula Hall Spatial Reverb, Particle Lyric Contour Sculpting, and 10s 9:16 Live Video Recording completely locally with zero server upload.
- **Live Verified Release Manifest Sync (`website/version.json`)**: Synced all 10 live SHA-256 digests and exact byte sizes from the published full-platform `v1.8.1` release assets.
- **Unit Tests**: Added `tests/web-local-audio.test.mjs` covering file classification, filename artist/title parsing, and multi-timestamp/bilingual LRC parsing (66 passing `node:test` tests across 24 suites).

## [1.8.4] - 2026-12-27
### Beat-Reactive Chromatic Prism Bloom Post-FX & Live Telemetry HUD
- **Chromatic Prism Dispersion & Optical Bloom (`public/js/prism-postfx.js` + WebGL2 FBO Composite)**: Upgraded the WebGL2 Ping-Pong FBO screen composite pass in both Player (`#chkPrismBloom`) and Website 2.0 with soft-knee beat-reactive radial chromatic glass dispersion (`<= 0.0072` UV, zero strobe) and a 4-tap silky starlight bloom kernel.
- **Live Render Telemetry HUD (Hotkey `I` / `#chkTelemetryHud`)**: Added an optional compact glass HUD displaying real-time `FPS | GPU 粒子数 | BPM · 情绪 | 形态 | 运镜 | 声场 | 棱镜辉光` metrics.
- **Unit Tests**: Added `tests/prism-postfx.test.mjs` verifying bounded soft-knee post-FX curves and HUD formatting (63 passing `node:test` tests across 23 suites).

## [1.8.3] - 2026-12-27
### Algorithmic 3D Spatial Audio & Nebula Hall Reverb Engine
- **Zero-Asset 3D Spatial Audio Engine (`public/js/spatial-audio.js` + `public/js/audio-engine.js`)**: Synthesizes stereo-decorrelated early reflections + air-damped diffuse reverb impulse responses purely in math (`原声 / 贴耳人声 / 全景剧场 / 星云大厅`) paired with an energy-preserving Mid/Side stereo widener matrix (`computeMidSideGains`) and bit-exact transparent bypass in `off` mode.
- **Player & Website 2.0 Integration**: Added 4-mode `#spatialModePills` selector in Player `#fxRail` (persisted in `preferences.spatialMode`) and live `空间混响` toggle (`#btnWebSpatial`) in Website 2.0 Hero Dock.
- **Unit Tests**: Added `tests/spatial-audio.test.mjs` verifying preset progression, M/S constant-energy normalization, tail decay, and L/R stereo decorrelation (61 passing `node:test` tests across 22 suites).

## [1.8.2] - 2026-12-27
### Cinematic 3D Camera Rig Choreography & Custom Particle Message Sculpting
- **3D Camera Rig (`public/js/camera-rig.js` + WebGL2 `uCamRig`)**: Added 4 beat-synced damped camera choreography modes (`微风漂移 / 星轨环绕 / 电影推轨 / 鼓点切镜`) directly in Player `#fxRail`.
- **Custom Particle Starlight Typography**: Users in both the Player (`#customSculptInput`, great for Wallpaper Mode & live streaming!) and Website 2.0 (`#webCustomSculptInput`) can type any Chinese/English text and watch 89,000+ GPU particles sculpt their message in real time.
- **Unit Tests**: Added `tests/camera-rig.test.mjs` (58 passing `node:test` tests across 21 suites).

## [1.8.1] - 2026-12-27
### Website Custom Photo 3D Point-Cloud Upload, In-Browser 9:16 Recorder & Website CI Guard
- **Custom Photo Upload / Drag-and-Drop 3D Point Cloud (`website/main.js`)**: Visitors can upload or drop any local image straight onto the website to reconstruct it as an 89K+ true-color 3D RGB particle cloud and automatically extract its 3-color palette across the entire site.
- **Zero-Install In-Browser 9:16 Lyric Video Recorder (`website/audio-synth.js` + `website/main.js`)**: Added `getRecordableAudioStream()` on the WebAudio synthesizer and a 10-second live 9:16 WebM/MP4 recorder directly in Website 2.0.
- **Website Integrity CI Suite (`tests/website-integrity.test.mjs`)**: Automated CI verification for every DOM ID binding, local asset link, OG card (`V1.8`), JSON-LD metadata, and `version.json` SHA-256 format (56 passing `node:test` tests).

## [1.8.0] - 2026-12-27
### Visual Studio v2, Multi-Aspect Video Templates, Wallpaper Clock & Share Card Themes
- **Lyric Video Exporter v2 (`public/js/visual-studio.js`)**: Added multi-aspect ratio support (`9:16` 竖屏 / `1:1` 方形 / `16:9` 横屏 MV via `resolveVideoDimensions`) and 3 live visual templates (`液态极光 / 旋转黑胶 / 极简电影宽银幕`) while keeping every exported clip strictly under `< 50 MB`.
- **Share Card PNG v2**: Added 3 editorial card styles (`液态极光 / 暗夜黑胶 / 暖金信笺`) + optional live BPM/Mood header stamp (`124 BPM · 燃情高能`) and brought 1-click `1080×1520` Liquid Glass Share Card PNG export directly to Website 2.0.
- **Wallpaper Mode v2**: Added Apple lock-screen inspired translucent floating clock & date overlay (`#wallpaperClock`, toggled via `时钟` button or hotkey `C` in wallpaper mode) alongside instant preset switching (`1`–`9`, `0`).
- **Cumulative v1.7.1–v1.8.0 Particle Universe Suite**: Combines GPU Lyric Chinese Contour Sculpting, Album Cover 3D RGB Point-Cloud Reconstruction, Rolling 3D Acoustic Wave Terrain, Gravity-Well Beat Breathing + WebGL2 FBO Fluid Trails + 3-Tier Depth Layering, Interactive Pointer Gravity Vortex / Singularity Charge / 8-Point Starburst, and Real-Time BPM/Tonal Mood Auto-Palette — backed by **54 passing `node:test` tests (19 suites)**.

## [1.7.6] - 2026-12-27
### Emotion Auto-Palette by Real-Time BPM & Tonal Mode (情绪配色按 BPM/调性)
- **Onset BPM & Spectral Mode Engine (`public/js/mood-palette.js`)**: Added octave-folded inter-onset interval kernel voting BPM detector (`estimateBpmFromOnsets`, 62–178 BPM) and FFT spectral centroid / major-vs-minor brightness analyzer (`estimateSpectralMode`), mapping live music into 6 emotional Liquid Glass palettes (`燃情高能 / 赛博暗涌 / 明媚暖阳 / 忧郁深海 / 治愈空灵 / 律动霓虹`) with smooth 2.2s hysteresis.
- **Player & Website 2.0 Integration**: Added `情绪` swatch + real-time BPM/Mood badge (`#moodLiveBadge`) in Player `#themeSwatches`, and live `情绪配色` toggle in Website 2.0 Hero Dock.
- **Unit Tests**: Added `tests/mood-palette.test.mjs` (53 passing `node:test` tests).

## [1.7.5] - 2026-12-27
### Interactive Pointer Gravity Vortex, Hold-to-Charge Singularity & Click Starburst
- **Pointer Gravity Physics (`public/js/pointer-gravity.js`)**: Unified velocity-aware tangential gravity vortex, hover dwell orbital ring (>300ms stillness locks surrounding particles into a rotating ring), and hold-to-charge singularity collapse that unleashes an amplified supernova explosion on release across both Player and Website 2.0.
- **Prismatic 8-Point Starburst Flares (`public/js/kinetic-overlay.js`)**: Every stage click or singularity release fires an 8-point prismatic diamond starburst flare + refractive shockwave ring + stardust pearls.
- **Unit Tests**: Added `tests/pointer-gravity.test.mjs` (49 passing `node:test` tests).

## [1.7.4] - 2026-12-27
### Gravity-Well Beat Breathing, GPU Fluid Motion Trails & 3-Tier Depth Layering
- **Gravity-Well Beat Breather (`public/js/gravity-well.js`)**: Added second-order damped harmonic oscillator physics driving smooth sub-bass gravitational inhale pull, elastic kick-drum recoil, and angular momentum swirl with zero harsh strobe.
- **WebGL2 Ping-Pong FBO Fluid Trails**: Implemented screen-matched dual `RGBA8` framebuffer trail persistence passes (`TRAIL_DECAY_FRAG` with automatic fallback on low-GPU/mobile modes) in both Player (`#chkFluidTrails`) and Website 2.0 so swirling particles paint velvety silk trails over the cosmic nebula.
- **3-Tier Volumetric Depth Layering**: Added distance-stratified foreground soft-aperture bokeh lens discs with amplified parallax, crisp mid-ground starlight cores, and distant parallax cosmic dust.
- **Unit Tests**: Added `tests/gravity-well.test.mjs` (47 passing `node:test` tests).

## [1.7.3] - 2026-12-27
### 3D Acoustic Wave Terrain Formation (声波地形形态)
- **Rolling Spectrogram Topography (`public/js/terrain-history.js` + WebGL2 `R8` Texture)**: Added `AcousticTerrainHistory` maintaining a `64×32` symmetric spectrogram elevation ring buffer uploaded at ~28Hz to WebGL2 `uTerrainTex` (`gl.R8`), sculpting a perspective 3D synthwave mountain range with glowing elevation contour lines driven directly by live bass, vocals, and treble.
- **New `声波地形` Preset (Hotkey `0`)**: Available in both Player `#presetPills` and Website 2.0 Hero Stage & Cruise Rail.
- **Unit Tests**: Added `tests/terrain-history.test.mjs` (45 passing `node:test` tests).

## [1.7.2] - 2026-12-27
### Album Cover 3D RGB Point-Cloud Reconstruction (封面点阵重构)
- **3D Luminance-Relief RGB Point Cloud (`public/js/particle-morph-sampler.js` + `public/js/particle-engine.js`)**: Added `sampleImagePointCloud` / `sampleImageElementToPointCloud` and dedicated WebGL2 vertex buffers (`aCloudPos` + `aCloudColor`, locations 3 & 4) that reconstruct the active album artwork into a glowing 3D bas-relief point cloud where bright highlights extrude forward along Z and pulse with real-time FFT spectrum & drum beats.
- **New `封面点阵` Preset (Hotkey `9`)**: Available in both Player `#presetPills` (auto-rebuilt on every track cover change with CORS-safe fallback) and Website 2.0 Hero Stage & Cruise Rail (clicking any of the 5 covers instantaneously rebuilds the 89K+ true-color 3D cover cloud).
- **Unit Tests**: Added `tests/cover-pointcloud.test.mjs` verifying luminance Z-relief extrusion, true RGB channel fidelity, and empty-buffer safety (43 passing `node:test` tests).

## [1.7.1] - 2026-12-27
### Particle Lyric Chinese Contour Sculpting (粒子歌词成形)
- **GPU Lyric Contour Sculpting (`public/js/particle-morph-sampler.js` + `public/js/particle-engine.js`)**: Added deterministic golden-ratio glyph pixel-mask sampling (`sampleMaskPoints`, `sampleLyricTextToBuffer`) and a dedicated WebGL2 morph target attribute (`aMorphTarget`) so 32–34% of live starlight particles smoothly gather into the crisp Chinese/Latin contour of the active lyric line (`0.0–0.22`), shimmer with kick beats during hold (`0.22–0.80`), and burst outward into cosmic stardust (`0.80–1.00`) right before forming the next line.
- **Player & Website 2.0 Integration**: Added `词形` live toggle (`#chkLyricSculpt` in Player `#fxRail` and `#btnToggleLyricSculpt` in Website 2.0 Hero Stage) synced in real time with active karaoke line progress.
- **Unit Tests**: Added `tests/particle-morph-sampler.test.mjs` (41 total passing `node:test` tests).

## [1.7.0] - 2026-12-26
### Visual Productization, Local Daily FM & Standardized Playlist I/O
- **9:16 Vertical Lyric Video Exporter (`public/js/visual-studio.js`) (P0)**: Real-time compositor combining WebGL2 particles, recessed dynamic album cover, synced 3D karaoke floating lyrics (`LyricsEngine.getActiveSnapshot`), and live WebAudio stream (`AudioEngine.getRecordableAudioStream`) into shareable 15–30s vertical `720×1280` / `1080×1920` MP4/WebM videos (`< 50 MB`, `< 100 ms` lyric sync, toggleable watermark).
- **One-Click Wallpaper / Screensaver Mode (P0)**: Instant `< 1s` fullscreen particle + floating lyrics wallpaper mode via topbar button, `W` / `Esc` hotkey, or Electron system tray toggle; includes automatic low-power FPS throttling (`30fps` / `24fps`), `powerSaveBlocker`, and `powerMonitor` suspend/lock-screen pause & resume resilience.
- **Apple Liquid Glass Share Card PNG (P0)**: Generates `1080×1520` editorial lyric poster cards with dynamic palette gradient, album cover, editable lyric quote, and scannable official Release QR code across all 3 paths: live preview generation, PNG download, and native clipboard copy (`clipboard.writeImage` on desktop + Web `ClipboardItem`).
- **Local-First Daily Recommendations & Private FM (`server/local-recommend.mjs`) (P1)**: Pure on-device listening taste scoring from local history, favorites, custom playlists, and local library (zero account / zero cloud telemetry) with one-click Private FM queue launch.
- **Standardized M3U / M3U8 & Portable JSON Playlist Import/Export (`public/js/playlist-io.js`) (P1)**: Bidirectional conversion supporting external VLC/Foobar `.m3u/.m3u8` playlists (UTF-8 BOM safe) and credential-free `aether-pulse-playlist-v1` JSON.
- **Opt-In Sanitized Crash Diagnostics (`public/js/crash-diagnostics.js`) (P1)**: Strictly OFF by default with zero background telemetry; when explicitly enabled by the user, captures sanitized local runtime errors (redacting OS home paths and tokens) and builds a pre-filled GitHub Issue URL only on user click.
- **README Hero Demo GIF & Expanded Test Suite**: Added animated 9:16 preview GIF (`docs/preview-lyric-video.gif`) to `README.md` hero and expanded `node:test` coverage from 25 to **38 tests (13 suites)**.

## [1.6.0] - 2026-12-25
### Release Signing Hardening, LAN Sync Defense & Offline Audio Cache
- **Android Release Signing Hardening (P0)**: Removed hardcoded fallback passwords and throwaway `keytool -genkeypair` auto-signing from `.github/workflows/release.yml` and `android/app/build.gradle`; added fail-fast `scripts/verify-android-signing-env.mjs` that exits non-zero and names every missing GitHub Secret. Provisioned persistent PKCS12 release signing keystore with offline local backup.
- **LAN Sync 4-Layer Security Hardening (P0)**:
  - Upgraded ephemeral session token entropy from 6 bytes to **16 bytes (128-bit / 32-hex)** across server and all native mobile proxies.
  - Removed wildcard `Access-Control-Allow-Origin: *` CORS headers from the LAN sync HTTP server.
  - Added mandatory **Desktop Confirmation Modal** (`#lanConfirmModal`) displaying source IP + playlist/favorite/history counts before merging any incoming POST push.
  - Added per-IP consecutive `403` rate limiting (**10 consecutive 403s -> IP banned for remainder of session**) and explicit trusted-Wi-Fi security notices in UI & mobile helper HTML.
- **Cross-Platform Offline Audio Cache (P1)**: Added desktop filesystem LRU cache (`server/offline-cache.mjs`) with HTTP 206 Range streaming, offline cover/lyric serving, and mobile IndexedDB Blob cache (`public/js/offline-cache-client.js`), plus unified `我的 → 离线缓存` management view (auto-cache toggle, adjustable `128 MB ~ 4 GB` cap, usage progress bar, offline playback, single delete & clear all).
- **Binary Tag Parser Fuzz Hardening & Expanded Tests (P2)**: Hardened `server/local-library.mjs` MP3/FLAC/MP4/WAV parsers with recursion depth, atom size, and iteration limits; expanded `node:test` test suite from 20 to **25 tests** (`release-signing.test.mjs`, `offline-cache.test.mjs`, `local-library-fuzz.test.mjs`, updated `lan-sync.test.mjs`). Closed empty issue `#2` and added bug-report checklist to `README.md`.

## [1.5.0] - 2026-12-24
### Local Music Library, Ephemeral LAN QR Sync & Linux AppImage
- **Desktop Local Music Library (`server/local-library.mjs`)**: Added recursive local folder scanning (`我的 → 本地曲库`) with zero-dependency pure-Node ID3v2/ID3v1 (MP3), STREAMINFO/Vorbis/PICTURE (FLAC), MP4/M4A atoms, and WAV duration/embedded-cover parsing, automatic sibling `.lrc` lyric loading, HTTP 206 Range audio streaming, All/Artist/Album/Folder filtering, and seamless mixing with online queues, favorites, and custom playlists.
- **Cross-Device Ephemeral LAN QR Bidirectional Sync (`server/lan-sync.mjs`)**: Added a 5-minute TTL random-token LAN HTTP channel and QR modal so PC and Phone on the same Wi-Fi can pull/push-merge custom playlists, favorites, play history, and preferences with zero cloud server and strictly zero account credentials. Extended Android (`LocalMediaProxy.java`), iOS (`AppDelegate.swift`), and HarmonyOS (`Index.ets`) native HTTP bridges strictly for RFC1918 `/sync/<token>` paths.
- **Linux x64 AppImage Support**: Added `build.linux` (`AppImage`) configuration, `build-linux` CI job in `release.yml`, Linux Secret Service credential encryption & graceful tray fallback in `electron/main.mjs`, and ELF AppImage verification/update flow in `electron/updater.mjs` & `server/updater-core.mjs`.
- **Compliance Cleanup, Platform Tiering & Deepened Tests**: Removed remaining promotional runtime strings across web/mobile/widget sources with an automated regression test; formalized Tier-1 (Windows x64 + Android/HarmonyOS 2–4 APK) vs. Community Experimental (Linux AppImage, iOS IPA, macOS, HarmonyOS NEXT) support; expanded `node:test` suite from 12 to 20 tests (`local-library.test.mjs`, `lan-sync.test.mjs`, `providers-parse.test.mjs`).

## [1.4.0] - 2026-12-23
### Security & Engineering Foundation
- **SHA-256 Update Verification**: Release pipeline now generates `SHA256SUMS.txt` and embeds SHA-256 digests into `version.json`; both Desktop (`electron/updater.mjs`) and Android/HarmonyOS (`MainActivity.java`) verify cryptographic SHA-256 hashes before installing and automatically reject & fail over if any mirror serves a corrupted/tampered binary.
- **OS-Level Credential Encryption**: Desktop Electron now encrypts stored platform cookies/tokens via `safeStorage` (Windows DPAPI / macOS Keychain) with automatic seamless migration from legacy plaintext `session.json`; server files are restricted to `0600`. Added dedicated 「清除全部登录态」 control preserving playlists, favorites, and history.
- **Automated Test Suite & Push/PR CI**: Added `node:test` unit suites (`tests/lyrics-engine.test.mjs`, `tests/updater-core.test.mjs`, `tests/store.test.mjs`), full JS/MJS/CJS syntax checker (`npm run check`), and `.github/workflows/ci.yml`.
- **Docs & Repo Hygiene**: Realigned `README.md` to `v1.4.0`, clarified Tier-1 vs. Experimental platform support, documented Wallpaper Engine bridge & unsigned open-source notes, added `CHANGELOG.md` and GitHub Issue Templates.

### Native Background Playback & Core Player Features
- **Android / HarmonyOS Native Foreground Media Service (`MediaPlaybackService.java`)**: Implemented `FOREGROUND_SERVICE_MEDIA_PLAYBACK` + `MediaSessionCompat` + `NotificationCompat.MediaStyle` lock-screen/notification-shade/Bluetooth/car-stereo controls, `AudioFocus` pause/ducking, headphone-unplug detection (`BECOMING_NOISY`), and playback-scoped `PARTIAL_WAKE_LOCK` to prevent background audio stops on HarmonyOS/Android.
- **Audio Enhancement Suite**: Added 5-band parametric Equalizer (`60Hz / 230Hz / 910Hz / 3.6kHz / 14kHz`) with 5 presets (`原声 / 流行 / 低音 / 人声 / 古典`), Playback Speed (`0.75x ~ 2.0x`), Smooth Crossfade/Fade-In (`0 / 1.5 / 3 / 5s`), Cross-Source Loudness Normalization (`DynamicsCompressorNode`), and Sleep Timer (`15 / 30 / 45 / 60m / 本曲播完`) with smooth fade-out.
- **Performance Tiers**: Added selectable `自动 / 奇观 / 均衡 / 省电` GPU rendering tiers with `prefers-reduced-motion` support and unified background render pause.
- **Favorites, Play History & Safe JSON Backup**: Added one-tap Heart favorites（「我喜欢的音乐」）, automatic 200-track play history, and one-click JSON export/import merge (strictly excluding all platform cookies/tokens).

## [1.3.3] - 2026-12-18
- Hardened HarmonyOS / Android against WebView renderer OOM/GPU crashes (`WebViewListener.onRenderProcessGone`, adaptive mobile GPU budget, background render pause, zero-OOM widget bitmap downsampling, bounded local proxy thread pool, `largeHeap`).
- Fixed Android/HarmonyOS in-app APK updater with 8-hop manual redirect following, Chrome mobile User-Agent, refreshed China mirrors (`gh-proxy.org` / `ghproxy.net`), expanded `FileProvider` paths, and one-tap system browser download fallback.

## [1.3.2] - 2026-12-18
- Native iOS Swift upgrade: `MPNowPlayingInfoCenter` & `MPRemoteCommandCenter` lock-screen/Dynamic Island/AirPods/CarPlay controls, iOS 16+ hardware landscape immersive rotation + auto-hidden Home indicator, 1.5 MB chunked HTTP 206 streaming proxy, and Apple Taptic Engine feedback.

## [1.3.1] - 2026-12-16
- Eliminated Android white ActionBar via pure-dark `NoActionBar` + `WindowInsetsCompat`, redesigned mobile portrait layout, added Landscape Immersive Cinema Mode, and added Android/HarmonyOS `4×2` Liquid Glass Home-Screen Widget.

## [1.3.0] - 2026-12-16
- Integrated open lossless audio libraries (Kuwo public catalog + Audius open network) alongside cross-platform intelligent track matching and multi-mirror in-app auto-updater.

## [1.2.0] - 2026-12-16
- Added custom playlist CRUD & queue save, full-album browser & playback, and tri-platform playlist discovery/search/import.

## [1.1.0] - 2026-12-16
- Built standalone zero-server direct-internet mobile engine and native loopback streaming proxies for Android, iOS, and HarmonyOS.

## [1.0.0] - 2026-12-14
- Initial release featuring Apple Liquid Glass UI, 89K+ WebGL2 particle universes, embedded dynamic album cover, 3D floating lyrics, tri-platform search/account linking, desktop floating lyrics, and full desktop/mobile wrappers.
