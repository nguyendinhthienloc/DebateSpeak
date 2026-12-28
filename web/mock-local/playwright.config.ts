// Walks the app against the mock API with four people. Run from web/:
//   npx playwright test --config mock-local/playwright.config.ts
// It starts its own mock on port 5175, so a mock you are using on 5174 keeps its data.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results/mock',
  workers: 1,
  // Reduced motion, so every screenshot shows a settled screen.
  use: { headless: true, viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'reduce' },
    // Chromium's own fake microphone beeps once a second, so voice debates run without a real one.
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } },
  webServer: {
    command: 'npm run dev -- --config mock-local/vite.mock.config.ts --port 5175',
    cwd: '..',
    url: 'http://localhost:5175',
    reuseExistingServer: false,
  },
});
