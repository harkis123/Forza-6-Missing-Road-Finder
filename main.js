import { asHex, checkSize, placement, scan } from './scan.js';
import { example } from './example.js';
import { createCapture } from './capture.js';
import * as view from './viewer.js';

const $ = id => document.getElementById(id);
const original = $('original'), result = $('result'), live = $('live');
const source = original.getContext('2d', { willReadFrequently:true });
const output = result.getContext('2d');
const notice = text => { $('notice').textContent = text; };
const dimensions = map => map.width + ' × ' + map.height;
const options = () => ({
  find:$('find').value, paint:$('paint').value, tolerance:Number($('tolerance').value),
  desaturate:$('dim').checked, smart:$('smart').checked, auto:$('auto').checked,
  fps:Number($('fps').value)
});

let sections = [], index = -1, sampleMap = true, title = 'Sample map';
let task = '', tile = null, reading = 0, adding = false;
let worker, delay, busy = false, captureSettings;

function controls() {
  const streaming = capture.active;
  const editing = Boolean(task);
  const locked = streaming || editing;
  const scanning = busy && !streaming;
  for (const id of ['auto','smart','sample','compare']) $(id).disabled = locked || scanning;
  $('prev').disabled = $('next').disabled = locked || scanning || !sections.length;
  $('add').disabled = sampleMap || locked || scanning;
  $('save').disabled = scanning || editing || (streaming && live.hidden);
  $('reset').disabled = editing;
  for (const id of ['find','paint','tolerance','dim']) $(id).disabled = editing;
  $('count').textContent = streaming || scanning ? '–' : sections.length;
  $('selection').textContent = streaming ? 'Freeze a frame to count sections.' :
    scanning ? 'Scanning map…' :
    index >= 0 ? 'Section ' + (index + 1) + ' of ' + sections.length :
    sampleMap ? 'Try the sample, then open your own map.' :
    sections.length ? 'Select Next road to inspect a match.' : 'No clear matches. Try a closer map or pick the road colour.';
}

function cancelScan() {
  clearTimeout(delay);
  worker?.terminate();
  worker = null;
  busy = false;
}

function applyScan({ data, calibration, sections: matches }) {
  cancelScan();
  output.putImageData(new ImageData(data, original.width, original.height), 0, 0);
  sections = matches;
  if (calibration) {
    $('find').value = calibration.find;
    $('amount').value = $('tolerance').value = calibration.tolerance;
  }
  $('calibration').textContent = calibration?.fallback ? 'No distinct grey peak. Using #808080 with a tighter match. Zoom in or pick a colour for tiny gaps.' :
    (calibration ? 'Estimated ' : 'Matching ') + $('find').value.toUpperCase() +
    ($('smart').checked ? ' · Shape filter on' : ' · Showing all colour matches');
  controls();
}

function scanMap(wait = 0) {
  cancelScan();
  view.clearFocus();
  index = -1;
  busy = true;
  controls();
  delay = setTimeout(() => {
    const { width, height } = original;
    const pixels = () => source.getImageData(0, 0, width, height).data;
    const settings = options();
    const fallback = () => {
      try { applyScan(scan(pixels(), width, height, settings)); }
      catch (error) {
        cancelScan();
        sections = [];
        output.drawImage(original, 0, 0);
        controls();
        notice('Could not scan this map. ' + error.message);
      }
    };
    try {
      const current = worker = new Worker(new URL('./worker.js', import.meta.url), { type:'module' });
      current.onmessage = event => { if (current === worker) applyScan(event.data); };
      current.onerror = event => {
        event.preventDefault();
        if (current === worker) fallback();
      };
      const data = pixels();
      current.postMessage({pixels:data, width, height, options:settings}, [data.buffer]);
    } catch { fallback(); }
  }, wait);
}

function showMap(map, name, demo = false) {
  checkSize(map.width, map.height);
  cancelScan();
  endTask();
  sampleMap = demo;
  title = name;
  original.width = result.width = map.width;
  original.height = result.height = map.height;
  source.drawImage(map, 0, 0);
  $('name').textContent = title;
  $('stats').textContent = dimensions(original);
  view.compare(false);
  view.fit(original);
  scanMap();
}

function step(direction) {
  if (!sections.length) return;
  index = index < 0 ? (direction > 0 ? 0 : sections.length - 1) :
    (index + direction + sections.length) % sections.length;
  view.compare(false);
  view.locate(sections[index]);
  controls();
}

function startTask(message, action) {
  task = message;
  view.clearFocus();
  view.compare(false);
  view.onPick(action);
  $('task').textContent = message;
  $('instructions').hidden = false;
  result.hidden = true;
  controls();
}

function endTask() {
  const wasTile = Boolean(tile);
  tile?.remove();
  tile = null;
  task = '';
  original.hidden = result.hidden = false;
  $('instructions').hidden = true;
  view.onPick(null);
  if (wasTile) view.fit(original);
  controls();
}

function attachTile(image) {
  const next = tile = document.createElement('canvas');
  next.width = image.width;
  next.height = image.height;
  next.getContext('2d').drawImage(image, 0, 0);
  startTask('1 / 2 · Pick a landmark in the overlap.', here => {
    original.hidden = true;
    $('layers').append(next);
    view.fit(next);
    startTask('2 / 2 · Pick the same landmark on the new tile.', there => {
      try {
        const pos = placement(original, next, here, there);
        const joined = document.createElement('canvas');
        joined.width = pos.width;
        joined.height = pos.height;
        const ctx = joined.getContext('2d');
        ctx.drawImage(original, pos.x, pos.y);
        ctx.drawImage(next, pos.tileX, pos.tileY);
        showMap(joined, 'Joined map');
      } catch (error) { endTask(); notice(error.message); }
    });
  });
}

async function readFile(file, append = false) {
  if (!file) return;
  const id = ++reading;
  let picture;
  try {
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      throw new Error('Choose a screenshot such as PNG, WebP or JPEG.');
    }
    picture = await createImageBitmap(file);
    if (id !== reading) return;
    checkSize(picture.width, picture.height);
    capture.stop();
    endTask();
    notice('');
    if (append && !sampleMap) attachTile(picture);
    else showMap(picture, file.name || 'Screenshot');
  } catch (error) {
    if (id === reading) notice('Image not loaded. ' + error.message);
  } finally { picture?.close(); }
}

function selectFile(append) {
  adding = append;
  $('file').value = '';
  $('file').click();
}
$('open').onclick = () => selectFile(false);
$('add').onclick = () => selectFile(true);
$('file').onchange = e => readFile(e.target.files[0], adding);
window.addEventListener('paste', e => {
  const file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
  if (file) { e.preventDefault(); readFile(file); }
});
window.addEventListener('dragover', e => {
  e.preventDefault();
  document.body.classList.add('dragging');
});
window.addEventListener('dragleave', e => {
  if (!e.relatedTarget) document.body.classList.remove('dragging');
});
window.addEventListener('drop', e => {
  e.preventDefault();
  document.body.classList.remove('dragging');
  readFile(e.dataTransfer?.files[0]);
});

$('sample').onclick = () => startTask('Select an undriven road on the original map.', ({x,y}) => {
  const pixel = source.getImageData(x, y, 1, 1).data;
  if (!pixel[3]) return;
  $('auto').checked = false;
  $('find').value = asHex(...pixel);
  endTask();
  scanMap();
});
$('cancel').onclick = endTask;
window.addEventListener('keydown', e => { if (task && e.key === 'Escape') endTask(); });
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('compare').onclick = () => view.compare($('comparison').hidden);
$('help').onclick = () => $('guide').showModal();

$('save').onclick = () => {
  (capture.active ? live : result).toBlob(blob => {
    if (!blob) { notice('PNG export failed.'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'forza-map-' + Date.now() + '.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  });
};

const capture = createCapture(live, options, canvas => {
  original.hidden = result.hidden = true;
  live.hidden = false;
  $('pause').disabled = $('freeze').disabled = false;
  $('stats').textContent = dimensions(canvas) + ' · Measuring…';
  view.fit(canvas);
  controls();
}, rate => {
  $('stats').textContent = dimensions(live) + ' · ' + rate.toFixed(1) + ' fps';
}, reason => {
  live.hidden = $('stream').hidden = true;
  result.hidden = original.hidden = $('import').hidden = false;
  $('name').textContent = title;
  $('stats').textContent = dimensions(original);
  $('find').value = captureSettings.find;
  $('tolerance').value = $('amount').value = captureSettings.tolerance;
  $('smart').checked = captureSettings.smart;
  $('auto').checked = captureSettings.auto;
  view.fit(original);
  scanMap();
  notice(reason);
});

$('share').onclick = () => {
  reading++;
  endTask();
  cancelScan();
  notice('');
  view.compare(false);
  view.clearFocus();
  captureSettings = options();
  $('smart').checked = $('auto').checked = false;
  if (captureSettings.auto) $('amount').value = $('tolerance').value = 5;
  $('calibration').textContent = 'Live colour matching';
  $('name').textContent = 'Live capture';
  original.hidden = result.hidden = true;
  $('stats').textContent = 'Waiting for screen…';
  $('import').hidden = $('freeze').disabled = $('pause').disabled = true;
  $('stream').hidden = false;
  $('pause').textContent = 'Pause';
  capture.start();
  controls();
};
$('stop').onclick = () => capture.stop();
$('pause').onclick = () => {
  const paused = capture.pause();
  $('pause').textContent = paused ? 'Resume' : 'Pause';
  $('stats').textContent = dimensions(live) + (paused ? ' · Paused' : ' · Measuring…');
};
$('freeze').onclick = () => {
  const frozen = capture.freeze();
  if (frozen) showMap(frozen, 'Captured map');
};
$('fps').oninput = () => { $('fpsValue').value = $('fps').value + ' fps'; };
window.addEventListener('pagehide', () => { reading++; capture.stop(); });

for (const button of document.querySelectorAll('[data-platform]')) {
  button.onclick = () => {
    const key = button.dataset.platform;
    if (key !== 'pc') capture.stop();
    for (const item of document.querySelectorAll('[data-platform]')) {
      item.setAttribute('aria-pressed', String(item === button));
    }
    $('share').hidden = key !== 'pc';
    $('hint').textContent = {
      pc:'Drop a map here or paste with Ctrl + V. For live highlights, share the game window.',
      xbox:'Capture the map with Xbox + Y. Open the saved screenshot from your Xbox app.',
      ps:'Use Create or Share to capture the map. Open the saved image from your PlayStation App.'
    }[key];
  };
}

for (const id of ['smart','auto','dim','find','paint','tolerance']) {
  $(id).oninput = () => {
    if (id === 'find' || id === 'tolerance') $('auto').checked = false;
    $('amount').value = $('tolerance').value;
    if (capture.active) capture.render();
    else scanMap(90);
  };
}
$('reset').onclick = () => {
  $('auto').checked = $('smart').checked = !capture.active;
  $('dim').checked = true;
  $('paint').value = '#bcff40';
  $('find').value = '#808080';
  $('amount').value = $('tolerance').value = capture.active ? 5 : 3;
  if (capture.active) capture.render();
  else scanMap();
};

$('stage').addEventListener('keydown', event => {
  if (event.target !== $('stage') || $('next').disabled) return;
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  }
});
showMap(example(), 'Sample map', true);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => notice('Offline mode unavailable.'));
}
