import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 800 },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: { provider: 'v8', include: ['src/sim/**', 'src/ai/**', 'src/save/**', 'src/core/**'], reporter: ['text-summary', 'html'], thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 } },
  },
});
