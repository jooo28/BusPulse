import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const backend = process.env.BACKEND_URL ?? 'http://localhost:3000';
// `vite preview` sends the same security headers as Vercel, so problems with
// the Content-Security-Policy show up in the end-to-end tests.
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
const securityHeaders = Object.fromEntries(
  vercel.headers.filter(({ source }) => source === '/(.*)').flatMap(({ headers }) => headers.map(({ key, value }) => [key, value])),
);

const proxy = { '/api': backend, '/gps': backend };

/** Social networks need a full image address. Vercel provides the domain by itself during a build. */
const siteUrl = process.env.VITE_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
const socialMetadata = {
  name: 'social-metadata',
  transformIndexHtml: (html: string) => {
    if (!siteUrl) return html;
    const base = siteUrl.replace(/\/+$/, '');
    return html.replace('content="/social.png"', `content="${base}/social.png"`).replace('<meta property="og:type"', `<meta property="og:url" content="${base}/" />\n    $&`);
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), socialMetadata],
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 4173, strictPort: true, proxy, headers: securityHeaders },
  test: { environment: 'jsdom', include: ['test/**/*.test.{ts,tsx}'] },
});
