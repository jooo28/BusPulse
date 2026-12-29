import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import pg from 'pg';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDatabase } from '../src/db.js';
import { createLogger } from '../src/logger.js';
import { migrate } from '../src/migrate.js';

export const ADMIN_PASSWORD = 'correct horse battery';
export const APP_SECRET = 'test-app-secret';
export const VERIFY_TOKEN = 'test-verify-token';

async function listen(handler) {
  const server = createServer(handler).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

/** Answers like OSRM: each leg bends through one point that is not on the straight line. */
function osrmAnswer(pathname) {
  const points = pathname.split('/').at(-1).split(';').map((pair) => pair.split(',').map(Number));
  const legs = points.slice(1).map((end, index) => {
    const start = points[index];
    const bend = [(start[0] + end[0]) / 2 + 0.01, (start[1] + end[1]) / 2];
    return { steps: [{ geometry: { coordinates: [start, bend] } }, { geometry: { coordinates: [bend, end] } }, { geometry: { coordinates: [end, end] } }] };
  });
  return { code: 'Ok', routes: [{ legs }], waypoints: points.map((location) => ({ location, distance: 5 })) };
}

/** Stands in for Nominatim, OSRM and the Graph API, which tests must never contact. */
async function startExternalStub() {
  const calls = { nominatim: [], routing: [], graph: [] };
  /** graphFailures: one entry per coming Graph call, a status or 'disconnect'. */
  const behaviour = { nominatimStatus: 200, routingStatus: 200, graphFailures: [] };
  const { server, url } = await listen(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const target = new URL(req.url, 'http://stub');
    res.setHeader('Content-Type', 'application/json');
    if (target.pathname === '/reverse') {
      calls.nominatim.push({ query: Object.fromEntries(target.searchParams), headers: req.headers, at: Date.now() });
      res.statusCode = behaviour.nominatimStatus;
      const isBengali = target.searchParams.get('accept-language').startsWith('bn');
      return res.end(JSON.stringify({
        address: isBengali
          ? { village: 'শেখেরচর', town: 'মাধবদী', state_district: 'নরসিংদী' }
          : { village: 'Shekherchar', town: 'Madhabdi', state_district: 'Narsingdi' },
      }));
    }
    if (target.pathname.startsWith('/route/v1/driving/')) {
      calls.routing.push(target.pathname);
      res.statusCode = behaviour.routingStatus;
      return res.end(JSON.stringify(osrmAnswer(target.pathname)));
    }
    calls.graph.push({ path: target.pathname, token: target.searchParams.get('access_token'), body: JSON.parse(body) });
    const failure = behaviour.graphFailures.shift();
    if (failure === 'disconnect') return req.socket.destroy();
    res.statusCode = failure ?? 200;
    return res.end('{}');
  });
  return { calls, behaviour, url, close: () => server.close() };
}

/** Fresh database per server: in-memory, or a throwaway schema on TEST_DATABASE_URL. */
async function createTestDatabase(logger) {
  const baseUrl = process.env.TEST_DATABASE_URL;
  if (!baseUrl) return createDatabase('memory://', logger);
  const schema = `test_${randomBytes(6).toString('hex')}`;
  const setup = new pg.Client(baseUrl);
  await setup.connect();
  await setup.query(`CREATE SCHEMA ${schema}`);
  const url = new URL(baseUrl);
  url.searchParams.set('options', `-c search_path=${schema}`);
  const db = await createDatabase(url.href, logger);
  return {
    ...db,
    async close() {
      await db.close();
      await setup.query(`DROP SCHEMA ${schema} CASCADE`);
      await setup.end();
    },
  };
}

export async function startTestServer(env = {}) {
  const stub = await startExternalStub();
  const config = loadConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    ADMIN_PASSWORD,
    APP_SECRET,
    VERIFY_TOKEN,
    PAGE_ACCESS_TOKEN: 'test-page-token',
    FRONTEND_URL: 'https://bus.example.com',
    GRAPH_API_BASE: stub.url,
    NOMINATIM_URL: stub.url,
    ROUTING_URL: stub.url,
    NOMINATIM_INTERVAL_MS: '50',
    ...env,
  });
  const logger = createLogger(config);
  const db = await createTestDatabase(logger).catch((error) => {
    stub.close(); // an open server would keep the test process alive
    throw error;
  });
  await migrate(db);
  const { app, close } = createApp({ config, db, logger });
  const { server, url } = await listen(app);

  const request = async (path, { method = 'GET', body, headers = {}, token } = {}) => {
    const response = await fetch(url + path, {
      method,
      redirect: 'manual',
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const text = await response.text();
    const isJson = response.headers.get('content-type')?.includes('json');
    return { status: response.status, headers: response.headers, text, body: isJson ? JSON.parse(text) : null };
  };

  return {
    url,
    db,
    stub,
    request,
    async signIn() {
      const { body } = await request('/api/admin/login', {
        method: 'POST', body: { username: 'admin', password: ADMIN_PASSWORD },
      });
      return body.token;
    },
    async addBus(token, bus) {
      const { body, status, text } = await request('/api/admin/buses', { method: 'POST', token, body: bus });
      if (status !== 201) throw new Error(text);
      return body.deviceKey;
    },
    /** Moves a bus's last fix into the past, as if its phone went quiet. */
    ageLastFix: (id, seconds) =>
      db.query(`UPDATE buses SET last_recorded_at = now() - make_interval(secs => $2) WHERE id = $1`, [id, seconds]),
    async close() {
      close();
      server.closeAllConnections();
      server.close();
      stub.close();
      await db.close();
    },
  };
}

export async function waitFor(check, message = 'condition', timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Timed out waiting for ${message}`);
}
