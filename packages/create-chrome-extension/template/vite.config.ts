import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import chromeExtension from '@vite-react-chrome-extension/plugin'

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: { background: 'modules/background/background.ts' },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'background'
            ? 'background.js'
            : 'assets/[name]-[hash].js',
        assetFileNames: (asset) => {
          if (!asset.name?.endsWith('.css'))
            return 'assets/[name]-[hash][extname]'
          // Name each page stylesheet after its module so pages never collide.
          const moduleName = asset.originalFileName?.match(
            /(?:^|\/)modules\/([^/]+)\//,
          )?.[1]
          return moduleName
            ? `assets/css/${moduleName}[extname]`
            : 'assets/css/[name][extname]'
        },
      },
    },
  },
  plugins: [
    react(),
    chromeExtension({
      manifest: {
        name: '__MSG_extName__',
        description: '__MSG_extDescription__',
        default_locale: 'en',
        permissions: ['tabs', 'sidePanel'],
      },
      background: 'background.js',
    }),
  ],
})
