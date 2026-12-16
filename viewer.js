const get = id => document.getElementById(id);
const stage = get('stage'), layers = get('layers'), focus = get('focus');
const pointers = new Map();
let width = 1, height = 1, x = 0, y = 0, zoom = 1, fitted = true;
let pick = null, click = null;

function draw() {
  const gap = 48;
  x = Math.max(gap - zoom * width, Math.min(stage.clientWidth - gap, x));
  y = Math.max(gap - zoom * height, Math.min(stage.clientHeight - gap, y));
  layers.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + zoom + ')';
  get('scale').textContent = Math.round(100 * zoom) + '%';
  focus.style.borderWidth = 2 / zoom + 'px';
  const split = get('split').value / 100;
  const cut = (stage.clientWidth * split - x) / zoom;
  get('divider').style.left = 100 * split + '%';
  get('result').style.clipPath = get('comparison').hidden ? '' :
    'inset(0 0 0 ' + Math.max(0, Math.min(width, cut)) + 'px)';
}

export function compare(show) {
  get('comparison').hidden = get('divider').hidden = !show;
  get('compare').setAttribute('aria-pressed', String(show));
  draw();
}

export function onPick(callback) {
  pick = callback;
  stage.classList.toggle('picking', Boolean(pick));
}

export function clearFocus() { focus.hidden = true; }

function fitScale() {
  return Math.min(stage.clientWidth / width, stage.clientHeight / height);
}

export function fit(source) {
  if (source?.width && source?.height) {
    width = source.width;
    height = source.height;
  }
  clearFocus();
  fitted = true;
  zoom = fitScale();
  x = (stage.clientWidth - width * zoom) / 2;
  y = (stage.clientHeight - height * zoom) / 2;
  draw();
}

export function locate(box) {
  fitted = false;
  const w = box.width + 20, h = box.height + 20;
  zoom = Math.min(12, .68 * stage.clientWidth / w, .62 * stage.clientHeight / h);
  x = stage.clientWidth / 2 - (box.x + box.width / 2) * zoom;
  y = stage.clientHeight / 2 - (box.y + box.height / 2) * zoom;
  focus.hidden = false;
  Object.assign(focus.style, { left: box.x - 10 + 'px', top: box.y - 10 + 'px',
    width: w + 'px', height: h + 'px' });
  draw();
}

function scaleTo(newZoom, point = {x:stage.clientWidth/2, y:stage.clientHeight/2}) {
  fitted = false;
  newZoom = Math.max(Math.min(fitScale(), 1) * .5, Math.min(20, newZoom));
  x = point.x - (point.x - x) * newZoom / zoom;
  y = point.y - (point.y - y) * newZoom / zoom;
  zoom = newZoom;
  draw();
}

function local(event) {
  const rect = stage.getBoundingClientRect();
  return {x:event.clientX - rect.left, y:event.clientY - rect.top};
}

function gesture() {
  const [a, b] = pointers.values();
  if (!b) return a;
  return { x:(a.x + b.x)/2, y:(a.y + b.y)/2, distance:Math.hypot(a.x - b.x, a.y - b.y) };
}

stage.addEventListener('pointerdown', e => {
  if (e.target.closest('button,#zoom,#instructions') || e.button !== 0) return;
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, local(e));
  click = pointers.size === 1 ? local(e) : null;
});
stage.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  const before = gesture();
  pointers.set(e.pointerId, local(e));
  const after = gesture();
  if (click && Math.hypot(after.x - click.x, after.y - click.y) < 4) return;
  if (click) { before.x = click.x; before.y = click.y; click = null; }
  fitted = false;
  x += after.x - before.x;
  y += after.y - before.y;
  if (before.distance && after.distance) scaleTo(zoom * after.distance / before.distance, after);
  else draw();
});
stage.addEventListener('pointerup', e => {
  if (!pointers.delete(e.pointerId) || !pick || !click) return;
  const px = Math.floor((click.x - x) / zoom), py = Math.floor((click.y - y) / zoom);
  click = null;
  if (px >= 0 && px < width && py >= 0 && py < height) pick({x:px, y:py});
});
stage.addEventListener('lostpointercapture', e => pointers.delete(e.pointerId));
stage.addEventListener('wheel', e => {
  e.preventDefault();
  scaleTo(zoom * Math.exp(-e.deltaY * .0015), local(e));
}, {passive:false});
get('fit').onclick = () => fit();
get('native').onclick = () => scaleTo(1);
get('minus').onclick = () => scaleTo(zoom / 1.4);
get('plus').onclick = () => scaleTo(zoom * 1.4);
get('split').oninput = draw;
new ResizeObserver(() => fitted ? fit() : draw()).observe(stage);
