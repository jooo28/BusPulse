const { defineConfig } = require('@playwright/test');

const API_PORT = 3200;

// Runs the production frontend build against the real backend with a throwaway
// in-memory database. Run `npm run build` first.
module.exports = defineConfig({
  testDir: './e2e',
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', locale: 'en-US', trace: 'off' },
  webServer: [
    {
      command: 'node server.js',
      url: `http://localhost:${API_PORT}/health/ready`,
      env: {
        PORT: String(API_PORT),
        NODE_ENV: 'development',
        LOG_LEVEL: 'warn',
        DATABASE_URL: 'memory://',
        ADMIN_PASSWORD: 'e2e-only-password',
        FRONTEND_URL: 'http://localhost:4173',
        // Closed port: tests must never contact the public Nominatim or OSRM servers.
        ROUTING_URL: 'http://127.0.0.1:9',
        NOMINATIM_URL: 'http://127.0.0.1:9',
        PAGE_ACCESS_TOKEN: '',
        APP_SECRET: '',
      },
    },
    {
      command: 'npm run preview -w frontend',
      url: 'http://localhost:4173',
      env: { BACKEND_URL: `http://localhost:${API_PORT}` },
    },
  ],
});
