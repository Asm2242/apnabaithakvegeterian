import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

// Embed critical intro styles in the HTML itself, rather than waiting for JS/CSS chunks.
const introStyles = {
  name: 'apna-baithak-critical-intro',
  transformIndexHtml: {
    order: 'pre',
    handler(html) {
      return html.replace('<!-- ab-intro-critical-css -->', '<style id="ab-intro-styles">' +
        readFileSync(new URL('./src/components/Splash/Splash.css', import.meta.url), 'utf8') + '</style>')
    },
  },
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [introStyles, react()],
})
