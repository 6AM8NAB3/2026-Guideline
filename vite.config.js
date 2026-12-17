import process from 'node:process'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vite'

// React 컴파일러를 포함한 Vite 개발 서버와 빌드 설정
export default defineConfig({
  // GitHub Pages serves this repository under a subpath; use root paths locally.
  base: process.env.GITHUB_ACTIONS ? '/2026-Guideline/' : '/',
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],
})
