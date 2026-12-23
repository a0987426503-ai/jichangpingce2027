import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://jichangpingce2027.click',
  trailingSlash: 'always',
  output: 'static',
  build: {
    format: 'directory',
    inlineStylesheets: 'auto',
  },
  compressHTML: true,
  integrations: [
    sitemap({
      filter: (page) => {
        const u = new URL(page);
        if (u.pathname === '/search/' || u.pathname === '/404/' || u.pathname === '/404.html') {
          return false;
        }
        return true;
      },
      customPages: [],
      serialize(item) {
        const p = new URL(item.url).pathname;
        // Deterministic, grounded lastmod dates derived from real content verification date
        const baseDate = '2026-12-22T00:00:00.000Z';
        if (p.startsWith('/brands/') && p !== '/brands/') {
          item.lastmod = baseDate;
        } else {
          item.lastmod = baseDate;
        }
        return item;
      },
    }),
  ],
  vite: {
    build: {
      assetsInlineLimit: 4096,
    },
  },
});
