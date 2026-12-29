import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig } from '../src/config.js';
import { createDatabase } from '../src/db.js';
import { redactUrl } from '../src/logger.js';
import { migrate } from '../src/migrate.js';

const production = { NODE_ENV: 'production', DATABASE_URL: 'postgres://db', ADMIN_PASSWORD: 'long enough password' };

describe('configuration', () => {
  it('refuses to start in production without its secrets', () => {
    assert.throws(() => loadConfig({ NODE_ENV: 'production' }), /DATABASE_URL.*\n.*ADMIN_PASSWORD/);
    assert.throws(() => loadConfig({ ...production, PAGE_ACCESS_TOKEN: 'x' }), /APP_SECRET/);
    assert.throws(() => loadConfig({ ...production, ADMIN_PASSWORD: 'short' }), /at least 12/);
    assert.equal(loadConfig(production).trustProxy, 1);
  });

  it('treats blank values as unset and normalises origins', () => {
    const config = loadConfig({ ...production, FRONTEND_URL: 'https://a.example/', CORS_ORIGINS: 'https://b.example/, ', VERIFY_TOKEN: '', TRUST_PROXY: '' });
    assert.deepEqual(config.corsOrigins.sort(), ['https://a.example', 'https://b.example']);
    assert.equal(config.VERIFY_TOKEN, undefined);
    assert.equal(config.trustProxy, 1);
  });

  it('keeps secrets out of logged URLs', () => {
    assert.equal(redactUrl('/gps?lat=1&key=bt_secret&x=2'), '/gps?lat=1&key=[redacted]&x=2');
    assert.doesNotMatch(redactUrl('/webhook?hub.verify_token=abc'), /abc/);
  });
});

describe('migrations', () => {
  it('apply once and can be run again', async () => {
    const db = await createDatabase('memory://');
    assert.deepEqual(await migrate(db), ['001_init.sql', '002_route_stops_and_paths.sql', '003_dhaka_narsingdi_route.sql', '004_tracking_since.sql']);
    assert.deepEqual(await migrate(db), []);
    await db.close();
  });
});
