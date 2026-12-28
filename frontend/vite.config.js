import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

let apiUrl
export default defineConfig({
  plugins: [react(), {
    name: 'early-menu-api',
    configResolved(config) {
      apiUrl = config.env.VITE_API_URL || 'http://localhost:4000'
    },
    transformIndexHtml(html) {
      return html.replace('__MENU_API__', apiUrl.replaceAll('&', '&amp;').replaceAll('"', '&quot;'))
    }
  }],
})
