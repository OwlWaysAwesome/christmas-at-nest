// Capture deterministic 60 Hz frames in Chrome. Requires FFmpeg on the path.
const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const url = new URL(process.argv[2] || 'http://127.0.0.1:4189/');
url.searchParams.set('hud', '0');
const fps = 60;
const moves = new Map([
  [12, ['press', 'e']],
  [112, ['down', 'a']],
  [137, ['down', 'w']],
  [222, ['up', 'w']],
  [231, ['up', 'a']],
  [244, ['press', 'e']],
  [339, ['down', 'd']],
  [349, ['down', 's']],
  [360, ['down', 'Shift']],
  [387, ['press', 'Space']],
  [409, ['up', 's']],
  [418, ['up', 'Shift']],
  [439, ['up', 'd']],
  [453, ['press', 'e']],
]);
(async () => {
  const b = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--ignore-gpu-blocklist'],
  });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  try {
    await p.goto(url.href);
    await p.waitForFunction(() => window.__worldTaste);
    await p.evaluate(() => window.__worldTaste.ready);
    await p.evaluate(() => window.__stageblock.renderFrame(0));
    const encoder = spawn(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-f',
        'image2pipe',
        '-framerate',
        String(fps),
        '-vcodec',
        'mjpeg',
        '-i',
        '-',
        '-an',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-crf',
        '17',
        '-preset',
        'fast',
        '-movflags',
        '+faststart',
        'Christmas at Nest.mp4',
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    );
    const end = once(encoder, 'close');
    try {
      for (let i = 0; i < 9 * fps; i++) {
        if (moves.has(i)) {
          const [action, key] = moves.get(i);
          await p.keyboard[action](key);
        }
        const data = await p.evaluate((t) => {
          window.__stageblock.renderFrame(t);
          return document.querySelector('canvas').toDataURL('image/jpeg', 0.957).split(',')[1];
        }, i / fps);
        const bytes = Buffer.from(data, 'base64');
        if (i === 35) fs.writeFileSync('Christmas at Nest.jpg', bytes);
        if (i % 60 === 0) console.log('frame', i, 'bytes', bytes.length);
        if (!encoder.stdin.write(bytes)) await once(encoder.stdin, 'drain');
      }
    } finally {
      encoder.stdin.end();
    }
    const [status] = await end;
    if (status !== 0) throw Error('Video encoding failed');
  } finally {
    await b.close();
  }
})();
