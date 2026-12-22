import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  // O servidor MCP é um arquivo à parte, que a IDE inicia fora do aplicativo.
  main: { build: { rollupOptions: { input: { index: 'src/main/index.ts', mcp: 'src/bridge/mcp.ts' } } } },
  // O preload roda em sandbox, que só aceita CommonJS.
  preload: { build: { rollupOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } } } },
  renderer: { plugins: [react()] },
})
