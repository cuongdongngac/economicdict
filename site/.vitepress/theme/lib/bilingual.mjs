import { ref, computed } from 'vue';
import { pick } from './i18n.mjs';

const KEY = 'econdict-mode';
// 'vi': hiển thị tiếng Việt, tra theo thuật ngữ Việt. 'en': ngược lại.
const mode = ref(typeof localStorage !== 'undefined' ? (localStorage.getItem(KEY) || 'vi') : 'vi');
if (mode.value !== 'vi' && mode.value !== 'en') mode.value = 'vi';

export function useBilingualMode() {
  function setMode(m) {
    mode.value = m;
    try { localStorage.setItem(KEY, m); } catch { /* private mode */ }
  }
  function toggle() {
    setMode(mode.value === 'vi' ? 'en' : 'vi');
  }
  return { mode, setMode, toggle };
}

export function useI18n() {
  const { mode } = useBilingualMode();
  return { t: computed(() => pick(mode.value)), mode };
}
