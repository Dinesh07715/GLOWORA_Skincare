import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';
/** Runs against its own database (glowora_e2e), never the one in .env. Build the web and admin apps first. */
const chrome = '/opt/pw-browsers/chromium', launchOptions = existsSync(chrome) ? { executablePath: chrome } : {};
export default defineConfig({
  testDir: 'e2e', timeout: 60_000, expect: { timeout: 10_000 }, workers: 3, retries: 0, reporter: [['list']],
  use: { baseURL: 'http://localhost:3000', trace: 'retain-on-failure', launchOptions, reducedMotion: 'reduce', actionTimeout: 10_000 } as any,
  webServer: [
    { command: 'node e2e/serve-api.mjs', url: 'http://localhost:4000/health', timeout: 180_000, reuseExistingServer: false },
    { command: 'npm start -w @glowora/web', url: 'http://localhost:3000/icon.svg', timeout: 60_000 }, { command: 'npm start -w @glowora/admin', url: 'http://localhost:3001/login', timeout: 60_000 },
  ],
  projects: [
    { name: 'sign-in', testMatch: /setup\.ts/ },
    { name: 'desktop', testMatch: /.*\.spec\.ts/, testIgnore: /phone/, use: { ...devices['Desktop Chrome'] }, dependencies: ['sign-in'] },
    { name: 'phone', testMatch: /phone\.spec\.ts/, use: { ...devices['Pixel 7'] }, dependencies: ['sign-in'] },
  ],
});
