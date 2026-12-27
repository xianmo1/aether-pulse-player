import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseLrc } from '../public/js/lyrics-engine.js';
import { parseSimpleLrcForWeb } from '../website/local-audio-helper.js';
import {
  exportPlaylistToM3u,
  parseM3uPlaylist,
  exportPlaylistToJson,
  parsePortablePlaylistJson,
} from '../public/js/playlist-io.js';

describe('bilingual LRC [offset:] parser & Hi-Res playlist round-trip (v2.9.12)', () => {
  it('merges same-timestamp bilingual LRC lines into text + trans and honors [offset:±ms] tags', () => {
    const sample = [
      '[ti:Test Song]',
      '[offset:500]',
      '[00:10.50]Hello from the nebula',
      '[00:10.50]来自星云深处的问候',
      '[00:15.50]Second lyric line',
    ].join('\n');

    const parsed = parseLrc(sample);
    assert.equal(parsed.length, 2, 'Same-timestamp bilingual lines should merge into 1 entry, not 2');
    assert.equal(parsed[0].time, 10.0); // 10.50 - 0.50 offset
    assert.equal(parsed[0].text, 'Hello from the nebula');
    assert.equal(parsed[0].trans, '来自星云深处的问候');
    assert.equal(parsed[1].time, 15.0);

    const webParsed = parseSimpleLrcForWeb(sample);
    assert.equal(webParsed.length, 2);
    assert.equal(webParsed[0].t, 10.0);
    assert.equal(webParsed[0].text, 'Hello from the nebula');
    assert.equal(webParsed[0].sub, '来自星云深处的问候');
  });

  it('preserves KuGou & QQ Hi-Res metadata hashes and strips blob: covers across M3U8 & JSON round-trips', () => {
    const playlist = {
      name: '无损测试歌单',
      tracks: [
        {
          platform: 'kugou',
          id: 'KG_HASH',
          hash: 'KG_HASH',
          hash320: 'KG_320',
          sqHash: 'KG_FLAC_SQ',
          hiresHash: 'KG_HIRES_24',
          emixsongid: 'EMIX_01',
          title: '海阔天空',
          artist: 'Beyond',
          album: '乐与怒',
          cover: 'blob:http://localhost/should-strip',
          duration: 326,
        },
        {
          platform: 'qq',
          id: 'QQ_MID',
          songId: '9988',
          mediaMid: 'QQ_MEDIA_MID',
          albumId: 'ALB_01',
          title: '七里香',
          artist: '周杰伦',
          cover: 'https://y.gtimg.cn/test.jpg',
          duration: 299,
        },
      ],
    };

    const m3u = exportPlaylistToM3u(playlist);
    const fromM3u = parseM3uPlaylist(m3u);
    assert.equal(fromM3u.tracks.length, 2);
    assert.equal(fromM3u.tracks[0].sqHash, 'KG_FLAC_SQ');
    assert.equal(fromM3u.tracks[0].hiresHash, 'KG_HIRES_24');
    assert.equal(fromM3u.tracks[0].emixsongid, 'EMIX_01');
    assert.equal(fromM3u.tracks[0].cover, '');
    assert.equal(fromM3u.tracks[1].mediaMid, 'QQ_MEDIA_MID');
    assert.equal(fromM3u.tracks[1].songId, '9988');
    assert.equal(fromM3u.tracks[1].cover, 'https://y.gtimg.cn/test.jpg');

    const exportedJson = exportPlaylistToJson(playlist);
    const fromJson = parsePortablePlaylistJson(JSON.stringify(exportedJson));
    assert.equal(fromJson.tracks[0].sqHash, 'KG_FLAC_SQ');
    assert.equal(fromJson.tracks[0].hiresHash, 'KG_HIRES_24');
    assert.equal(fromJson.tracks[0].cover, '');
    assert.equal(fromJson.tracks[1].mediaMid, 'QQ_MEDIA_MID');
  });
});
