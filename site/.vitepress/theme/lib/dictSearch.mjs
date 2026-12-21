// Pure search library shared by the web UI and _tools/check-dict.mjs (no DOM).
export function fold(s) {
  return (s || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'd');
}

export function primaryTerm(e, mode) {
  return mode === 'vi' ? (e.vi || e.hw) : e.hw;
}

export function stripTags(html) {
  return (html || '').replace(/<[^>]+>/g, ' ');
}

// Score a single entry against folded query. Lower is better; -1 = no match.
export function scoreEntry(e, qf, mode) {
  if (!qf) return 99;
  const term = fold(primaryTerm(e, mode));
  const hwF = fold(e.hw);
  const viF = fold(e.vi || '');
  const enF = fold(stripTags(e.en));
  const viBodyF = fold(stripTags(e.viBody));
  const inTerm = term.includes(qf);
  const inOtherTerm = mode === 'vi' ? hwF.includes(qf) : viF.includes(qf);
  if (term === qf) return 0;
  if (term.startsWith(qf)) return 1;
  if (term.split(/[\s\-/(),]+/).some(w => w.startsWith(qf))) return 2;
  if (inTerm) return 3;
  if (inOtherTerm) return 4;
  if (enF.includes(qf) || viBodyF.includes(qf)) return 5;
  return -1;
}

export function search(entries, query, mode, limit = 60) {
  const qf = fold(query.trim());
  if (!qf) return [];
  const out = [];
  for (const e of entries) {
    const s = scoreEntry(e, qf, mode);
    if (s >= 0) out.push({ e, s });
  }
  out.sort((a, b) => a.s - b.s
    || primaryTerm(a.e, mode).length - primaryTerm(b.e, mode).length
    || String(a.e.hw).localeCompare(String(b.e.hw)));
  return out.slice(0, limit).map(x => x.e);
}

export function letterOf(term) {
  const f = fold(term).trim().replace(/^[^a-z0-9]+/, '');
  const c = (f[0] || '#').toLowerCase();
  if (c >= 'a' && c <= 'z') return c.toUpperCase();
  if (c >= '0' && c <= '9') return '#';
  return '#';
}

export function lettersFor(entries, mode) {
  const set = new Set();
  for (const e of entries) set.add(letterOf(primaryTerm(e, mode)));
  return [...set].sort();
}

export function byLetter(entries, mode, letter) {
  return entries
    .filter(e => letterOf(primaryTerm(e, mode)) === letter)
    .sort((a, b) => fold(primaryTerm(a, mode)).localeCompare(fold(primaryTerm(b, mode))));
}

export function escapeHtml(s) {
  return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Highlight query matches inside a plain term, preserving original diacritics.
export function highlight(term, query) {
  const t = term || '';
  const qf = fold(query.trim());
  if (!qf) return escapeHtml(t);
  // Map folded chars back to original chars (fold keeps 1:1 length for NFD-strip + đ).
  const chars = [...t];
  const folded = chars.map(ch => fold(ch)).join('');
  const at = folded.indexOf(qf);
  if (at === -1) return escapeHtml(t);
  const before = chars.slice(0, at).join('');
  const mid = chars.slice(at, at + [...qf].length).join('');
  const after = chars.slice(at + [...qf].length).join('');
  return escapeHtml(before) + '<mark>' + escapeHtml(mid) + '</mark>' + escapeHtml(after);
}
