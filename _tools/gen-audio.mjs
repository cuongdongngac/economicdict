// Generate offline British English (en-GB) MP3 headword pronunciations via Microsoft Edge Neural TTS.
// Reads headwords straight from economic.xml (Lexonomy): <entry lxnm:id="..."><headword>...</headword>
// Output: site/public/audio/<id>.mp3 (one file per English headword, resumable via _work/audio-manifest.json).
// Usage (from _tools/): node gen-audio.mjs [--limit 10 --voice en-GB-SoniaNeural --concurrency 6 --force --match inflation]
//   --match <regex>  only (re)generate entries whose English headword matches (case-insensitive)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const XML_PATH = path.join(ROOT, 'economic.xml');
const AUDIO_DIR = path.join(ROOT, 'site', 'public', 'audio');
const META_PATH = path.join(ROOT, '_work', 'audio-manifest.json');
const DEFAULT_VOICE = 'en-GB-SoniaNeural';

function parseArgs() {
  const flags = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
      flags[k] = v;
    }
  }
  return flags;
}

function parseEntries(xml) {
  const out = [];
  const re = /<entry\b[^>]*?lxnm:id="(\d+)"[^>]*>([\s\S]*?)<\/entry>/g;
  let m;
  while ((m = re.exec(xml))) {
    const body = m[2];
    const hw = (((body.match(/<headword\b[^>]*>([\s\S]*?)<\/headword>/) || [])[1] || ''))
      .replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (hw) out.push({ id: m[1], hw });
  }
  return out;
}

// Normalize English headword for clean, natural British English dictionary pronunciation
export function headwordToSpeech(hw) {
  let s = String(hw || '').trim();
  // Explicit overrides for dotted abbreviations, Latin tags and special notations
  const overrides = {
    'C.I.F.': 'C I F',
    'F.O.B.': 'F O B',
    'C.O.D.': 'C O D',
    'EX DIV': 'ex dividend',
    'CUM DIV': 'cum dividend',
    'P/E RATIO': 'P E ratio',
    'QED': 'Q E D',
    'AD VALOREM': 'ad valorem',
    'CETERIS PARIBUS': 'ceteris paribus',
    'LAISSEZ-FAIRE': 'laissez-faire',
    'PER SE': 'per se',
  };
  const upper = s.toUpperCase();
  if (overrides[upper]) return overrides[upper];

  // Remove parenthetical glosses so only the clean headword is spoken
  s = s.replace(/\s*\([^)]*\)/g, '');
  // Strip quotation marks so TTS reads naturally
  s = s.replace(/[“”"]/g, '');
  // Dotted abbreviations: "c.i.f." -> "C I F"
  s = s.replace(/\b([A-Za-z]\.){2,}/g, (m) => m.replace(/\./g, ' ').trim().toUpperCase());
  // Slash variants with "P/E" style: speak letters separately
  s = s.replace(/\b([A-Z])\/([A-Z])\b/g, '$1 $2');
  // Remaining slash variants with ", or "
  s = s.replace(/\s*\/\s*/g, ', or ');
  // Normalize whitespace
  s = s.replace(/\s+/g, ' ').trim();

  // Convert ALL CAPS words (len >= 4) to Title case so TTS reads them as words instead of spelling out
  if (s === s.toUpperCase() && /[A-Z]{4,}/.test(s)) {
    s = s
      .split(' ')
      .map((w) => {
        if (/^[A-Z]{2,3}$/.test(w) && !/^(THE|AND|FOR|NOT|PER|USE|OF|IN|ON|TO|AT|BY|AS|OR|IS|AN|NO|NON|PRE|SUB|AGE|SEX|RAW|NET|ODD|MAP|LAW|GAP|FIT|DUE|DAY|CUT|CAR|BOX|BAR|BAD|ARM|AIR|AID|ALL)$/.test(w)) {
          return w;
        }
        return w.toLowerCase();
      })
      .join(' ');
    s = s.charAt(0).toUpperCase() + s.slice(1);
  }
  return s;
}

function loadMeta() {
  if (!fs.existsSync(META_PATH)) return { voice: DEFAULT_VOICE, items: {} };
  try {
    return JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  } catch {
    return { voice: DEFAULT_VOICE, items: {} };
  }
}

function saveMeta(meta) {
  fs.mkdirSync(path.dirname(META_PATH), { recursive: true });
  fs.writeFileSync(META_PATH, JSON.stringify(meta, null, 2) + '\n', 'utf8');
}

async function synthesizeWithRetry(tts, outputFormat, text, voice, maxRetries = 4) {
  let lastErr;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = await tts.generate(text, voice, { outputFormat, timeout: 20000 });
      const buf = Buffer.from(res.audio);
      if (!buf || buf.length < 256) {
        throw new Error(`Audio buffer too small (${buf?.length ?? 0} bytes)`);
      }
      return buf;
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 700 * attempt));
      }
    }
  }
  throw lastErr;
}

async function main() {
  const flags = parseArgs();
  const voice = String(flags.voice || DEFAULT_VOICE);
  const concurrency = Math.max(1, Math.min(12, Number(flags.concurrency || 6)));
  const limit = flags.limit ? Number(flags.limit) : Infinity;
  const force = Boolean(flags.force);
  const match = flags.match ? new RegExp(String(flags.match), 'i') : null;

  let EdgeTTS, Constants;
  try {
    ({ EdgeTTS, Constants } = await import('@andresaya/edge-tts'));
  } catch {
    console.error('FATAL: @andresaya/edge-tts not installed in _tools/. Run `npm --prefix _tools install`.');
    process.exit(1);
  }
  const tts = new EdgeTTS();
  const outputFormat = Constants.OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3;

  const xml = fs.readFileSync(XML_PATH, 'utf8');
  const records = parseEntries(xml);
  if (!records.length) {
    console.error('FATAL: economic.xml has no entries.');
    process.exit(1);
  }

  fs.mkdirSync(AUDIO_DIR, { recursive: true });
  const meta = loadMeta();
  if (!meta.items) meta.items = {};
  if (!match) meta.voice = voice;

  const todo = [];
  let skipped = 0;
  let invalid = 0;
  for (const r of records) {
    if (match && !match.test(r.hw)) continue;
    // Guard: economic.xml has a few corrupted headwords (definition text leaked
    // into <headword>, e.g. id 13755). Never send those to TTS.
    if (r.hw.length > 120 || /[<>#]/.test(r.hw)) {
      invalid++;
      console.error(`  SKIP invalid headword ${r.id}: ${r.hw.slice(0, 80)}...`);
      continue;
    }
    const spoken = headwordToSpeech(r.hw);
    const hash = crypto.createHash('sha1').update(`${voice}|${spoken}`).digest('hex').slice(0, 10);
    const outFile = path.join(AUDIO_DIR, `${r.id}.mp3`);
    const prev = meta.items[r.id];
    if (!force && prev && prev.hash === hash && fs.existsSync(outFile) && fs.statSync(outFile).size >= 256) {
      skipped++;
      continue;
    }
    todo.push({ id: r.id, hw: r.hw, spoken, hash, outFile });
  }

  const batch = todo.slice(0, limit);
  console.log(`gen-audio: voice=${voice} total=${records.length} skipped=${skipped} invalid=${invalid} todo=${batch.length} concurrency=${concurrency}`);
  if (!batch.length) return;

  let done = 0;
  let failed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < batch.length) {
      const idx = cursor++;
      const item = batch[idx];
      try {
        const buf = await synthesizeWithRetry(tts, outputFormat, item.spoken, voice);
        fs.writeFileSync(item.outFile, buf);
        meta.items[item.id] = { hw: item.hw, spoken: item.spoken, voice, hash: item.hash, bytes: buf.length };
        done++;
        if (done % 50 === 0 || done === batch.length) {
          saveMeta(meta);
          console.log(`  progress: ${done}/${batch.length} (last: ${item.id} "${item.spoken}", ${buf.length} B)`);
        }
      } catch (err) {
        failed++;
        console.error(`  FAIL ${item.id} (${item.hw}): ${err?.message || err}`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, batch.length) }, () => worker()));
  saveMeta(meta);

  let totalBytes = 0;
  let existingFiles = 0;
  for (const r of records) {
    const f = path.join(AUDIO_DIR, `${r.id}.mp3`);
    if (fs.existsSync(f)) {
      existingFiles++;
      totalBytes += fs.statSync(f).size;
    }
  }
  console.log(
    `gen-audio done: generated=${done} failed=${failed} totalFiles=${existingFiles}/${records.length} totalSize=${(totalBytes / 1024 / 1024).toFixed(2)} MB`
  );
  if (failed > 0) process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
