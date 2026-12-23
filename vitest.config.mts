import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
    // Com a máquina ocupada, a tela leva mais que o 1 s padrão para mostrar o que o Git respondeu.
    expect: { poll: { timeout: 5_000 } },
  },
})
