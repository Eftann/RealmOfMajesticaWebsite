import { defineConfig } from 'vitest/config'
import { fillTemplate } from './src/lib/markup.ts'

export default defineConfig({
  plugins: [
    {
      name: 'fill-template',
      transformIndexHtml: { order: 'pre', handler: fillTemplate },
    },
  ],
  build: {
    rolldownOptions: {
      // Cloudflare serves 404.html for unknown addresses.
      input: ['index.html', '404.html'],
    },
    // three.js is one large file, loaded after the page is usable.
    chunkSizeWarningLimit: 700,
  },
})
