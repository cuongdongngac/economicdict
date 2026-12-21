<script setup>
import { ref, onMounted } from 'vue';
import { useI18n } from '../lib/bilingual.mjs';
const { t } = useI18n();

const KEY = 'econdict-pwa-hide';
const canInstall = ref(false);
const showHelp = ref(false);
const updateReady = ref(false);
const isIos = ref(false);
let deferred = null;

onMounted(() => {
  isIos.value = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const hiddenUntil = Number(localStorage.getItem(KEY) || 0);
  if (Date.now() < hiddenUntil) return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    canInstall.value = true;
  });
  // iOS / desktop không có prompt: vẫn hiện nút để mở hướng dẫn
  setTimeout(() => { if (!canInstall.value) canInstall.value = true; }, 2500);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (!reg) return;
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) updateReady.value = true;
        });
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
  }
});

async function install() {
  if (deferred) {
    deferred.prompt();
    const { outcome } = await deferred.userChoice;
    if (outcome === 'accepted') { canInstall.value = false; return; }
    deferred = null;
  }
  showHelp.value = true;
}

function dismiss() {
  canInstall.value = false;
  localStorage.setItem(KEY, String(Date.now() + 7 * 864e5));
}

function applyUpdate() {
  navigator.serviceWorker.getRegistration().then((reg) => {
    reg?.waiting?.postMessage({ type: 'SKIP_WAITING' });
  });
}
</script>

<template>
  <div class="pwa">
    <button v-if="canInstall && !showHelp" class="pwa-btn" @click="install">{{ t.pwaInstall }}</button>
    <button v-if="canInstall && !showHelp" class="pwa-x" @click="dismiss" aria-label="×">×</button>
    <div v-if="showHelp" class="pwa-help" role="dialog" :aria-label="t.pwaTitle">
      <p><strong>{{ t.pwaTitle }}</strong></p>
      <p v-if="isIos" v-html="t.pwaIos"></p>
      <p v-else v-html="t.pwaOther"></p>
      <button class="pwa-btn" @click="showHelp = false">{{ t.pwaGotIt }}</button>
    </div>
    <div v-if="updateReady" class="pwa-toast" role="status">
      {{ t.pwaUpdate }} <button @click="applyUpdate">{{ t.pwaUpdateBtn }}</button>
    </div>
  </div>
</template>
