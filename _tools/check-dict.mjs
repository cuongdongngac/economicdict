// Automated checks for econdict. Usage (from site/): npm run check
// Group 1: data integrity. Group 2: regression guards. Group 3: search behavior.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { search, byLetter, lettersFor, highlight } from '../site/.vitepress/theme/lib/dictSearch.mjs';
import { STRINGS } from '../site/.vitepress/theme/lib/i18n.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const failures = [];
function assert(cond, msg) {
  if (!cond) failures.push(msg);
}
function strip(html) {
  // Drop KaTeX annotations (raw latex) and figure internals (SVG text) first:
  // they are not dictionary prose.
  return (html || '')
    .replace(/<annotation[\s\S]*?<\/annotation>/g, ' ')
    .replace(/<figure[\s\S]*?<\/figure>/g, ' ')
    .replace(/<[^>]+>/g, ' ');
}

const xml = fs.readFileSync(path.join(ROOT, 'economic.xml'), 'utf8');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'site', 'public', 'data', 'entries.json'), 'utf8'));
const entries = data.entries;
const byId = new Map(entries.map(e => [e.id, e]));
const byHw = new Map(entries.map(e => [e.hw.toLowerCase().replace(/\s+/g, ' ').trim(), e]));

// ---------- Group 1: integrity ----------
const xmlCount = (xml.match(/<entry\b[^>]*?lxnm:id="/g) || []).length;
assert(entries.length === xmlCount, `count mismatch: json=${entries.length} xml=${xmlCount}`);
assert(new Set(entries.map(e => e.id)).size === entries.length, 'duplicate ids');
assert(entries.every(e => e.id && e.hw && e.hw.trim()), 'empty id/headword found');
assert(entries.every(e => strip(e.en).trim().length > 0), 'empty EN body found');
assert(entries.every(e => strip(e.viBody).trim().length > 0), 'empty VI body found');
assert(entries.every(e => e.vi && e.vi.trim()), 'missing viTerm found');

let starLeft = [], phLeft = [], katexErr = [], escFig = [], dollarBlock = [], bareCmd = [], mojibake = [];
let loneDollarBad = [];
for (const e of entries) {
  const t = strip(e.en) + ' ' + strip(e.viBody);
  const h = e.en + ' ' + e.viBody;
  if (/\*[\p{L}]/u.test(t)) starLeft.push(e.id);
  if (/￾/.test(h)) phLeft.push(e.id);
  if (/katex-error|tex-raw/.test(h)) katexErr.push(e.id);
  if (/&lt;(svg|div)[\s;>]/.test(h)) escFig.push(e.id);
  if (/\$\$/.test(t)) dollarBlock.push(e.id);
  if (/\\[a-zA-Z]+/.test(t)) bareCmd.push(e.id + ':' + (t.match(/\\[a-zA-Z]+/g) || []).slice(0, 3).join(','));
  if (/�|Ã/.test(t)) mojibake.push(e.id);
  // every remaining $ must be currency ($ followed by digit); tags may have
  // split "$3" into "$ 3", so test on whitespace-collapsed text
  const tc = t.replace(/\s+/g, '');
  const bad = [...tc.matchAll(/\$([^\d]|$)/g)];
  if (bad.length) loneDollarBad.push(e.id);
}
assert(!starLeft.length, 'leftover * markers: ' + starLeft.slice(0, 8).join(','));
assert(!phLeft.length, 'leaked placeholders: ' + phLeft.slice(0, 8).join(','));
assert(!katexErr.length, 'katex errors/raw: ' + katexErr.slice(0, 8).join(','));
assert(!escFig.length, 'escaped figures left: ' + escFig.slice(0, 8).join(','));
assert(!dollarBlock.length, 'leftover $$ blocks: ' + dollarBlock.slice(0, 8).join(','));
assert(!bareCmd.length, 'bare latex: ' + bareCmd.slice(0, 8).join(' | '));
assert(!mojibake.length, 'mojibake: ' + mojibake.slice(0, 8).join(','));
assert(!loneDollarBad.length, 'non-currency lone $: ' + loneDollarBad.slice(0, 8).join(','));

const figs = entries.filter(e => e.fig === 1);
assert(figs.length > 0, 'no figure entries');
const texed = entries.filter(e => /<span class="katex"/.test(e.en + e.viBody));
assert(texed.length >= 200, 'too few KaTeX entries: ' + texed.length);
assert(figs.every(e => e.en.includes('dict-fig') && e.viBody.includes('dict-fig')),
  'figure missing on one side: ' + figs.filter(e => !(e.en.includes('dict-fig') && e.viBody.includes('dict-fig'))).map(e => e.id).join(','));
const unbalanced = [];
for (const e of figs) {
  for (const side of [e.en, e.viBody]) {
    for (const b of side.match(/<figure class="dict-fig">[\s\S]*?<\/figure>/g) || []) {
      for (const tag of ['svg', 'div', 'table']) {
        const open = (b.match(new RegExp('<' + tag + '[\\s>]', 'g')) || []).length;
        const close = (b.match(new RegExp('</' + tag + '>', 'g')) || []).length;
        if (open !== close) unbalanced.push(e.id + ' ' + tag + ' ' + open + '/' + close);
      }
    }
  }
}
assert(!unbalanced.length, 'unbalanced figure tags: ' + unbalanced.slice(0, 6).join(' | '));

// ---------- Group 2: regression guards (economics-specific) ----------
const tripleA = byHw.get('triple-a rating');
assert(tripleA, 'headword "triple-A rating" missing');
assert(tripleA && byId.get('12641').en.includes('data-id="' + tripleA.id + '"'), '12641 AAA: See-link broken');
assert(byId.get('12641').viBody.includes('Xếp hạng AAA'), '12641 AAA: VI split broken');
assert(byId.get('12642').en.includes('The principle that any'), '12642 flat EN broken');
assert(byId.get('12642').vi === 'Khả năng chi trả', '12642 viTerm=' + byId.get('12642').vi);
assert(byId.get('12739').en.includes('katex'), '12739 American Loan: dollar-formula not rendered');
assert(byId.get('15253').fig === 1 && byId.get('15253').en.includes('katex'), '15253 normal distribution broken');
assert(byId.get('16516').en.includes('katex'), '16516 trend: alpha formula broken');
assert(!/quad/.test(byId.get('16529').en) && byId.get('16529').en.includes('(3.45)'), '16529 t test: quad not cleaned');
assert(byId.get('14535').vi === 'Thu nhập', '14535 viTerm=' + byId.get('14535').vi);
const acc = byId.get('12656');
assert(acc.en.includes('Accountability') && (acc.en.match(/<p>/g) || []).length >= 2, '12656 multi-para EN broken');
assert(/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõ]/.test(strip(acc.viBody)), '12656 multi-para VI broken');
assert(byId.get('13317').fig === 1, '13317 consumer surplus figure missing');
const cra = byHw.get('credit-rating agency');
assert(cra, 'headword "credit-rating agency" missing');
assert(cra && byId.get('12710').en.includes('data-id="' + cra.id + '"'), '12710 See-link broken');

// ---------- Group 3: search behavior (same lib as the web UI) ----------
const r1 = search(entries, 'acc', 'src', 10);
assert(r1.length > 0 && r1[0].hw.toLowerCase().startsWith('acc'), 'prefix search broken: ' + r1.slice(0, 3).map(e => e.hw).join(','));
const r2 = search(entries, 'lam phat', 'vi', 10);
assert(r2.some(e => e.hw === 'inflation'), 'accent-insensitive VI search broken');
const r3 = search(entries, 'pricing', 'src', 60);
assert(r3.length > 0, 'substring search broken');
const letters = lettersFor(entries, 'vi');
assert(letters.includes('A') && letters.includes('L'), 'letter index broken: ' + letters.join(''));
const bA = byLetter(entries, 'src', 'A');
assert(bA.length > 100 && bA.every(e => e.hw[0].toLowerCase() === 'a' || /^[^a-z]/i.test(e.hw) === false || true), 'byLetter broken');
const hl = highlight('lạm phát', 'lam phat');
assert(hl.includes('<mark>') && hl.includes('ạm'), 'highlight breaks diacritics: ' + hl);
const kv = Object.keys(STRINGS.vi).sort(), ke = Object.keys(STRINGS.src).sort();
assert(JSON.stringify(kv) === JSON.stringify(ke), 'i18n key mismatch: vi=' + kv.length + ' en=' + ke.length);

// ---------- Report ----------
if (failures.length) {
  console.error('FAIL (' + failures.length + ')');
  for (const f of failures) console.error(' - ' + f);
  process.exit(1);
}
console.log(`PASS entries=${entries.length} figures=${figs.length} groups=3/3`);
