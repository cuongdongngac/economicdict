<script setup>
import { ref, computed } from 'vue';
import { useBilingualMode } from '../lib/bilingual.mjs';

const props = defineProps({
  entry: { type: Object, default: null },
  en: { type: String, default: '' },
  vi: { type: String, default: '' },
  enTitle: { type: String, default: '' },
  viTitle: { type: String, default: '' },
});
const { mode } = useBilingualMode();
const showSecond = ref(false);

const enHtml = computed(() => props.entry ? props.entry.en : props.en);
const viHtml = computed(() => props.entry ? props.entry.viBody : props.vi);
const hw = computed(() => props.entry ? props.entry.hw : props.enTitle);
const viTerm = computed(() => props.entry ? (props.entry.vi || props.entry.hw) : props.viTitle);
const primaryIsVi = computed(() => mode.value === 'vi');
const secondLabel = computed(() => primaryIsVi.value ? '+EN' : '+VI');

function toggleSecond() { showSecond.value = !showSecond.value; }
</script>

<template>
  <article class="parallel" @dblclick="toggleSecond" :id="entry ? 'e-' + entry.id : undefined">
    <header class="parallel-head">
      <h2 class="parallel-term">{{ primaryIsVi ? viTerm : hw }}</h2>
      <span class="parallel-alt">{{ primaryIsVi ? hw : viTerm }}</span>
      <button class="parallel-toggle" @click.stop="toggleSecond"
        :aria-expanded="showSecond" :title="showSecond ? 'Ẩn' : 'Hiện bản song ngữ'">
        {{ showSecond ? '−' + secondLabel.slice(1) : secondLabel }}
      </button>
    </header>
    <div class="parallel-body" v-html="primaryIsVi ? viHtml : enHtml"></div>
    <div v-if="showSecond" class="parallel-second">
      <div class="parallel-second-tag">{{ primaryIsVi ? 'English' : 'Tiếng Việt' }}</div>
      <div class="parallel-body" v-html="primaryIsVi ? enHtml : viHtml"></div>
    </div>
  </article>
</template>
