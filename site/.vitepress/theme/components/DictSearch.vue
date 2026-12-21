<script setup>
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue';
import { search, byLetter, lettersFor, highlight, primaryTerm, fold } from '../lib/dictSearch.mjs';
import { useI18n } from '../lib/bilingual.mjs';
import Parallel from './Parallel.vue';

const { t, mode } = useI18n();
const entries = ref([]);
const byId = ref(new Map());
const loaded = ref(false);
const q = ref('');
const letter = ref('A');
const openId = ref('');
const activeIdx = ref(-1);
const browseLimit = ref(200);
const inputEl = ref(null);
const topbarEl = ref(null);
let debounce = null;

const letters = computed(() => lettersFor(entries.value, mode.value));
const results = computed(() => {
  if (!loaded.value) return [];
  if (q.value.trim()) return search(entries.value, q.value, mode.value, 60);
  return byLetter(entries.value, mode.value, letter.value).slice(0, browseLimit.value);
});
const totalForLetter = computed(() => {
  if (q.value.trim() || !loaded.value) return 0;
  return byLetter(entries.value, mode.value, letter.value).length;
});
const openEntry = computed(() => byId.value.get(openId.value) || null);

function syncUrl() {
  const p = new URLSearchParams();
  if (q.value.trim()) p.set('q', q.value.trim());
  else if (letter.value) p.set('l', letter.value);
  if (openId.value) p.set('id', openId.value);
  const s = p.toString();
  history.replaceState(null, '', location.pathname + (s ? '?' + s : ''));
}

// Đo chiều cao thanh tìm kiếm để sidebar ghim khít ngay bên dưới.
function syncTopbar() {
  const h = topbarEl.value ? topbarEl.value.offsetHeight : 0;
  if (h > 0) document.documentElement.style.setProperty('--dict-topbar-h', h + 'px');
}

function open(e, scroll = true) {
  openId.value = e.id;
  activeIdx.value = -1;
  syncUrl();
  if (scroll) nextTick(() => {
    document.getElementById('e-' + e.id)?.scrollIntoView({ block: 'start' });
  });
}

// Luôn có mục từ đang mở khi còn kết quả; không cuộn trang khi tự mở.
function ensureOpen() {
  if (!results.value.length) return;
  if (!openId.value || !results.value.some(e => e.id === openId.value)) {
    open(results.value[0], false);
  }
}

function onInput() {
  activeIdx.value = -1;
  ensureOpen();
  clearTimeout(debounce);
  debounce = setTimeout(syncUrl, 300);
}

function pickLetter(L) {
  letter.value = L;
  q.value = '';
  activeIdx.value = -1;
  browseLimit.value = 200;
  nextTick(() => {
    if (results.value.length) open(results.value[0], true);
    else { openId.value = ''; syncUrl(); }
  });
}

function onKey(e) {
  if (e.key === 'Escape') { q.value = ''; ensureOpen(); syncUrl(); return; }
  if (e.key === 'Enter') {
    if (activeIdx.value >= 0 && results.value[activeIdx.value]) open(results.value[activeIdx.value]);
    else if (results.value.length) open(results.value[0]);
    return;
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const d = e.key === 'ArrowDown' ? 1 : -1;
    const n = results.value.length;
    if (!n) return;
    activeIdx.value = (activeIdx.value + d + n) % n;
    nextTick(() => {
      document.querySelector('.dict-results li.active')?.scrollIntoView({ block: 'nearest' });
    });
  }
}

function onResultClick(ev) {
  const a = ev.target.closest('a.xref');
  if (a && a.dataset.id) {
    ev.preventDefault();
    const e = byId.value.get(a.dataset.id);
    if (e) open(e);
  }
}

function termHtml(e) { return highlight(primaryTerm(e, mode.value), q.value); }
function altTerm(e) { return mode.value === 'vi' ? e.hw : (e.vi || ''); }

onMounted(async () => {
  syncTopbar();
  window.addEventListener('resize', syncTopbar);
  const res = await fetch('/data/entries.json');
  const data = await res.json();
  entries.value = data.entries;
  byId.value = new Map(data.entries.map(e => [e.id, e]));
  loaded.value = true;
  const p = new URLSearchParams(location.search);
  if (p.get('q')) q.value = p.get('q');
  else if (p.get('l')) letter.value = p.get('l').toUpperCase();
  if (!letters.value.includes(letter.value)) letter.value = letters.value[0] || 'A';
  const id = p.get('id');
  if (id && byId.value.has(id)) {
    openId.value = id;
    syncUrl();
    nextTick(() => {
      document.getElementById('e-' + id)?.scrollIntoView();
    });
  } else {
    ensureOpen();
    syncUrl();
  }
  nextTick(syncTopbar);
});

onUnmounted(() => {
  window.removeEventListener('resize', syncTopbar);
});

watch(mode, () => {
  // Gạt ngôn ngữ phải đứng yên tại chỗ: giữ mục đang đọc, giữ vị trí cuộn.
  const y = window.scrollY;
  activeIdx.value = -1;
  if (!letters.value.includes(letter.value)) letter.value = letters.value[0] || 'A';
  nextTick(() => {
    document.querySelector('.dict-results-wrap')?.scrollTo({ top: 0 });
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
  });
});
</script>

<template>
  <div class="dict" @click="onResultClick">
    <div ref="topbarEl" class="dict-topbar">
      <div class="dict-row">
        <input ref="inputEl" v-model="q" @input="onInput" @keydown="onKey" type="search"
          :placeholder="t.searchPh" :aria-label="t.navLookup" autocomplete="off" />
      </div>
      <nav class="dict-letters" :aria-label="t.browseLetters">
        <button v-for="L in letters" :key="L" :class="{ on: !q.trim() && letter === L }"
          @click="pickLetter(L)">{{ L }}</button>
      </nav>
    </div>
    <div class="dict-layout">
      <aside class="dict-sidebar" :aria-label="t.resultsLabel">
        <p class="dict-status" v-if="loaded">
          <template v-if="q.trim()">{{ t.results(results.length) }}</template>
          <template v-else>{{ t.letterCount(letter, totalForLetter) }}</template>
        </p>
        <p class="dict-status" v-else>{{ t.loading }}</p>
        <div class="dict-results-wrap">
          <ul class="dict-results" v-if="results.length">
            <li v-for="(e, i) in results" :key="e.id" :class="{ active: i === activeIdx, open: e.id === openId }">
              <a :href="'?id=' + e.id" @click.prevent="open(e)" class="dict-hit">
                <span class="dict-hit-term" v-html="termHtml(e)"></span>
                <span class="dict-hit-alt">{{ altTerm(e) }}</span>
              </a>
            </li>
          </ul>
          <button v-if="!q.trim() && totalForLetter > browseLimit" class="dict-more"
            @click="browseLimit += 300">
            {{ t.showMore(totalForLetter - browseLimit) }}
          </button>
          <p v-if="loaded && !results.length" class="dict-status">{{ t.notFound }}</p>
        </div>
      </aside>
      <main class="dict-main">
        <Parallel v-if="openEntry" :entry="openEntry" :key="openEntry.id + mode" />
        <p v-else-if="loaded" class="dict-status">{{ t.pickHint }}</p>
      </main>
    </div>
  </div>
</template>
