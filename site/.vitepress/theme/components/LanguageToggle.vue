<script setup>
import { useBilingualMode } from '../lib/bilingual.mjs';
const { mode, setMode } = useBilingualMode();
</script>

<template>
  <div class="lang-toggle" role="group" aria-label="Ngôn ngữ hiển thị">
    <button :class="{ on: mode === 'vi' }" @click="setMode('vi')" aria-label="Tiếng Việt">VI</button>
    <button :class="{ on: mode === 'en' }" @click="setMode('en')" aria-label="English">EN</button>
  </div>
</template>
