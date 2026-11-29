import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  use: { channel: process.env.FOUNDATION_BROWSER || undefined },
  webServer: [
    {
      command: 'pnpm --filter @bla-amor/api start',
      url: 'http://127.0.0.1:3001/health',
    },
    {
      command: 'pnpm --filter @bla-amor/storefront start',
      url: 'http://127.0.0.1:3000',
    },
    {
      command:
        'pnpm --filter @bla-amor/backoffice exec vite preview --host 127.0.0.1 --port 5173 --strictPort',
      url: 'http://127.0.0.1:5173',
    },
    {
      command:
        'pnpm --filter @bla-amor/pos exec vite preview --host 127.0.0.1 --port 5174 --strictPort',
      url: 'http://127.0.0.1:5174',
    },
  ],
});
