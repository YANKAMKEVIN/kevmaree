import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 800 },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: { provider: 'v8', include: ['src/sim/**', 'src/ai/**', 'src/save/**', 'src/core/**', 'src/app/loop.ts', 'src/app/quality.ts', 'src/app/demo.ts', 'src/app/events.ts', 'src/app/presses.ts', 'src/app/guide.ts', 'src/app/praise.ts', 'src/ui/guide.ts', 'src/render/**', 'src/ui/hud.ts', 'src/ui/menus.ts', 'src/ui/settings.ts', 'src/ui/dom.ts', 'src/audio/**', 'src/input/bindings.ts', 'src/input/gamepad.ts', 'src/input/keyboard.ts', 'src/input/manager.ts', 'src/input/merge.ts', 'src/input/touch.ts', 'src/ui/nav.ts', 'src/ui/habillage/pieces.ts'], exclude: ['src/render/assets.ts'], reporter: ['text-summary', 'html'], thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 } },
  },
});
