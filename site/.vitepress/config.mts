import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'Từ điển Kinh tế Oxford Anh–Việt',
  description: 'Oxford Dictionary of Economics — tra cứu song ngữ Anh–Việt, offline.',
  lang: 'vi-VN',
  appearance: false,
  cleanUrls: true,
  srcExclude: ['**/BILINGUAL_DICT_RULE.md', '**/NAVIGATION_RULE.md'],
  head: [
    ['link', { rel: 'stylesheet', href: '/vendor/katex/katex.min.css' }],
    ['link', { rel: 'manifest', href: '/manifest.webmanifest' }],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/icons/icon.svg' }],
    ['link', { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/icons/icon-32.png' }],
    ['link', { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' }],
    ['meta', { name: 'theme-color', content: '#0d7a5f' }],
  ],
  themeConfig: {
    siteTitle: 'Từ điển Kinh tế Oxford',
    nav: [
      { text: 'Tra từ', link: '/' },
      { text: 'Hướng dẫn', link: '/guide' },
    ],
    outline: false,
  },
});
