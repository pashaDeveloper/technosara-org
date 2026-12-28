const { execFile } = require('node:child_process');
const { mkdtemp, readFile, rmdir, unlink, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { promisify } = require('node:util');
const { path: ffmpeg } = require('@ffmpeg-installer/ffmpeg');

const run = promisify(execFile);

async function posterTime(base, output, options) {
  // Sample the encoded file so the final seek uses the same timeline.
  const { stdout } = await run(ffmpeg, [...base, '-i', output, '-vf',
    'fps=1,scale=96:54', '-frames:v', '45', '-pix_fmt', 'gray', '-f', 'rawvideo', 'pipe:1'],
  { ...options, encoding: 'buffer' });
  const size = 96 * 54;
  let best = -1, time = 0;
  for (let offset = 0; offset + size <= stdout.length; offset += size) {
    let sum = 0, squares = 0, midtones = 0;
    for (const pixel of stdout.subarray(offset, offset + size)) {
      sum += pixel;
      squares += pixel * pixel;
      if (pixel > 24 && pixel < 232) midtones++;
    }
    const contrast = Math.sqrt(squares / size - (sum / size) ** 2);
    const score = (contrast + 10) * midtones / size;
    if (score > best) {
      best = score;
      time = offset / size + 0.5;
    }
  }
  return time;
}

module.exports = async function prepareUploadVideo(buffer, settings) {
  const folder = await mkdtemp(join(tmpdir(), 'technosara-video-'));
  const input = join(folder, 'input');
  const output = join(folder, 'video.mp4');
  const frame = join(folder, 'frame.png');
  const options = { timeout: 180000, windowsHide: true };
  const base = ['-nostdin', '-loglevel', 'error', '-protocol_whitelist', 'file'];
  try {
    await writeFile(input, buffer);
    const max = settings.maxDimension;
    const crf = Math.round(40 - settings.videoQuality * 0.25);
    await run(ffmpeg, [...base, '-i', input, '-map', '0:v:0', '-map', '0:a:0?',
      '-vf', `scale=w='min(${max},iw)':h='min(${max},ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2`,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'fast', '-crf', String(crf),
      '-c:a', 'aac', '-movflags', '+faststart', output], options);
    const extract = async time => {
      await run(ffmpeg, [...base, '-y', '-ss', String(time), '-i', output, '-frames:v', '1', frame], options);
      return readFile(frame);
    };
    const time = await posterTime(base, output, options).catch(() => 0);
    const preview = time ? await extract(time).catch(() => extract(0)) : await extract(0);
    return { video: await readFile(output), preview };
  } catch {
    throw Object.assign(new Error('فشرده‌سازی ویدئو یا ساخت پیش‌نمایش ناموفق بود.'), { status: 422 });
  } finally {
    await Promise.allSettled([input, output, frame].map(file => unlink(file)));
    await rmdir(folder).catch(() => {});
  }
};
