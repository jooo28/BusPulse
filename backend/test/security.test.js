import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { describe, it } from 'node:test';
import { createLiveFeed } from '../src/services/live-feed.js';
import { createMessengerBot } from '../src/services/messenger/bot.js';
import { startTestServer, waitFor } from './helpers.js';

const STREAM_REQUEST = 'GET /api/stream HTTP/1.1\r\nHost: test\r\n\r\n';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('live connections', () => {
  it('frees the place of a visitor who leaves while the stream is being prepared', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const token = await server.signIn();
    const { query } = server.db;
    let started = 0;
    // As slow as a hosted database, so the visitor is gone before the answer is ready.
    server.db.query = async (...args) => {
      started += 1;
      await wait(100);
      return query(...args);
    };
    const visitor = connect(new URL(server.url).port, '127.0.0.1', () => visitor.write(STREAM_REQUEST));
    await waitFor(() => started > 0, 'the snapshot query');
    visitor.destroy();
    await wait(600);
    server.db.query = query;
    assert.equal((await server.request('/api/admin/monitoring', { token })).body.liveViewers, 0);
  });

  it('drops a visitor who stops reading instead of storing updates without end', async (t) => {
    const feed = createLiveFeed();
    let stalled;
    const server = createServer((req, res) => {
      stalled = res;
      feed.subscribe(res, {});
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const visitor = connect(server.address().port, '127.0.0.1', () => visitor.write(STREAM_REQUEST));
    visitor.pause();
    t.after(() => {
      visitor.destroy();
      feed.close();
      server.close();
    });
    await waitFor(() => feed.size === 1, 'the subscription');
    let mostStored = 0;
    for (let update = 0; update < 1000; update += 1) {
      feed.publish('snapshot', { filler: 'x'.repeat(20_000) });
      mostStored = Math.max(mostStored, stalled.writableLength);
    }
    assert.equal(feed.size, 0);
    assert.ok(mostStored < 2_000_000, `${mostStored} bytes were stored`);
  });
});

describe('requests without credentials', () => {
  it('refuses Messenger events in production when APP_SECRET is missing', async (t) => {
    const server = await startTestServer({
      NODE_ENV: 'production', DATABASE_URL: 'postgres://unused', APP_SECRET: '', PAGE_ACCESS_TOKEN: '',
    });
    t.after(() => server.close());
    const response = await server.request('/webhook', { method: 'POST', body: { object: 'page', entry: [] } });
    assert.equal(response.status, 403);
  });

  it('limits the service pages that query the database, but not the health check', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const statuses = [];
    for (let count = 0; count < 160; count += 1) {
      statuses.push((await server.request('/')).status, (await server.request('/health/ready')).status);
    }
    assert.equal(statuses.filter((status) => status === 200).length, 300);
    assert.equal(statuses.at(-1), 429);
    assert.equal((await server.request('/health')).status, 200);
  });

  it('answers a NUL character as bad input, not as a server fault', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    for (const path of ['/api/buses/%00', '/api/location?bus=%00']) {
      const { status, body } = await server.request(path);
      assert.deepEqual([status, body.error.code], [400, 'invalid_text'], path);
    }
  });
});

describe('logs', () => {
  it('never contain the page token, even when Meta repeats it in an error', async (t) => {
    const token = 'made-up-page-token';
    const logged = [];
    t.mock.method(globalThis, 'fetch', async () =>
      Response.json({ error: { code: 190, message: `Malformed access token ${token}` } }, { status: 400 }));
    const bot = createMessengerBot({
      config: { PAGE_ACCESS_TOKEN: token, GRAPH_API_BASE: 'http://stub', GRAPH_API_VERSION: 'v25.0' },
      buses: { list: async () => [] },
      logger: { error: (entry) => logged.push(entry) },
    });
    await bot.handleEvent({ sender: { id: 'user' }, message: { mid: 'm1', text: 'help' } });
    assert.deepEqual(logged, [{ status: 400, code: 190, reason: 'Malformed access token [redacted]' }]);
  });
});
