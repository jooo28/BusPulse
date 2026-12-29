import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { ADMIN_PASSWORD, startTestServer } from './helpers.js';

const ADMIN_ENDPOINTS = [
  ['GET', '/session'], ['POST', '/logout'], ['GET', '/buses'], ['POST', '/buses'], ['PUT', '/buses/x1'],
  ['DELETE', '/buses/x1'], ['POST', '/buses/x1/device-key'], ['GET', '/routes'], ['POST', '/routes'],
  ['PUT', '/routes/x1'], ['DELETE', '/routes/x1'], ['GET', '/monitoring'],
];

describe('admin API', () => {
  let server, token;
  before(async () => {
    server = await startTestServer();
    token = await server.signIn();
  });
  after(() => server.close());
  const call = (method, path, body) => server.request(`/api/admin${path}`, { method, body, token });

  it('requires a session on every endpoint', async () => {
    for (const [method, path] of ADMIN_ENDPOINTS) {
      for (const bad of [undefined, 'made-up-token']) {
        const { status } = await server.request(`/api/admin${path}`, { method, token: bad });
        assert.equal(status, 401, `${method} ${path}`);
      }
    }
  });

  it('manages routes and buses end to end', async () => {
    const stops = [{ name: 'Velanagar', nameBn: 'ভেলানগর', lat: 23.4607, lng: 91.1809 }, { name: 'Madhabdi' }];
    const route = { id: 'test-route', name: 'Test route', origin: 'Narsingdi', destination: 'Dhaka', stops };
    assert.equal((await call('POST', '/routes', route)).status, 201);
    const created = await call('POST', '/buses', { id: 'ne-01', name: 'Narsingdi Express', routeId: route.id, aliases: ['ce'] });
    assert.equal(created.status, 201);
    assert.match(created.body.deviceKey, /^bt_/);

    const shown = (await server.request('/api/buses/ne-01')).body;
    assert.equal(shown.route.destination, 'Dhaka');
    assert.equal(shown.route.stops[0].nameBn, 'ভেলানগর');
    assert.equal(shown.status, 'waiting');
    assert.equal(shown.location, null);

    const renamed = await call('PUT', '/buses/ne-01', { name: 'Narsingdi Express 2', routeId: route.id });
    assert.equal(renamed.body.bus.name, 'Narsingdi Express 2');
    assert.equal((await call('GET', '/routes')).body.routes.find((item) => item.id === route.id).busCount, 1);

    assert.equal((await call('DELETE', `/routes/${route.id}`)).status, 204);
    assert.equal((await server.request('/api/buses/ne-01')).body.route, null, 'deleting a route keeps its buses');
    assert.equal((await call('DELETE', '/buses/ne-01')).status, 204);
    assert.equal((await call('DELETE', '/buses/ne-01')).status, 404);
  });

  it('reports invalid and conflicting input clearly', async () => {
    const invalid = await call('POST', '/buses', { id: 'Bad Id!', name: '' });
    assert.equal(invalid.status, 400);
    assert.deepEqual(invalid.body.error.details.map((item) => item.field).sort(), ['id', 'name']);
    await call('POST', '/buses', { id: 'dup', name: 'A' });
    assert.equal((await call('POST', '/buses', { id: 'dup', name: 'B' })).status, 409);
    assert.equal((await call('POST', '/buses', { id: 'no-route', name: 'B', routeId: 'missing' })).status, 400);
    const halfStop = { id: 'r1', name: 'R', origin: 'A', destination: 'B', stops: [{ name: 'S', lat: 23 }] };
    assert.equal((await call('POST', '/routes', halfStop)).status, 400);
    const broken = await server.request('/api/admin/login', { method: 'POST', body: '{oops' });
    assert.equal(broken.status, 400);
    assert.equal(broken.body.error.code, 'bad_request');
  });

  it('treats SQL in input as text', async () => {
    const name = `x'); DROP TABLE buses; --`;
    assert.equal((await call('POST', '/buses', { id: 'sqli', name })).body.bus.name, name);
    assert.equal((await server.request(`/api/buses/${encodeURIComponent("' OR 1=1 --")}`)).status, 404);
    assert.equal((await call('GET', '/buses')).status, 200);
  });

  it('never exposes device keys or admin-only fields', async () => {
    const adminView = (await call('GET', '/buses')).text;
    const publicView = (await server.request('/api/buses')).text;
    assert.doesNotMatch(adminView + publicView, /hash|bt_/i);
    assert.doesNotMatch(publicView, /deviceKeyHint|battery|aliases/);
  });

  it('ends the session on logout', async () => {
    const temporary = await server.signIn();
    await server.request('/api/admin/logout', { method: 'POST', token: temporary });
    assert.equal((await server.request('/api/admin/session', { token: temporary })).status, 401);
  });

  it('rejects expired sessions and sessions from an old password', async () => {
    const expired = await server.signIn();
    await server.db.query(`UPDATE admin_sessions SET expires_at = now() - interval '1 second' WHERE token_hash <> 'x'`);
    assert.equal((await server.request('/api/admin/session', { token: expired })).status, 401);
    const oldPassword = await server.signIn();
    await server.db.query(`UPDATE admin_sessions SET credential_tag = 'tag-of-an-older-password'`);
    assert.equal((await server.request('/api/admin/session', { token: oldPassword })).status, 401);
    token = await server.signIn();
  });

  it('reports operational state', async () => {
    const { body } = await call('GET', '/monitoring');
    assert.equal(body.messenger.checksSignatures, true);
    assert.ok(body.database.latencyMs >= 0);
  });

  it('locks out password guessing', async () => {
    const attempt = (password) =>
      server.request('/api/admin/login', { method: 'POST', body: { username: 'admin', password } });
    assert.equal((await attempt('wrong password')).status, 401);
    for (let i = 0; i < 10; i += 1) await attempt('wrong password');
    assert.equal((await attempt(ADMIN_PASSWORD)).status, 429);
  });
});
