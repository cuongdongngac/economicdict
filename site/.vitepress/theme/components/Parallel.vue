<script setup>
import { ref, computed } from 'vue';
import { useBilingualMode, useI18n } from '../lib/bilingual.mjs';

const INTERACTIVE = 'a, button, input, select, textarea, summary, code, pre, .parallel-toggle';

const props = defineProps({
  entry: { type: Object, default: null },
  en: { type: String, default: '' },
  vi: { type: String, default: '' },
  enTitle: { type: String, default: '' },
  viTitle: { type: String, default: '' },
});
const { mode } = useBilingualMode();
const { t } = useI18n();
const showSecond = ref(false);

const enHtml = computed(() => props.entry ? props.entry.en : props.en);
const viHtml = computed(() => props.entry ? props.entry.viBody : props.vi);
const hw = computed(() => props.entry ? props.entry.hw : props.enTitle);
const viTerm = computed(() => props.entry ? (props.entry.vi || props.entry.hw) : props.viTitle);
const primaryIsVi = computed(() => mode.value === 'vi');
const secondLang = computed(() => primaryIsVi.value ? 'EN' : 'VI');
const btnLabel = computed(() => (showSecond.value ? '− ' : '+ ') + secondLang.value);

function toggleSecond() { showSecond.value = !showSecond.value; }
function onDblClick(e) {
  if (e.target && e.target.closest && e.target.closest(INTERACTIVE)) return;
  toggleSecond();
}
</script>

<template>
  <article class="parallel" @dblclick="onDblClick" :id="entry ? 'e-' + entry.id : undefined">
    <button class="parallel-toggle" :class="{ active: showSecond }" @click.stop="toggleSecond"
      :aria-expanded="showSecond" :title="showSecond ? t.peekHide : t.peekShow">
      {{ btnLabel }}
    </button>
    <header class="parallel-head">
      <h2 class="parallel-term">{{ primaryIsVi ? viTerm : hw }}</h2>
      <span class="parallel-alt">{{ primaryIsVi ? hw : viTerm }}</span>
    </header>
    <div class="parallel-body" v-html="primaryIsVi ? viHtml : enHtml"></div>
    <div v-if="showSecond" class="parallel-second">
      <div class="parallel-second-tag" aria-hidden="true">{{ secondLang }}</div>
      <div class="parallel-body parallel-second-body" v-html="primaryIsVi ? enHtml : viHtml"></div>
    </div>
  </article>
</template>
