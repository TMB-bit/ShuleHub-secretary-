import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Use React's automatic JSX runtime across every .jsx/.tsx page.
// Without this config, Vite falls back to the classic runtime and
// pages that do not import a default React binding crash at render time.
export default defineConfig({
  plugins: [
    react({
      jsxRuntime: 'automatic',
    }),
  ],
})
