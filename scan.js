// Pixel operations used in both the module worker and the synchronous fallback.
export const maxPixels = 12_000_000;

export function checkSize(width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      width > 8192 || height > 8192 || width * height > maxPixels) {
    throw new Error('Use a smaller map. The limit is 12 MP and 8192 px on each side.');
  }
}

// The two clicks identify the same landmark at the same map scale.
export function placement(base, tile, here, there) {
  const dx = Math.round(here.x - there.x);
  const dy = Math.round(here.y - there.y);
  const x = Math.max(0, -dx);
  const y = Math.max(0, -dy);
  const width = Math.max(base.width, dx + tile.width) + x;
  const height = Math.max(base.height, dy + tile.height) + y;
  checkSize(width, height);
  return { width, height, x, y, tileX: x + dx, tileY: y + dy };
}

export function asHex(r, g, b) {
  return '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
}

// Anti-aliased outlines often contain a single grey row between dark and bright
// surfaces. A genuine narrow line can have contrast on both sides in the same direction.
function transition(data, i, x, y, width, height) {
  const centre = data[i + 1];
  if (x > 0 && x + 1 < width && straddles(data[i - 3], centre, data[i + 5])) return true;
  const stride = 4 * width;
  return y > 0 && y + 1 < height && straddles(data[i + 1 - stride], centre, data[i + 1 + stride]);
}

function straddles(a, b, c) {
  return (a < b - 24 && c > b + 24) || (a > b + 24 && c < b - 24);
}

// Vote for near-neutral midtones that sit on a narrow contrasting strip.
// Work on the browser's decoded RGB samples, including any tone mapping.
export function calibrate(data, width, height) {
  const bins = Array.from({ length: 256 }, () => [0, 0, 0, 0]);
  const radius = Math.max(4, Math.min(20, Math.round(Math.min(width, height) / 100)));
  const stride = Math.max(1, Math.floor(Math.sqrt(width * height / 1_000_000)));
  for (let y = radius; y < height - radius; y += stride) {
    for (let x = radius; x < width - radius; x += stride) {
      const i = (y * width + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (data[i + 3] < 200 || g < 80 || g > 180 ||
          Math.max(r, g, b) - Math.min(r, g, b) > 18) continue;
      const across = radius * 4, down = across * width;
      const middle = i + 1;
      if ((Math.abs(g - data[middle - across]) < 22 || Math.abs(g - data[middle + across]) < 22) &&
          (Math.abs(g - data[middle - down]) < 22 || Math.abs(g - data[middle + down]) < 22)) continue;
      if (transition(data, i, x, y, width, height)) continue;
      const flat = Math.abs(data[middle - 4] - g) < 4 && Math.abs(data[middle + 4] - g) < 4 &&
        Math.abs(data[middle - 4 * width] - g) < 4 && Math.abs(data[middle + 4 * width] - g) < 4;
      const weight = (flat ? 8 : 1) / (1 + Math.max(r, g, b) - Math.min(r, g, b));
      const bin = bins[Math.round((r + g + b) / 3)];
      bin[0] += weight;
      bin[1] += r * weight;
      bin[2] += g * weight;
      bin[3] += b * weight;
    }
  }
  let peak = 128, best = 0;
  for (let i = 80; i <= 180; i++) {
    const score = (2 * bins[i][0] + bins[i - 1][0] + bins[i + 1][0]) / (1 + Math.abs(128 - i) / 32);
    if (score > best) { best = score; peak = i; }
  }
  if (best < 12) return { find: '#808080', tolerance: 3, fallback: true };
  const total = [0, 0, 0, 0];
  let deviation = 0;
  for (let i = peak - 9; i <= peak + 9; i++) {
    deviation += bins[i][0] * Math.abs(peak - i);
    for (let c = 0; c < 4; c++) total[c] += bins[i][c];
  }
  const find = asHex(...total.slice(1).map(v => v / total[0]));
  return { find, tolerance: Math.min(12, Math.ceil(2 + 2.5 * deviation / total[0])), fallback: false };
}

function rgb(hex) {
  return [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16));
}

export function scan(data, width, height, options) {
  checkSize(width, height);
  if (data.length !== width * height * 4) throw new Error('Invalid image data.');
  const calibration = options.auto ? calibrate(data, width, height) : null;
  const { find, tolerance } = calibration || options;
  const [fr, fg, fb] = rgb(find);
  const paint = rgb(options.paint);
  const mask = new Uint8Array(width * height);
  const limit = 3 * (tolerance * 255) ** 2;
  for (let p = 0; p < mask.length; p++) {
    const i = p * 4;
    if (!data[i + 3]) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    // Same approximate linear sRGB distance used by the live WebGL shader.
    const d = 0.299 * (r*r - fr*fr) ** 2 + 0.587 * (g*g - fg*fg) ** 2 + 0.114 * (b*b - fb*fb) ** 2;
    if (d <= limit && data[i + 3] >= 128) {
      // Preserve edge pixels for classic view without counting them as roads.
      mask[p] = transition(data, i, p % width, Math.floor(p / width), width, height) ? 3 : 1;
    }
  }
  for (let p = 0; p < mask.length; p++) {
    const i = p * 4;
    if (mask[p] === 3) {
      mask[p] = 0;
      if (!options.smart) { data.set(paint, i); continue; }
    }
    if (options.desaturate) {
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      data[i] = data[i + 1] = data[i + 2] = luma;
    }
  }

  // Flood fill with 8-neighbour continuity and a 4-edge perimeter. The ratio
  // 2*area/perimeter approximates strip width even on bends and loops.
  const queue = new Uint32Array(mask.length);
  const sections = [];
  const maxWidth = Math.max(7, Math.min(32, Math.min(width, height) / 65));
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== 1) continue;
    let left = width, right = 0, top = height, bottom = 0, perimeter = 0;
    let count = 1;
    mask[start] = 2;
    queue[0] = start;
    for (let head = 0; head < count; head++) {
      const p = queue[head], x = p % width, y = Math.floor(p / width);
      left = Math.min(left, x); top = Math.min(top, y);
      right = Math.max(right, x); bottom = Math.max(bottom, y);
      if (!x || !mask[p - 1]) perimeter++;
      if (x + 1 === width || !mask[p + 1]) perimeter++;
      if (!y || !mask[p - width]) perimeter++;
      if (y + 1 === height || !mask[p + width]) perimeter++;
      for (let row = Math.max(0, y - 1); row <= Math.min(height - 1, y + 1); row++) {
        const end = row * width + Math.min(width - 1, x + 1);
        for (let n = row * width + Math.max(0, x - 1); n <= end; n++) {
          if (mask[n] !== 1) continue;
          mask[n] = 2;
          queue[count++] = n;
        }
      }
    }
    const w = right - left + 1, h = bottom - top + 1;
    const span = Math.max(w, h), thickness = 2 * count / perimeter;
    const narrow = span >= 2.3 * Math.min(w, h) || count < w * h * 0.47;
    const road = narrow && count >= 6 && span >= 6 && thickness <= maxWidth && span > 3 * thickness;
    if (road) sections.push({ x: left, y: top, width: w, height: h });
    if (road || !options.smart) {
      for (let j = 0; j < count; j++) {
        const i = queue[j] * 4;
        data[i] = paint[0];
        data[i + 1] = paint[1];
        data[i + 2] = paint[2];
      }
    }
  }
  return { data, sections, calibration };
}
