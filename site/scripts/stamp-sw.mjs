// Stamp dist/sw.js with a unique build id AFTER build (postbuild), so every
// deploy is byte-different and browsers pick up the update silently.
// Source sw.js keeps 'econdict-v1' as the replace marker; dist is gitignored
// so the tree never gets dirty from stamping.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SW = path.join(HERE, '..', '.vitepress', 'dist', 'sw.js');
if (!fs.existsSync(SW)) {
  console.warn('stamp-sw: dist/sw.js missing, skip');
  process.exit(0);
}
let git = 'nogit';
try {
  git = execSync('git rev-parse --short HEAD', {
    cwd: path.join(HERE, '..', '..'),
    stdio: ['ignore', 'pipe', 'ignore'],
  }).toString().trim() || 'nogit';
} catch { /* not a git checkout */ }
const id = 'econdict-' + git + '-' + Date.now().toString(36);
const MARKER = "const CACHE_NAME = 'econdict-v1';";
let s = fs.readFileSync(SW, 'utf8');
if (!s.includes(MARKER)) {
  console.warn('stamp-sw: CACHE marker not found, skip');
  process.exit(0);
}
fs.writeFileSync(SW, s.replace(MARKER, "const CACHE_NAME = '" + id + "';"));
console.log('stamp-sw: CACHE_NAME=' + id);
