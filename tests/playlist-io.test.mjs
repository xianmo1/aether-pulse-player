import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYLIST_JSON_SCHEMA,
  exportPlaylistToM3u,
  parseM3uPlaylist,
  exportPlaylistToJson,
  parsePortablePlaylistJson,
} from '../public/js/playlist-io.js';

describe('playlist-io M3U/M3U8 & portable JSON round-trip conversion', () => {
  it('round-trips Aether Pulse M3U8 playlists preserving platform, id, album & duration', () => {
    const source = {
      name: '深夜星云电台',
      tracks: [
        {
          uid: 'netease:186016',
          platform: 'netease',
          id: '186016',
          title: '晴天',
          artist: '周杰伦',
          album: '叶惠美',
          cover: 'https://example.test/cover.jpg',
          duration: 269,
        },
        {
          uid: 'kuwo:7149583',
          platform: 'kuwo',
          id: '7149583',
          title: '阿刁',
          artist: '赵雷',
          album: '无法长大',
          duration: 374,
        },
      ],
    };

    const m3u = exportPlaylistToM3u(source);
    assert.ok(m3u.startsWith('#EXTM3U\n#PLAYLIST:深夜星云电台\n'));
    assert.ok(m3u.includes('#EXTAETHER:'));

    const parsed = parseM3uPlaylist(m3u);
    assert.equal(parsed.name, '深夜星云电台');
    assert.equal(parsed.tracks.length, 2);
    assert.equal(parsed.tracks[0].platform, 'netease');
    assert.equal(parsed.tracks[0].id, '186016');
    assert.equal(parsed.tracks[0].title, '晴天');
    assert.equal(parsed.tracks[0].artist, '周杰伦');
    assert.equal(parsed.tracks[0].album, '叶惠美');
    assert.equal(parsed.tracks[0].duration, 269);
    assert.equal(parsed.tracks[1].platform, 'kuwo');
    assert.equal(parsed.tracks[1].title, '阿刁');
  });

  it('parses standard external VLC/Foobar M3U8 files with UTF-8 BOM and no #EXTAETHER tags', () => {
    const externalM3u = [
      '\uFEFF#EXTM3U',
      '#EXTINF:245,陈奕迅 - 富士山下',
      'D:\\Music\\陈奕迅 - 富士山下.flac',
      'C:\\Audio\\林俊杰 - 修炼爱情.mp3',
    ].join('\r\n');

    const parsed = parseM3uPlaylist(externalM3u, '外部导入');
    assert.equal(parsed.name, '外部导入');
    assert.equal(parsed.tracks.length, 2);
    assert.equal(parsed.tracks[0].artist, '陈奕迅');
    assert.equal(parsed.tracks[0].title, '富士山下');
    assert.equal(parsed.tracks[0].duration, 245);
    assert.equal(parsed.tracks[1].artist, '林俊杰');
    assert.equal(parsed.tracks[1].title, '修炼爱情');
  });

  it('exports and imports portable JSON without embedding credentials', () => {
    const exported = exportPlaylistToJson({
      name: '通勤单曲循环',
      description: '无账号迁移测试',
      tracks: [
        { platform: 'qq', id: '00123', title: '稻香', artist: '周杰伦', duration: 223 },
      ],
    });
    assert.equal(exported.schema, PLAYLIST_JSON_SCHEMA);
    assert.equal(exported.credentialsIncluded, false);
    assert.equal(exported.tracks.length, 1);

    const parsed = parsePortablePlaylistJson(JSON.stringify(exported));
    assert.equal(parsed.name, '通勤单曲循环');
    assert.equal(parsed.tracks[0].title, '稻香');
    assert.equal(parsed.tracks[0].platform, 'qq');

    // Also supports raw track array or full backup structure
    const fromArray = parsePortablePlaylistJson([{ title: '夜曲', artist: '周杰伦' }], '数组歌单');
    assert.equal(fromArray.name, '数组歌单');
    assert.equal(fromArray.tracks.length, 1);
  });
});
