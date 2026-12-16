import test from 'node:test';
import assert from 'node:assert/strict';
import { scan, calibrate, checkSize, placement } from '../scan.js';

const defaults = { find:'#808080', paint:'#bcff40', tolerance:0, smart:true };
const lime = [188,255,64,255];
function map(width = 160, height = 100) {
  const data = new Uint8ClampedArray(width * height * 4);
  function put(x, y, grey = 128, alpha = 255) {
    data.set([grey, grey, grey, alpha], (y * width + x) * 4);
  }
  function pixel(x, y) {
    const i = (y * width + x) * 4;
    return [...data.slice(i, i + 4)];
  }
  const run = options => scan(data, width, height, {...defaults,...options});
  return { data, put, pixel, run };
}

test('connected straight and bent roads survive, UI squares and isolated dots do not', () => {
  const { put, pixel, run } = map();
  for (let x = 20; x < 60; x++) put(x, 40);
  for (let j = 0; j < 20; j++) {
    put(j + 60, j + 40);
    put(j + 2, 80);
    for (let k = 0; k < 20; k++) put(j + 100, k + 50);
  }
  put(100, 1);
  assert.deepEqual(run().sections, [
    {x:20,y:40,width:60,height:20}, {x:2,y:80,width:20,height:1}
  ]);
  assert.deepEqual(pixel(68, 48), lime);
  assert.equal(pixel(110, 56)[0], 128);
  assert.equal(pixel(100, 1)[0], 128);
});

test('a thin closed loop is one candidate', () => {
  const { put, run } = map();
  for (let k = 0; k < 40; k++) {
    put(k, 0); put(k, 39); put(0, k); put(39, k);
  }
  assert.equal(run().sections.length, 1);
});

test('row boundaries never connect and transparent borders are skipped', () => {
  const { put, run, pixel } = map();
  for (let i = 0; i < 10; i++) {
    put(150 + i, 20); put(i, 21); put(i, 12, 128, 0);
  }
  assert.equal(run().sections.length, 2);
  assert.equal(pixel(0, 12)[3], 0);
});

test('classic mode highlights even a single pixel without inflating the count', () => {
  const { put, run, pixel } = map();
  put(20, 10); put(30, 20, 129);
  assert.equal(run({smart:false}).sections.length, 0);
  assert.deepEqual(pixel(20, 10), lime);
  assert.equal(pixel(30, 20)[0], 129);
});

test('broad bands are excluded by the width check', () => {
  const { put, run } = map();
  for (let x = 0; x < 150; x++) for (let y = 0; y < 16; y++) put(x, y);
  assert.equal(run().sections.length, 0);
});

test('calibration adapts to shifted greys with compression-like variation', () => {
  for (const grey of [99, 128, 159]) {
    const { put, run } = map();
    for (let i = 10; i < 145; i++) {
      for (let j = 0; j < 3; j++) put(i, 20 + j, grey + i % 5 - 2);
    }
    const result = run({auto:true});
    assert.equal(result.calibration.fallback, false);
    assert.ok(Math.abs(parseInt(result.calibration.find.slice(1,3),16) - grey) <= 1);
    assert.equal(result.sections.length, 1);
  }
});

test('flat fields fall back to the standard grey', () => {
  const { data } = map();
  data.fill(128);
  for (let p = 3; p < data.length; p += 4) data[p] = 255;
  assert.equal(calibrate(data,160,100).fallback, true);
});

test('tile offsets work in both directions', () => {
  const size = {width:100, height:100};
  assert.deepEqual(placement(size, size, {x:10,y:70}, {x:60,y:10}),
    {width:150,height:160,x:50,y:0,tileX:0,tileY:60});
  assert.deepEqual(placement(size, size, {x:60,y:10}, {x:10,y:70}),
    {width:150,height:160,x:0,y:60,tileX:50,tileY:0});
});

test('image and joined output limits are checked before canvas allocation', () => {
  checkSize(3840, 2160);
  assert.throws(() => checkSize(8500, 1));
  assert.throws(() => checkSize(3000, 5000));
  const size = {width:3840,height:2160};
  assert.throws(() => placement(size, size, {x:3000,y:0}, {x:5,y:0}));
  assert.throws(() => scan(new Uint8ClampedArray(0), 2, 2, defaults));
});

test('antialiased edges between bright and dark areas do not become roads', () => {
  const { put, run, pixel } = map();
  for (let i = 0; i < 80; i++) {
    put(i, 38, 235); put(i, 39, 128); put(i, 40, 35);
    put(i, 50, 35); put(i, 51, 128); put(i, 52, 35);
  }
  assert.deepEqual(run().sections, [{x:0, y:51, width:80, height:1}]);
  assert.equal(pixel(12, 39)[0], 128);
  assert.deepEqual(pixel(12, 51), lime);
});

test('scattered neutral terrain does not move calibration or flood the counter', () => {
  const { put, run, pixel } = map(360, 240);
  for (let y = 10; y < 230; y += 12) {
    for (let x = 4; x < 340; x += 22) {
      const colour = 90 + (y + x) % 80;
      for (let i = 0; i < 10; i++) put(x + i, y, colour);
    }
  }
  for (let i = 0; i < 40; i++) put(20 + i, 5, 128);
  const { calibration, sections } = run({auto:true});
  assert.equal(calibration.fallback, true);
  assert.equal(calibration.find, '#808080');
  assert.equal(sections.length, 1);
  assert.deepEqual(pixel(32,5), lime);
});

test('a short grey diagonal at a white junction survives a noisy background', () => {
  const { put, run, pixel } = map(240, 150);
  for (let y = 5; y < 145; y += 10) {
    for (let x = 3; x < 120; x += 14) {
      for (let j = 0; j < 9; j++) put(x+j,y, 90 + (y+x) % 78);
    }
  }
  for (let i = 0; i < 40; i++) {
    for (let j = -3; j <= 3; j++) put(150+i, 60+i+j, i < 16 ? 245 : 126 + (i+j) % 5);
  }
  const { calibration, sections } = run({auto:true});
  assert.equal(calibration.fallback, true);
  assert.ok(sections.some(o => o.x <= 170 && o.x + o.width > 181));
  assert.deepEqual(pixel(175,85), lime);
});
