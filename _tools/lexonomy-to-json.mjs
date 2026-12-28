// Convert economic.xml (Lexonomy) -> site/public/data/entries.json
// Usage (from site/): npm run convert
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const XML_PATH = path.join(ROOT, 'economic.xml');
const OUT_PATH = path.join(ROOT, 'site', 'public', 'data', 'entries.json');
const FIG_JSON = path.join(HERE, 'figures.json');
const KATEX_DIR = path.join(HERE, 'node_modules', 'katex', 'dist');
const VENDOR_DIR = path.join(ROOT, 'site', 'public', 'vendor', 'katex');

const D = String.fromCharCode(36); // $ (keep out of shell-visible code paths)
const SEP_RE = /\$\$\\+star\\+qquad\\+star\\+qquad\\+star\$\$/;

const stats = {
  entries: 0, lineBased: 0, flat: 0, merges: 0,
  refsMatched: 0, refsUnmatched: 0, seeLinks: 0,
  formulasTotal: 0, formulasRendered: 0, formulasRaw: 0, katexErrors: 0, bareLatex: 0, loneDollars: 0,
  figuresInline: 0, figuresPlaced: 0, figuresMissed: 0,
  missingViTerm: 0, emptyEN: 0, emptyVI: 0,
};
const longViNoMarks = [];
const unmatchedSamples = new Set();
const katexErrorSamples = [];
const bareSamples = [];
let currentId = '';

function unescapeXml(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function normHw(s) {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

// ---------- 1. Parse XML entries (attribute-tolerant, no deps) ----------
function parseEntries(xml) {
  const out = [];
  const re = /<entry\b[^>]*?lxnm:id="(\d+)"[^>]*>([\s\S]*?)<\/entry>/g;
  let m;
  while ((m = re.exec(xml))) {
    const body = m[2];
    const hw = ((body.match(/<headword\b[^>]*>([\s\S]*?)<\/headword>/) || [])[1] || '')
      .replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const defInner = ((body.match(/<definition\b[^>]*>([\s\S]*?)<\/definition>/) || [])[1] || '');
    out.push({ id: m[1], hw, paras: parseDefinition(defInner) });
  }
  return out;
}

// Parse <definition> inner XML -> paragraphs; para = [{k:'t'|'b'|'i'|'bi'|'fig', s}]
function parseDefinition(inner) {
  const paras = [];
  let cur = [];
  let hasLine = false;
  let style = 't';
  const tok = /(<\/?(?:line|b|i|bi|image)\b[^>]*>)|([\s\S]+?)(?=<\/?(?:line|b|i|bi|image)\b[^>]*>|$)/g;
  let m;
  const pushText = (raw) => {
    if (!raw) return;
    // Source typo: literal &lt;b&gt;/&lt;i&gt; written as text -> treat as real tags
    const parts = raw.split(/(&lt;\/?(?:bi|b|i)&gt;)/g);
    for (const part of parts) {
      const mt = part.match(/^&lt;(\/?)(bi|b|i)&gt;$/);
      if (mt) { style = mt[1] ? 't' : mt[2]; continue; }
      const s = unescapeXml(part);
      if (!s) continue;
      cur.push({ k: style, s });
    }
  };
  while ((m = tok.exec(inner))) {
    if (m[2] !== undefined && m[2] !== '') { pushText(m[2]); continue; }
    const tag = m[1];
    const close = tag.startsWith('</');
    const name = (tag.match(/^<\/?([a-z]+)/) || [])[1];
    if (name === 'line') {
      if (!close) { hasLine = true; cur = []; paras.push(cur); }
      continue;
    }
    if (name === 'image' && !close) {
      const end = inner.indexOf('</image>', tok.lastIndex);
      const raw = end === -1 ? '' : inner.slice(tok.lastIndex, end);
      cur.push({ k: 'fig', s: unescapeXml(raw) });
      if (end !== -1) tok.lastIndex = end + '</image>'.length;
      continue;
    }
    if (name === 'image' && close) continue;
    if (close) { style = 't'; continue; }
    style = name === 'bi' ? 'bi' : name; // b | i | bi
  }
  if (!hasLine) return [cur.filter(s => !(s.k === 't' && !s.s.trim()) || true)];
  return paras;
}

// Split paragraphs at the star separator -> {enParas, viParas}
function splitSides(paras) {
  // Find separator: usually its own paragraph
  for (let i = 0; i < paras.length; i++) {
    const text = paras[i].map(s => s.s).join('');
    if (SEP_RE.test(text) && text.replace(SEP_RE, '').trim() === '') {
      return { enParas: paras.slice(0, i), viParas: paras.slice(i + 1), flat: false };
    }
  }
  // Fallback: separator shares a paragraph — split seg stream, keep para breaks
  const full = paras.map(p => p.map(s => (s.k === 'fig' ? '' : s.s)).join('')).join('\n');
  const mm = full.match(SEP_RE);
  if (!mm) return { enParas: paras, viParas: [], flat: paras.length <= 1 };
  const cut = mm.index, cutEnd = mm.index + mm[0].length;
  const enParas = [], viParas = [];
  let off = 0;
  for (const p of paras) {
    const enP = [], viP = [];
    for (const s of p) {
      if (s.k === 'fig') {
        (off >= cutEnd ? viP : enP).push(s);
        continue;
      }
      const start = off, end = off + s.s.length;
      off = end;
      if (end <= cut) { enP.push(s); continue; }
      if (start >= cutEnd) { viP.push(s); continue; }
      if (start < cut) enP.push({ k: s.k, s: s.s.slice(0, cut - start) });
      if (end > cutEnd) viP.push({ k: s.k, s: s.s.slice(cutEnd - start) });
    }
    off += 1; // '\n' joiner between paras
    if (enP.length) enParas.push(enP);
    if (viP.length) viParas.push(viP);
  }
  return { enParas, viParas, flat: paras.length <= 1 };
}

function mergeAdjacent(paras) {
  for (const p of paras) {
    // Pass 1: merge [X, whitespace-text, X] triplets (XML pretty-printing splits runs)
    for (let i = p.length - 3; i >= 0; i--) {
      const a = p[i], mid = p[i + 1], b = p[i + 2];
      if (a.k === b.k && a.k !== 'fig' && a.k !== 't' && mid.k === 't' && !mid.s.trim()) {
        a.s += mid.s + b.s; p.splice(i + 1, 2); stats.merges++;
      }
    }
    // Pass 2: merge directly adjacent same-style segs
    for (let i = p.length - 1; i > 0; i--) {
      const a = p[i - 1], b = p[i];
      if (a.k === b.k && a.k !== 'fig') {
        a.s += b.s; p.splice(i, 1); stats.merges++;
      }
    }
  }
}

function paraText(p) {
  return p.filter(s => s.k !== 'fig').map(s => s.s).join('');
}

// ---------- 2. Cross-reference index ----------
function buildHwIndex(entries) {
  const map = new Map(); // norm hw -> {id, hw}
  for (const e of entries) {
    const n = normHw(e.hw);
    if (n && !map.has(n)) map.set(n, { id: e.id, hw: e.hw });
  }
  const sorted = [...map.keys()].sort();
  return { map, sorted };
}

function lookupRef(candidate, idx) {
  let c = normHw(candidate).replace(/^[(\["']+|[)\].,;:!?…"“”'’]+$/g, '').trim();
  if (!c) return null;
  if (idx.map.has(c)) return { ...idx.map.get(c), form: 'exact' };
  if (c.endsWith('ies') && idx.map.has(c.slice(0, -3) + 'y'))
    return { ...idx.map.get(c.slice(0, -3) + 'y'), form: 'plural-ies' };
  if (c.endsWith('s') && idx.map.has(c.slice(0, -1)))
    return { ...idx.map.get(c.slice(0, -1)), form: 'plural' };
  if (c.endsWith("'s") && idx.map.has(c.slice(0, -2)))
    return { ...idx.map.get(c.slice(0, -2)), form: 'possessive' };
  const dehyph = c.replace(/[‐‑‒–—−]/g, '-').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  if (dehyph !== c && idx.map.has(dehyph))
    return { ...idx.map.get(dehyph), form: 'hyphen' };
  if (!idx._dehyph) {
    idx._dehyph = new Map();
    for (const [k, v] of idx.map) idx._dehyph.set(k.replace(/-/g, ' ').replace(/\s+/g, ' ').trim(), v);
  }
  if (idx._dehyph.has(dehyph))
    return { ...idx._dehyph.get(dehyph), form: 'hyphen-hw' };
  // Unique-prefix fallback
  let hit = null, n = 0;
  for (const k of idx.sorted) {
    if (k.startsWith(c + ' ') || k === c) { hit = k; if (++n > 1) break; }
  }
  if (n === 1) return { ...idx.map.get(hit), form: 'prefix' };
  return null;
}

const WORD_CH = '[\\p{L}\\p{N}]';
const WORD = "[\\p{L}\\p{N}'\\-.,()/]*";
const WORD_FULL = WORD_CH + WORD;
function resolveStarRefs(text, idx) {
  // Returns {out: text with markers replaced by placeholders, links: [{ph, id, label}]}
  const links = [];
  let n = 0;
  const out = text.replace(new RegExp('\\*((?:' + WORD_FULL + ')(?:\\s+' + WORD_FULL + '){0,5})', 'gu'),
    (full, words) => {
      const parts = words.split(/\s+/);
      for (let k = Math.min(6, parts.length); k >= 1; k--) {
        const cand = parts.slice(0, k).join(' ');
        const hit = lookupRef(cand, idx);
        if (hit) {
          const label = parts.slice(0, k).join(' ');
          const rest = parts.slice(k).join(' ');
          const ph = '￾' + n + '￾';
          links.push({ ph, id: hit.id, label });
          stats.refsMatched++;
          n++;
          return ph + (rest ? ' ' + rest : '');
        }
      }
      stats.refsUnmatched++;
      if (unmatchedSamples.size < 15) unmatchedSamples.add(words.split(/\s+/).slice(0, 3).join(' '));
      return words; // drop '*', keep text
    });
  return { out, links };
}

function resolveSeeLinks(text, idx) {
  // "See X." / "Xem X." where X is exactly one headword -> link X
  return text.replace(/(See|Xem)\s+(also\s+)?([^.]{1,80}?)\./g, (full, kw, also, cand) => {
    const hit = lookupRef(cand, idx) || (also ? lookupRef(cand, idx) : null);
    if (hit) {
      stats.seeLinks++;
      return kw + ' ' + (also || '') + '￾SEE' + hit.id + '￾' + cand + '￾/SEE￾.';
    }
    return full;
  });
}

// ---------- 3. Formulas (KaTeX pre-render) ----------
let katex = null;
async function loadKatex() {
  try {
    katex = (await import('katex')).default;
  } catch {
    console.error('FATAL: katex not installed in _tools. Run: npm install (in _tools/)');
    process.exit(1);
  }
}

function normalizeLatex(src) {
  let s = src.replace(/\s+/g, ' ').trim();
  s = s.replace(/^\\\\\[(.*)\\\\\]$/, '$1'); // bóc \[...\] bọc nhầm (dạng gấp đôi)
  s = s.replace(/\\\\/g, '\\');              // \\frac -> \frac
  s = s.replace(/^\\\[(.*)\\\]$/, '$1');     // bóc \[...\] (dạng đơn)
  return s.trim();
}

function renderFormula(latex, displayMode) {
  stats.formulasTotal++;
  const viTexts = [];
  // Protect Vietnamese text inside \text{...} (KaTeX fonts lack VN glyphs)
  const prot = latex.replace(/\\text\{([^{}]*)\}/g, (m, inner) => {
    if (/[^\x00-\x7F]/.test(inner)) {
      viTexts.push(inner);
      return '\\text{VIEX' + (viTexts.length - 1) + 'X}';
    }
    return m;
  });
  let html;
  try {
    html = katex.renderToString(prot, { displayMode, throwOnError: false, strict: false, trust: false });
  } catch {
    stats.katexErrors++; stats.formulasRaw++;
    if (katexErrorSamples.length < 10) katexErrorSamples.push(currentId + ' :: ' + latex.slice(0, 160));
    return '<code class="tex-raw">' + escapeHtml(latex) + '</code>';
  }
  if (html.includes('katex-error')) {
    stats.katexErrors++; stats.formulasRaw++;
    if (katexErrorSamples.length < 10) katexErrorSamples.push(currentId + ' :: ' + latex.slice(0, 160));
    return '<code class="tex-raw">' + escapeHtml(latex) + '</code>';
  }
  html = html.replace(/VIEX(\d+)X/g, (m, i) => escapeHtml(viTexts[Number(i)] ?? ''));
  stats.formulasRendered++;
  return html;
}

const DOLLAR_PH = '';
function extractFormulas(text) {
  // Mask $$..$$ and $..$ spans -> {out, formulas:[{ph, latex, display}]}
  // Protect escaped dollars (\$ or \\$) so they never act as delimiters.
  const prot = text.replace(/\\\\\$/g, DOLLAR_PH).replace(/\\\$/g, DOLLAR_PH);
  const formulas = [];
  let n = 0;
  const take = (latex, display) => {
    const ph = '￾F' + n + '￾';
    const norm = normalizeLatex(latex).split(DOLLAR_PH).join('\\$');
    formulas.push({ ph, latex: norm, display });
    n++;
    return ph;
  };
  let out = prot.replace(/\$\$([\s\S]+?)\$\$/g, (m, g) => take(g, true));
  // single-$ may span newlines: they are XML pretty-printing, not real breaks
  out = out.replace(/\$([^$]+?)\$/g, (m, g) => take(g, false));
  out = out.split(DOLLAR_PH).join('$');
  const lone = out.match(/\$/g);
  if (lone) {
    stats.loneDollars += lone.length;
    if (bareSamples.length < 10) bareSamples.push(currentId + ' :: LONE-DOLLAR :: ' + out.slice(0, 120).replace(/\s+/g, ' '));
  }
  return { out, formulas };
}

function spacingCommandsToSpace(text) {
  // Bare spacing commands outside math (source typo) -> whitespace
  return text.replace(/\\\\(quad|qquad)/g, ' ').replace(/\\(quad|qquad)/g, ' ')
    .replace(/\\[,;:!]/g, ' ');
}

// ---------- 4. Emit side HTML ----------
const TAG_OPEN = { b: '<strong>', i: '<em>', bi: '<strong><em>' };
const TAG_CLOSE = { b: '</strong>', i: '</em>', bi: '</em></strong>' };
const FIGURE_RE = /<(div|svg)[\s>]/;

function figureHtml(raw) {
  // Inline SVG/HTML figure already unescaped; wrap for styling
  stats.figuresInline++;
  const clean = raw.replace(/width:\s*600px|width:\s*500px/g, 'width: 100%')
    .replace(/height:\s*\d+px/g, 'height: auto');
  return '<figure class="dict-fig">' + clean + '</figure>';
}

function splitFigureChunks(s) {
  // Split a text seg into prose vs figure chunks. A figure chunk is one
  // top-level <div>...</div> (depth-counted, nesting-safe), <svg>...</svg>,
  // or comment block — never split before an inner <div>.
  const out = [];
  let i = 0, buf = '';
  const pushText = () => { if (buf) { out.push({ t: 'text', s: buf }); buf = ''; } };
  const skipComment = (j) => {
    if (!s.startsWith('<!--', j)) return -1;
    const end = s.indexOf('-->', j + 4);
    return end === -1 ? s.length : end + 3;
  };
  while (i < s.length) {
    const m = s.slice(i).match(/^\s*(<!--|<div[\s>]|<svg[\s>])/);
    if (!m) { buf += s[i]; i++; continue; }
    const leadWs = s.slice(i).match(/^\s*/)[0].length;
    buf += s.slice(i, i + leadWs); i += leadWs;
    pushText();
    if (s.startsWith('<!--', i)) {
      i = skipComment(i);
      continue; // drop standalone comments (panel markers), keep prose clean
    }
    if (s.startsWith('<div', i)) {
      let depth = 0, j = i;
      while (j < s.length) {
        const ce = skipComment(j);
        if (ce !== -1) { j = ce; continue; }
        if (s.startsWith('<div', j) && /[\s>]/.test(s[j + 4] || '')) { depth++; j += 4; }
        else if (s.startsWith('</div>', j)) { depth--; j += 6; if (!depth) break; }
        else j++;
      }
      out.push({ t: 'fig', s: s.slice(i, j) }); i = j;
    } else {
      const end = s.indexOf('</svg>', i);
      const stop = end === -1 ? s.length : end + 6;
      out.push({ t: 'fig', s: s.slice(i, stop) }); i = stop;
    }
  }
  pushText();
  return out;
}

function emitRun(segs, idx) {
  // segs: non-fig segments with cumulative text
  const full = segs.map(s => s.s).join('');
  const { out: masked0, formulas } = extractFormulas(full);
  const masked = spacingCommandsToSpace(masked0);
  let t = resolveSeeLinks(masked, idx);
  const { out: t2, links } = resolveStarRefs(t, idx);
  // bare-LaTeX audit on masked text (formulas already out)
  const bare = t2.replace(/[￾][^￾]*[￾]/g, ' ').match(/\\[a-zA-Z]+/g);
  if (bare) {
    stats.bareLatex += bare.length;
    if (bareSamples.length < 10) bareSamples.push(currentId + ' :: ' + [...new Set(bare)].join(',') + ' :: ' + t2.slice(0, 120).replace(/\s+/g, ' '));
  }
  // render formulas to HTML
  let html = escapeHtml(t2);
  for (const f of formulas) {
    html = html.split(escapeHtml(f.ph)).join(renderFormula(f.latex, f.display));
  }
  // star-ref links
  for (const l of links) {
    html = html.split(escapeHtml(l.ph)).join(
      '<a class="xref" href="#' + l.id + '" data-id="' + l.id + '">' + escapeHtml(l.label) + '</a>');
  }
  // See/Xem links (label may span newlines from XML pretty-printing)
  html = html.replace(/￾SEE(\d+)￾([\s\S]+?)￾\/SEE￾/g,
    (m, id, label) => '<a class="xref" href="#' + id + '" data-id="' + id + '">' + label.trim() + '</a>');
  // restore inline b/i/bi formatting by re-walking segs
  return { html: applyInlineFormat(segs, html, full, t2 !== full), text: full };
}

function applyInlineFormat(segs, processedHtml, full, altered) {
  // Fast path: text untouched and no injected tags -> format seg-by-seg.
  if (!altered && !/<a class="xref"|<span class="katex|<code class="tex-raw"/.test(processedHtml)) {
    return segs.map(s => {
      const e = escapeHtml(s.s);
      return s.k === 't' ? e : TAG_OPEN[s.k] + e + TAG_CLOSE[s.k];
    }).join('');
  }
  // Slow path: wrap each seg's text where it occurs, scanning left-to-right so
  // repeated words get their own tags (pos only moves forward).
  let out = processedHtml;
  let pos = 0;
  for (const s of segs) {
    if (s.k === 't' || !s.s) continue;
    const needle = escapeHtml(s.s);
    if (!needle) continue;
    const at = out.indexOf(needle, pos);
    if (at === -1) continue; // seg text altered by masking; skip, don't guess
    // Avoid wrapping inside an injected tag/attribute: check nearest '<' before match
    const before = out.slice(Math.max(0, at - 120), at);
    const lt = before.lastIndexOf('<'), gt = before.lastIndexOf('>');
    if (lt > gt) continue; // inside a tag -> skip formatting this seg
    out = out.slice(0, at) + TAG_OPEN[s.k] + needle + TAG_CLOSE[s.k] + out.slice(at + needle.length);
    pos = at + TAG_OPEN[s.k].length + needle.length + TAG_CLOSE[s.k].length;
  }
  return out;
}

function emitSide(paras, idx) {
  const blocks = [];
  for (const p of paras) {
    if (!p.length) continue;
    if (p.every(s => s.k !== 'fig' && !s.s.trim())) continue; // blank line
    // figure-only paragraph?
    const nonFig = p.filter(s => s.k !== 'fig' || !s.s.trim());
    const figs = p.filter(s => s.k === 'fig' && s.s.trim());
    const textLen = nonFig.filter(s => s.k !== 'fig').map(s => s.s).join('').trim().length;
    for (const f of figs) {
      if (FIGURE_RE.test(f.s)) blocks.push(figureHtml(f.s));
      else if (f.s.trim()) blocks.push('<p>' + escapeHtml(f.s.trim()) + '</p>');
    }
    if (textLen === 0) continue;
    //runs split by figs (figs already emitted above)
    const run = nonFig.filter(s => s.k !== 'fig');
    // inline raw-figure text inside a seg (figure markup outside <image>)
    const parts = [];
    for (const s of run) {
      if (!FIGURE_RE.test(s.s)) { parts.push(s); continue; }
      for (const c of splitFigureChunks(s.s)) {
        if (c.t === 'fig') blocks.push(figureHtml(c.s));
        else if (c.s) parts.push({ k: s.k, s: c.s });
      }
    }
    if (parts.some(s => s.s.trim())) {
      const { html } = emitRun(parts, idx);
      // Collapse whitespace runs: browsers do it anyway; keeps terms contiguous
      const clean = html.replace(/\s+/g, ' ').trim();
      if (clean) blocks.push('<p>' + clean + '</p>');
    }
  }
  return blocks.join('\n');
}

function extractViTerm(viParas) {
  // Leading <b> run = Vietnamese headword
  const first = viParas.find(p => paraText(p).trim());
  if (!first) return '';
  let term = '';
  for (const s of first) {
    if (s.k === 'b') { term += s.s; continue; }
    if (s.k === 't' && !s.s.trim()) { if (term) term += ' '; continue; }
    break;
  }
  term = term.replace(/\s+/g, ' ').trim();
  // strip "(english)" glosses and trailing sense numbers ("Thu nhập (Income) 1." -> "Thu nhập")
  const stripped = term.replace(/\s*\([^()]*\)/g, '').replace(/\s*\d+\.\s*$/, '').trim();
  return stripped || term;
}

const VI_MARK = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđĐ]/;

// ---------- 5. Main ----------
async function main() {
  await loadKatex();
  const xml = fs.readFileSync(XML_PATH, 'utf8');
  const entries = parseEntries(xml);
  stats.entries = entries.length;
  const idx = buildHwIndex(entries);

  let figuresCfg = [];
  if (fs.existsSync(FIG_JSON)) {
    try { figuresCfg = JSON.parse(fs.readFileSync(FIG_JSON, 'utf8')); } catch { /* keep empty */ }
  }
  const figById = new Map(figuresCfg.map(f => [String(f.id), f]));

  const out = [];
  for (const e of entries) {
    currentId = e.id + ' | ' + e.hw;
    const { enParas, viParas, flat } = splitSides(e.paras);
    if (flat) stats.flat++; else stats.lineBased++;
    mergeAdjacent(enParas);
    mergeAdjacent(viParas);
    let enHtml = emitSide(enParas, idx);
    let viHtml = emitSide(viParas, idx);
    // PDF figures (figures.json): append to both sides
    const fig = figById.get(e.id);
    if (fig && fig.file) {
      const p = path.join(ROOT, 'site', 'public', 'img', fig.file);
      if (fs.existsSync(p)) {
        const tag = '<figure class="dict-fig"><img src="/img/' + fig.file +
          '" alt="' + escapeHtml(fig.alt || e.hw) + '" loading="lazy"></figure>';
        enHtml += (enHtml ? '\n' : '') + tag;
        viHtml += (viHtml ? '\n' : '') + tag;
        stats.figuresPlaced += 2;
      } else {
        stats.figuresMissed++;
      }
    }
    const enText = enHtml.replace(/<[^>]+>/g, '');
    const viText = viHtml.replace(/<[^>]+>/g, '');
    if (!enText.trim()) stats.emptyEN++;
    if (!viText.trim()) stats.emptyVI++;
    if (viText.trim().length > 150 && !VI_MARK.test(viText)) longViNoMarks.push(e.id + ' | ' + e.hw);
    const viTerm = extractViTerm(viParas);
    if (!viTerm) stats.missingViTerm++;
    const audioFile = path.join(ROOT, 'site', 'public', 'audio', e.id + '.mp3');
    const hasAudio = fs.existsSync(audioFile) && fs.statSync(audioFile).size >= 256;
    out.push({ id: e.id, hw: e.hw, vi: viTerm, en: enHtml, viBody: viHtml, fig: /dict-fig/.test(enHtml + viHtml) ? 1 : 0, ...(hasAudio ? { audio: '/audio/' + e.id + '.mp3' } : {}) });
  }

  // Copy KaTeX assets for offline use
  fs.mkdirSync(path.join(VENDOR_DIR, 'fonts'), { recursive: true });
  fs.copyFileSync(path.join(KATEX_DIR, 'katex.min.css'), path.join(VENDOR_DIR, 'katex.min.css'));
  for (const f of fs.readdirSync(path.join(KATEX_DIR, 'fonts'))) {
    if (f.endsWith('.woff2')) fs.copyFileSync(path.join(KATEX_DIR, 'fonts', f), path.join(VENDOR_DIR, 'fonts', f));
  }

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify({
    meta: { title: 'Oxford Dictionary of Economics (EN-VI)', count: out.length, builtAt: new Date().toISOString() },
    entries: out,
  }));
  console.log('entries: ' + stats.entries + ' (line=' + stats.lineBased + ' flat=' + stats.flat + ')');
  console.log('merges: ' + stats.merges);
  console.log('refs matched=' + stats.refsMatched + ' unmatched=' + stats.refsUnmatched + ' seeLinks=' + stats.seeLinks);
  console.log('formulas total=' + stats.formulasTotal + ' rendered=' + stats.formulasRendered +
    ' raw=' + stats.formulasRaw + ' katexErrors=' + stats.katexErrors + ' bareLatex=' + stats.bareLatex +
    ' loneDollars=' + stats.loneDollars);
  console.log('figures inline=' + stats.figuresInline + ' placed=' + stats.figuresPlaced + ' missed=' + stats.figuresMissed);
  console.log('missing viTerm=' + stats.missingViTerm + ' emptyEN=' + stats.emptyEN + ' emptyVI=' + stats.emptyVI);
  console.log('long VI without diacritics: ' + longViNoMarks.length);
  for (const s of longViNoMarks.slice(0, 20)) console.log('  VI-NOMARK ' + s);
  console.log('unmatched ref samples: ' + [...unmatchedSamples].slice(0, 15).join(' | '));
  for (const s of katexErrorSamples) console.log('  KATEX-ERR ' + s);
  for (const s of bareSamples) console.log('  BARE ' + s);
}

export { parseEntries, buildHwIndex, splitSides, mergeAdjacent, resolveStarRefs, resolveSeeLinks, lookupRef, extractFormulas, emitSide };

const _isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (_isMain) main().catch(err => { console.error(err); process.exit(1); });


