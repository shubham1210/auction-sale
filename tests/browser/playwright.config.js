// Browser tests for the live Browse store (specs/004-live-browse-store/contracts/browser-tests.md).
// Development-only. They drive the installed Google Chrome (channel 'chrome'); no browser is downloaded.
//   npm test             the stand-in tests, without the long ones (@long)
//   npm run test:all     every stand-in test
//   BFA_REAL_SHOP=yes npm run test:real   the real shop, only when you start it, in a profile never logged in
'use strict';
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  timeout: 120000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { channel: 'chrome' },
  projects: [
    {
      name: 'stand-in',
      testMatch: /(live-store|sync-only)\.spec\.js/,
      fullyParallel: false,
      workers: 2,
      retries: 0,
      use: { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 } },
    },
    {
      name: 'real-shop',
      testMatch: /real-shop\.spec\.js/,
      workers: 1,
      retries: 0,
      timeout: 45 * 60000,
      use: { channel: 'chrome', headless: false },
    },
  ],
});
