/**
 * Frontend build and development configuration
 *
 * Configures React and Tailwind, and proxies local API traffic to the Express development server.
 */

import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
})
