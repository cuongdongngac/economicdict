// One-off: render PWA PNG icons from the SVG design. Usage: node make-icons.mjs (in _tools/)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', 'site', 'public', 'icons');

function draw(size, maskable) {
  const c = createCanvas(size, size);
  const g = c.getContext('2d');
  const r = maskable ? 0 : size * 0.1875;
  g.fillStyle = '#0d7a5f';
  g.beginPath();
  g.roundRect(0, 0, size, size, r);
  g.fill();
  const k = maskable ? 0.72 : 1; // keep glyph inside maskable safe zone
  g.fillStyle = '#ffffff';
  g.font = `bold ${size * 0.43 * k}px Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('KT', size / 2, size * (maskable ? 0.46 : 0.52));
  g.fillStyle = '#a8dccd';
  const w = size * 0.53 * k, h = size * 0.027 * k;
  g.beginPath();
  g.roundRect((size - w) / 2, size * (maskable ? 0.66 : 0.76), w, h, h / 2);
  g.fill();
  return c.toBuffer('image/png');
}

for (const [name, size, maskable] of [
  ['icon-32.png', 32, false],
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, false],
]) {
  fs.writeFileSync(path.join(OUT, name), draw(size, maskable));
  console.log('wrote', name);
}
