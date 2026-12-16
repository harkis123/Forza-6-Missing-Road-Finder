// Run from the project root with playwright-core and a local Chromium browser.
const { chromium } = require('playwright-core');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');

const server = createServer(async (req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  const type = {'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json',
    '.png':'image/png','.ico':'image/x-icon'}[path.extname(name)];
  if (name !== path.basename(name) || !type) return res.writeHead(404).end();
  try {
    const data = await readFile(name);
    res.writeHead(200, {'Content-Type':type});
    res.end(data);
  } catch { res.writeHead(404).end(); }
});

async function run(browser, url) {
  const context = await browser.newContext({viewport:{width:1440,height:900}});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  page.setDefaultTimeout(7500);
  const click = id => page.locator('#' + id).click();
  const text = id => page.locator('#' + id).textContent();
  const ready = () => page.waitForFunction(() => document.getElementById('count').textContent !== '–');
  await page.goto(url + 'manifest.json');
  await page.evaluate(async () => {
    await caches.open('another-app');
    await caches.open('forza-mf-v2');
  });
  await page.goto(url);
  await ready();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(async () => !(await caches.has('forza-mf-v2')));
  assert.equal(await page.evaluate(() => caches.has('another-app')), true);
  console.log('Sample sections', await text('count'), await text('calibration'));
  const preview = async name => {
    if (process.env.PREVIEW_DIR) {
      await page.screenshot({path:path.join(process.env.PREVIEW_DIR, name + '.png'), fullPage:true});
    }
  };
  await preview('desktop');
  if (await text('count') !== '5') {
    console.log('Unexpected candidate bounds', await page.evaluate(async () => {
      const {scan} = await import('./scan.js');
      const map = document.querySelector('#original');
      const pixels = map.getContext('2d').getImageData(0,0,map.width,map.height).data;
      return scan(pixels,map.width,map.height,{auto:true,paint:'#bcff40',smart:true}).sections.slice(0,30);
    }));
  }
  assert.equal(await text('count'), '5');
  await click('next');
  assert.match(await text('selection'), /Section 1 of 5/);
  await click('prev');
  assert.match(await text('selection'), /Section 5 of 5/);
  await click('fit');
  await click('compare');
  assert.equal(await page.locator('#comparison').isVisible(), true);
  await page.locator('#split').fill('75');
  assert.match(await page.locator('#result').evaluate(el => el.style.clipPath), /inset/);
  await click('compare');
  console.log('PASS  detection, navigation, comparison and scoped cache cleanup');

  const png = Buffer.from(await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 480; c.height = 300;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#112030'; ctx.fillRect(0,0,480,300);
    ctx.fillStyle = '#888888'; ctx.fillRect(160,148,160,4);
    return c.toDataURL().split(',')[1];
  }), 'base64');
  const screenshot = { name:'map.png', mimeType:'image/png', buffer:png };
  const upload = async button => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click(button)]);
    await chooser.setFiles(screenshot);
  };
  await upload('open');
  await page.waitForFunction(() => document.querySelector('#name').textContent === 'map.png');
  await ready();
  assert.equal(await text('count'), '1');
  for (const key of ['xbox','ps','pc']) {
    await page.locator('[data-platform="' + key + '"]').click();
    assert.equal(await page.locator('#result').isVisible(), true);
    assert.equal(await text('name'), 'map.png');
  }
  const point = async fraction => {
    const rect = await page.locator('#original:not([hidden]), #layers canvas:last-child:not([hidden])').first().boundingBox();
    await page.mouse.click(rect.x + rect.width * fraction, rect.y + rect.height / 2);
  };
  await click('sample');
  await point(.5);
  await ready();
  // Privacy filters and decoding can perturb the source by a couple of channel values.
  const picked = await page.inputValue('#find');
  assert.ok(picked.slice(1).match(/../g).every(v => Math.abs(parseInt(v, 16) - 136) <= 3), picked);
  assert.equal(await page.locator('#auto').isChecked(), false);
  await upload('add');
  await page.locator('#instructions').waitFor();
  await point(.75);
  await point(.25);
  await ready();
  assert.match(await text('stats'), /72[0-1] × 300|719 × 300/);
  const [download] = await Promise.all([page.waitForEvent('download'), click('save')]);
  assert.match(download.suggestedFilename(), /\.png$/);
  console.log('PASS  upload, platform switch, eyedropper, landmark stitching and PNG export');

  await page.evaluate(() => {
    window.media = { mode:'reject', tracks:[] };
    const realPlay = HTMLVideoElement.prototype.play;
    HTMLVideoElement.prototype.play = function() {
      if (media.mode === 'reject') return Promise.reject(new Error('Mock play failure'));
      return realPlay.call(this);
    };
    navigator.mediaDevices.getDisplayMedia = async constraints => {
      media.constraints = constraints;
      const c = document.createElement('canvas');
      c.width = 320; c.height = 180;
      const ctx = c.getContext('2d');
      function draw() {
        ctx.fillStyle = '#102030'; ctx.fillRect(0,0,c.width,c.height);
        ctx.fillStyle = '#808080'; ctx.fillRect(10,50,80,3);
      }
      draw();
      const stream = c.captureStream(5);
      const track = stream.getTracks()[0];
      media.tracks.push(track);
      media.canvas = c;
      const timer = setInterval(() => {
        if (track.readyState === 'ended') clearInterval(timer);
        else draw();
      }, 100);
      if (media.mode === 'delayed') await new Promise(resolve => { media.resolve = resolve; });
      return stream;
    };
  });
  await click('share');
  await page.waitForFunction(() => document.querySelector('#notice').textContent.includes('Mock play failure'));
  const stopped = () => page.waitForFunction(() => media.tracks.every(t => t.readyState === 'ended'));
  await stopped();
  await page.evaluate(() => { media.mode = 'delayed'; });
  await click('share');
  await page.locator('[data-platform="ps"]').click();
  await page.evaluate(() => media.resolve());
  await stopped();
  await page.locator('[data-platform="pc"]').click();
  console.log('PASS  stream cleanup after play failure and pending share cancellation');
  await page.evaluate(() => { media.mode = 'play'; });
  await page.locator('#fps').evaluate(el => { el.value = '30'; el.dispatchEvent(new Event('input')); });
  await click('share');
  await page.waitForFunction(() => /\d+\.\d fps/.test(document.querySelector('#stats').textContent));
  const measured = parseFloat((await text('stats')).split('·')[1]);
  assert.ok(measured > 0 && measured < 15, 'measured ' + measured);
  assert.equal(await page.evaluate(() => media.constraints.video.frameRate.ideal), 30);
  await page.evaluate(() => { media.canvas.width = 400; });
  await page.waitForFunction(() => document.querySelector('#live').width === 400);
  await click('pause');
  assert.match(await text('stats'), /Paused/);
  await click('freeze');
  await stopped();
  await ready();
  assert.equal(await text('name'), 'Captured map');
  assert.equal(await page.evaluate(() => document.querySelector('#original').getContext('2d').getImageData(20,51,1,1).data[0] > 120), true);
  await click('share');
  await page.waitForFunction(() => !document.querySelector('#live').hidden);
  await click('stop');
  await stopped();
  await click('share');
  await page.waitForFunction(() => !document.querySelector('#live').hidden);
  await page.evaluate(() => media.tracks.at(-1).dispatchEvent(new Event('ended')));
  await stopped();
  console.log('PASS  measured FPS, live resize, pause, freeze and stop');

  // Exercise actual JPEG decoding, paste and the worker-free scan fallback.
  await page.evaluate(async () => {
    window.Worker = undefined;
    const c = document.createElement('canvas');
    c.width = 900; c.height = 600;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#283440'; ctx.fillRect(0,0,900,600);
    ctx.fillStyle = '#939393'; ctx.fillRect(60,200,600,6);
    const jpeg = await new Promise(resolve => c.toBlob(resolve, 'image/jpeg', 0.9));
    const data = new DataTransfer();
    data.items.add(new File([jpeg], 'compressed.jpg', {type:'image/jpeg'}));
    window.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data}));
  });
  await page.waitForFunction(() => document.querySelector('#name').textContent === 'compressed.jpg');
  await ready();
  await click('reset');
  await ready();
  assert.ok(Number(await text('count')) >= 1);
  assert.ok(await page.evaluate(() => {
    const data = document.querySelector('#result').getContext('2d').getImageData(310,203,1,1).data;
    return data[1] > 220 && data[2] < 110;
  }), 'highlight the shifted grey in a JPEG');
  console.log('PASS  pasted JPEG, adaptive colour and fallback scan');

  await context.setOffline(true);
  await page.setViewportSize({width:390,height:844});
  await page.reload();
  await ready();
  assert.equal(await text('count'), '5');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await preview('mobile');
  assert.deepEqual(errors, []);
  console.log('PASS  mobile layout and offline restart');
  await context.close();
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({executablePath:process.env.BROWSER_PATH,
    headless:true, args:['--enable-unsafe-swiftshader','--disable-background-networking']});
  try { await run(browser, 'http://127.0.0.1:' + server.address().port + '/'); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => server.close());
