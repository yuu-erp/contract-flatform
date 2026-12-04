import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const localSdk = process.env.FIAI_SDK_PATH

export default defineConfig({
  base: '/platform-v2/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@abi': path.resolve(__dirname, '../../../abi'),
      '@': path.resolve(__dirname, 'src'),
      ...(localSdk ? { '@metanodejs/fiai-sdk': path.resolve(localSdk) } : {}),
    },
    dedupe: ['@metanodejs/fiai-sdk'],
  },
  optimizeDeps: {
    include: ['@metanodejs/fiai-sdk'],
  },
  server: {
    port: 5175,
    fs: {
      allow: [path.resolve(__dirname, '../../..')],
    },
  },
})