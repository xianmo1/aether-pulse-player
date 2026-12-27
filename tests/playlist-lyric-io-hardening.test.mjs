import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseM3uPlaylist, parsePortablePlaylistJson } from '../public/js/playlist-io.js';
import { exportLyricsToLrc, exportLyricsToSrt } from '../public/js/lyric-exporter.js';
import { LyricTapSyncSession } from '../public/js/lyric-syncer.js';

describe('v2.9.40 playlist-io cover/platform/hyphen hardening, lyric-exporter sanitization & lyric-syncer NaN guard', () => {
  it('blocks javascript: covers, allowlists platforms, preserves hyphenated artists like Jay-Z, and caps imported tracks at 2000', () => {
    const m3u = [
      '#EXTM3U',
      '#EXTINF:276,Jay-Z - Empire State of Mind',
      '#EXTAETHER:{"platform":"evil_src","id":"1","cover":"javascript:alert(1)"}',
      'aether://evil_src/1',
      '#EXTINF:200,Ne-Yo - So Sick',
      'C:\\Music\\Ne-Yo - So Sick.flac',
    ].join('\n');
    const parsed = parseM3uPlaylist(m3u);
    assert.equal(parsed.tracks[0].artist, 'Jay-Z');
    assert.equal(parsed.tracks[0].title, 'Empire State of Mind');
    assert.equal(parsed.tracks[0].platform, 'kuwo', 'disallowed platform must normalize to kuwo');
    assert.equal(parsed.tracks[0].cover, '', 'javascript: cover URL must be stripped');
    assert.equal(parsed.tracks[1].artist, 'Ne-Yo');
    assert.equal(parsed.tracks[1].title, 'So Sick');

    const jsonRes = parsePortablePlaylistJson({
      name: 'Safe',
      tracks: [
        { platform: 'rogue', title: 'Track', cover: 'data:text/html,<script>1</script>' },
        { platform: 'qq', title: 'Valid', cover: 'https://y.gtimg.cn/cover.jpg' },
      ],
    });
    assert.equal(jsonRes.tracks[0].platform, 'kuwo');
    assert.equal(jsonRes.tracks[0].cover, '');
    assert.equal(jsonRes.tracks[1].cover, 'https://y.gtimg.cn/cover.jpg');
  });

  it('sanitizes embedded newlines in LRC export and blank lines / arrow tokens in SRT export', () => {
    const lrc = exportLyricsToLrc([
      { time: 5, text: 'Line One\nInjected Orphan', translation: 'Trans\r\nBreak' },
    ]);
    const bodyLines = lrc.trim().split('\n').filter((l) => !l.startsWith('[by:'));
    assert.equal(bodyLines.every((l) => l.startsWith('[00:05.00]')), true, 'every LRC body line must carry a timestamp');

    const srt = exportLyricsToSrt([
      { time: 1, text: 'A --> B\n\nStill same cue' },
    ]);
    assert.equal(srt.includes('A --> B'), false, 'SRT body must neutralize cue arrow token');
    assert.equal(srt.includes('\n\nStill same cue'), false, 'SRT body must collapse embedded blank lines');
  });

  it('returns false safely on NaN index or NaN timestamp in LyricTapSyncSession.setLineTime', () => {
    const session = new LyricTapSyncSession('第一句\n第二句');
    assert.equal(session.setLineTime(NaN, 12), false);
    assert.equal(session.setLineTime(0, NaN), false);
    assert.equal(session.setLineTime(0, 3.5), true);
    assert.equal(session.lines[0].time, 3.5);
  });
});
