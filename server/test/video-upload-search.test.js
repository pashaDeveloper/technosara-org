const test = require('node:test');
const assert = require('node:assert/strict');

test('upload search keeps direct and supported Steam HLS with screenshot fallback', async t => {
  const steam = require('../services/steamDlc.service');
  const { read } = require('../services/gameVideoSources.service');
  const poster = 'https://example.com/shot.jpg';
  t.mock.method(steam, 'details', async () => ({ type: 'game', screenshots: [{ path_full: poster }], movies: [
    { name: 'Trailer', hls_h264: 'https://example.com/test.m3u8' },
    { name: 'Trailer', mp4: { max: 'https://example.com/test.mp4' } },
    { name: 'Trailer', hls_h264: 'https://video.fastly.steamstatic.com/store_trailers/123/456/abc/1/hls_264_master.m3u8' },
  ] }));
  const rows = await read({ title: 'Game', selected_store: 'steam', kind: 'trailer', uploadOnly: true,
    store_urls: ['https://store.steampowered.com/app/123/'] });
  assert.deepEqual(rows.map(row => [row.direct, row.steamStream, row.thumbnail]), [[true,false,poster],[false,true,poster]]);
});

test('poster skips a black intro', async () => {
  const { path } = require('@ffmpeg-installer/ffmpeg');
  const input = require('node:child_process').execFileSync(path, ['-v','error','-f','lavfi','-i',
    'color=black:s=320x180:d=2,drawbox=color=orange:t=fill:enable=gte(t\\,1)', '-c:v','libvpx','-f','webm','pipe:1'], { windowsHide: true });
  const { preview } = await require('../utils/prepareUploadVideo')(input, { maxDimension: 320, videoQuality: 80 });
  const stats = await require('sharp')(preview).stats();
  assert.ok(stats.channels[0].mean > 180);
});
