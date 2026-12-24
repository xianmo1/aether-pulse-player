# Changelog

All notable changes to **Aether Pulse（星云律动）** are documented in this file.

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
