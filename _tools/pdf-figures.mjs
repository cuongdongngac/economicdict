// PDF figure helper. Usage (from site/):
//   node ..\_tools\pdf-figures.mjs scan            find Figure/Table captions in the whole PDF
//   node ..\_tools\pdf-figures.mjs images          list pages with raster images
//   node ..\_tools\pdf-figures.mjs vectors         list vector-dense pages (reference)
//   node ..\_tools\pdf-figures.mjs render 27,407   render pages to _work/pages/ at scale 2.0
//   node ..\_tools\pdf-figures.mjs crop            crop figures per _tools/figures.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PDF = path.join(ROOT, 'A Oxford Dictionary of Economics.pdf');
const FIG_JSON = path.join(HERE, 'figures.json');
const PAGES_DIR = path.join(ROOT, '_work', 'pages');
const IMG_DIR = path.join(ROOT, 'site', 'public', 'img');
const SCALE = 2.0;

async function loadPdf() {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(fs.readFileSync(PDF));
  const doc = await pdfjs.getDocument({ data, useWorkerFetch: false, isEvalSupported: false }).promise;
  return { pdfjs, doc };
}

async function cmdScan() {
  const { doc } = await loadPdf();
  console.log('pages: ' + doc.numPages);
  const hits = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const text = tc.items.map(it => it.str).join('\n');
    for (const m of text.matchAll(/.{0,40}(Figure|FIGURE|Table|TABLE|Fig\.|FIG\.)\s*\d+.{0,60}/g)) {
      hits.push('p' + p + ' :: ' + m[0].replace(/\s+/g, ' ').trim());
    }
  }
  console.log('caption hits: ' + hits.length);
  for (const h of hits.slice(0, 60)) console.log(' ' + h);
}

function mulCtm(m, t) {
  return [
    m[0] * t[0] + m[2] * t[1], m[1] * t[0] + m[3] * t[1],
    m[0] * t[2] + m[2] * t[3], m[1] * t[2] + m[3] * t[3],
    m[0] * t[4] + m[2] * t[5] + m[4], m[1] * t[4] + m[3] * t[5] + m[5],
  ];
}

async function cmdImages() {
  const { pdfjs, doc } = await loadPdf();
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const ops = await page.getOperatorList();
    let ctm = [1, 0, 0, 1, 0, 0];
    const stack = [];
    const imgs = [];
    let masks = 0;
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i], args = ops.argsArray[i];
      if (fn === pdfjs.OPS.save) stack.push(ctm.slice());
      else if (fn === pdfjs.OPS.restore) { if (stack.length) ctm = stack.pop(); }
      else if (fn === pdfjs.OPS.transform) ctm = mulCtm(ctm, args);
      else if (fn === pdfjs.OPS.paintImageXObject) {
        const w = Math.round(Math.hypot(ctm[0], ctm[1]));
        const h = Math.round(Math.hypot(ctm[2], ctm[3]));
        imgs.push(w + 'x' + h + 'pt');
      } else if (fn === pdfjs.OPS.paintInlineImageXObject) {
        const w = Math.round(Math.hypot(ctm[0], ctm[1]));
        const h = Math.round(Math.hypot(ctm[2], ctm[3]));
        imgs.push('INLINE ' + w + 'x' + h + 'pt');
      } else if (fn === pdfjs.OPS.paintImageMaskXObject) {
        masks++;
      }
    }
    if (!imgs.length) {
      if (masks) console.log('p' + p + ': (' + masks + ' mask(s) only)');
      continue;
    }
    const tc = await page.getTextContent();
    const text = tc.items.map(it => it.str).join(' ').replace(/\s+/g, ' ');
    const cap = text.match(/.{0,30}(FIGURE|Figure|TABLE|Table|BOX|Box)\s*\d*.{0,40}/);
    console.log('p' + p + ': [' + imgs.join(', ') + ']' + (cap ? ' :: ' + cap[0].trim() : ''));
    if (!cap) console.log('   text: ' + text.slice(0, 220));
  }
}

async function cmdVectors() {
  const { pdfjs, doc } = await loadPdf();
  const rows = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const ops = await page.getOperatorList();
    let n = 0;
    for (const fn of ops.fnArray) {
      if (fn === pdfjs.OPS.constructPath || fn === pdfjs.OPS.fill || fn === pdfjs.OPS.stroke) n++;
    }
    if (n > 200) rows.push('p' + p + ': ' + n + ' vector ops');
  }
  console.log(rows.length ? rows.join('\n') : 'no vector-dense pages');
}

function canvasFactory() {
  return import('@napi-rs/canvas').then(({ createCanvas }) => ({
    create(w, h) {
      if (w <= 0 || h <= 0) throw new Error('invalid canvas size');
      const canvas = createCanvas(w, h);
      return { canvas, context: canvas.getContext('2d') };
    },
    reset(f, w, h) { f.canvas.width = w; f.canvas.height = h; },
    destroy(f) { f.canvas.width = 0; f.canvas.height = 0; },
  }));
}

async function renderPage(pageno) {
  const { doc } = await loadPdf();
  const factory = await canvasFactory();
  const page = await doc.getPage(pageno);
  const vp = page.getViewport({ scale: SCALE });
  const { canvas, context } = factory.create(Math.floor(vp.width), Math.floor(vp.height));
  await page.render({ canvasContext: context, viewport: vp, canvasFactory: factory }).promise;
  fs.mkdirSync(PAGES_DIR, { recursive: true });
  const out = path.join(PAGES_DIR, 'p' + pageno + '.png');
  fs.writeFileSync(out, canvas.toBuffer('image/png'));
  console.log('wrote ' + path.relative(ROOT, out) + ' ' + Math.floor(vp.width) + 'x' + Math.floor(vp.height));
}

async function cmdRender(arg) {
  const pages = (arg || '').split(',').map(s => Number(s.trim())).filter(Boolean);
  if (!pages.length) { console.error('usage: render 27,407'); process.exit(1); }
  for (const p of pages) await renderPage(p);
}

async function cmdCrop() {
  const figs = JSON.parse(fs.readFileSync(FIG_JSON, 'utf8'));
  if (!figs.length) { console.log('figures.json is empty, nothing to crop'); return; }
  const { createCanvas, loadImage } = await import('@napi-rs/canvas');
  fs.mkdirSync(IMG_DIR, { recursive: true });
  for (const f of figs) {
    if (!f.page || !f.box || !f.file) { console.log('skip (missing page/box/file): ' + JSON.stringify(f)); continue; }
    const src = path.join(PAGES_DIR, 'p' + f.page + '.png');
    if (!fs.existsSync(src)) { console.log('missing render, run render ' + f.page + ' first'); continue; }
    const img = await loadImage(fs.readFileSync(src));
    const [x, y, w, h] = f.box;
    const c = createCanvas(w, h);
    c.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h);
    fs.writeFileSync(path.join(IMG_DIR, f.file), c.toBuffer('image/png'));
    console.log('wrote img/' + f.file + ' from p' + f.page + ' box=' + f.box.join(','));
  }
}

const [cmd, arg] = process.argv.slice(2);
try {
  if (cmd === 'scan') await cmdScan();
  else if (cmd === 'images') await cmdImages();
  else if (cmd === 'vectors') await cmdVectors();
  else if (cmd === 'render') await cmdRender(arg);
  else if (cmd === 'crop') await cmdCrop();
  else { console.error('usage: scan|images|vectors|render|crop'); process.exit(1); }
} catch (err) {
  console.error('PDF tool failed: ' + (err && err.message));
  process.exit(1);
}
