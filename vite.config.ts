import { wgslVitePlugin } from '@vgpu/wgsl/loader-vite'
import { dialkit } from 'dialkit/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    wgslVitePlugin(),
    dialkit(),
  ],
})
