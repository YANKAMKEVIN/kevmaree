import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 800 },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: { provider: 'v8', include: ['src/sim/**', 'src/ai/**', 'src/save/**', 'src/core/**', 'src/app/loop.ts', 'src/app/quality.ts', 'src/app/demo.ts', 'src/app/events.ts', 'src/app/presses.ts', 'src/render/camera.ts'], reporter: ['text-summary', 'html'], thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 } },
  },
});
