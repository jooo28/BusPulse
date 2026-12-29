import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { startTestServer, waitFor } from './helpers.js';

async function openStream(url) {
  const controller = new AbortController();
  const response = await fetch(`${url}/api/stream`, { signal: controller.signal });
  const events = [];
  (async () => {
    let buffer = '';
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
      buffer += chunk;
      const parts = buffer.split('\n\n');
      buffer = parts.pop();
      for (const part of parts) {
        const event = /^event: (.*)$/m.exec(part)?.[1];
        if (event) events.push({ event, data: JSON.parse(/^data: (.*)$/m.exec(part)[1]) });
      }
    }
  })().catch(() => {});
  return { events, contentType: response.headers.get('content-type'), close: () => controller.abort() };
}

describe('public API', () => {
  let server, token;
  const keys = {};
  before(async () => {
    server = await startTestServer();
    token = await server.signIn();
    for (const id of ['alpha', 'beta', 'gamma', 'delta']) {
      keys[id] = await server.addBus(token, { id, name: `Bus ${id}` });
    }
  });
  after(() => server.close());
  const send = (id, lat, lng, extra = '') => server.request(`/gps?lat=${lat}&lng=${lng}&key=${keys[id]}${extra}`);

  it('keeps the original endpoints working with no data', async () => {
    assert.match((await server.request('/')).body.status, /BUSPULSE is running/);
    const { body } = await server.request('/api/location');
    assert.deepEqual([body.lat, body.lng, body.speed, body.timestamp], [null, null, 0, null]);
  });

  it('tracks several buses independently and derives status from age', async () => {
    await Promise.all([send('alpha', 23.1, 91.1), send('beta', 23.2, 91.2), send('gamma', 23.3, 91.3)]);
    await server.ageLastFix('beta', 300);
    await server.ageLastFix('gamma', 3600);
    const { body } = await server.request('/api/buses');
    const byId = Object.fromEntries(body.buses.map((bus) => [bus.id, bus]));
    assert.deepEqual(
      ['alpha', 'beta', 'gamma', 'delta'].map((id) => byId[id].status),
      ['online', 'stale', 'offline', 'waiting'],
    );
    assert.equal(byId.beta.location.lat, 23.2);
    assert.equal(byId.delta.location, null);

    const overview = (await server.request('/api/overview')).body;
    assert.deepEqual(overview.counts, { total: 4, online: 1, stale: 1, offline: 1, waiting: 1 });
    assert.equal(overview.updatesLast24h, 3);
    assert.equal(overview.recent.length, 3);
  });

  it('serves the original /api/location shape for the newest or a chosen bus', async () => {
    assert.equal((await server.request('/api/location')).body.lat, 23.1);
    assert.equal((await server.request('/api/location?bus=gamma')).body.lat, 23.3);
    assert.equal((await server.request('/api/location?bus=missing')).status, 404);
  });

  it('streams a snapshot, then updates and removals', async () => {
    const stream = await openStream(server.url);
    assert.match(stream.contentType, /text\/event-stream/);
    await waitFor(() => stream.events.length === 1, 'snapshot');
    assert.equal(stream.events[0].data.buses.length, 4);

    await send('alpha', 23.15, 91.15);
    const update = await waitFor(() => stream.events.find((item) => item.event === 'update'), 'update');
    assert.equal(update.data.id, 'alpha');
    assert.equal(update.data.location.lat, 23.15);

    await server.request('/api/admin/buses/delta', { method: 'DELETE', token });
    const removal = await waitFor(() => stream.events.find((item) => item.event === 'remove'), 'removal');
    assert.equal(removal.data.id, 'delta');
    stream.close();
  });

  it('looks up place names once per area and language, identifying itself', async () => {
    const place = (id, lang) => server.request(`/api/buses/${id}/place?lang=${lang}`);
    const [first, second] = await Promise.all([place('beta', 'en'), place('beta', 'en')]);
    assert.equal(first.body.name, 'Shekherchar, Madhabdi, Narsingdi');
    assert.equal(second.body.name, first.body.name);
    assert.equal((await place('beta', 'bn')).body.name, 'শেখেরচর, মাধবদী, নরসিংদী');
    await place('beta', 'bn');
    const { nominatim } = server.stub.calls;
    assert.equal(nominatim.length, 2);
    assert.match(nominatim[0].headers['user-agent'], /buspulse/);
    assert.ok(nominatim[1].at - nominatim[0].at >= 45, 'requests are spaced out');
  });

  it('backs off when Nominatim refuses, and still answers', async () => {
    server.stub.behaviour.nominatimStatus = 429;
    const before = server.stub.calls.nominatim.length;
    assert.equal((await server.request('/api/buses/gamma/place')).body.name, null);
    assert.equal((await server.request('/api/buses/gamma/place')).body.name, null);
    assert.equal(server.stub.calls.nominatim.length, before + 1);
  });

  it('allows only configured origins', async () => {
    const origin = async (value) =>
      (await server.request('/api/buses', { headers: { Origin: value } })).headers.get('access-control-allow-origin');
    assert.equal(await origin('https://bus.example.com'), 'https://bus.example.com');
    assert.equal(await origin('https://evil.example'), null);
  });

  it('sends old tracking links to the web app', async () => {
    assert.equal((await server.request('/track')).headers.get('location'), 'https://bus.example.com/live');
    assert.equal((await server.request('/track?bus=alpha')).headers.get('location'), 'https://bus.example.com/bus/alpha');
    const hostile = await server.request(`/track?bus=${encodeURIComponent('../../evil')}`);
    assert.equal(hostile.headers.get('location'), 'https://bus.example.com/bus/..%2F..%2Fevil');
  });

  it('reports health and answers unknown paths with JSON', async () => {
    assert.equal((await server.request('/health')).status, 200);
    assert.equal((await server.request('/health/ready')).body.database, 'ok');
    const missing = await server.request('/nope');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'not_found');
    assert.equal(missing.headers.get('x-powered-by'), null);
    assert.ok(missing.headers.get('content-security-policy'));
  });

  it('reports minute by minute when each bus was heard from, and only tracked buses', async () => {
    const token = await server.signIn();
    const key = await server.addBus(token, { id: 'pulse', name: 'Pulse' });
    await server.addBus(token, { id: 'silent', name: 'Silent' });
    const at = (seconds) => new Date(Date.now() - seconds * 1000).toISOString();
    for (const [seconds, kmh] of [[70, 20], [100, 40], [1210, 30], [7000, 50]]) {
      await server.request(`/gps?key=${key}&lat=23.8&lng=90.6&speed_kph=${kmh}&time=${at(seconds)}`);
    }
    const { body } = await server.request('/api/activity?minutes=60');
    assert.equal(body.minutes, 60);
    assert.deepEqual(body.buses.pulse, [{ age: 20, updates: 1, speedKmh: 30 }, { age: 1, updates: 2, speedKmh: 30 }]);
    assert.equal(body.buses.silent, undefined);
    assert.equal((await server.request('/api/activity?minutes=9999')).status, 400);
    await server.request('/api/admin/buses/pulse', { method: 'PUT', token, body: { name: 'Pulse', trackingEnabled: false } });
    assert.equal((await server.request('/api/activity')).body.buses.pulse, undefined);
  });
});

describe('without a separate web app', () => {
  it('serves the simple passenger page itself', async (t) => {
    const server = await startTestServer({ FRONTEND_URL: '' });
    t.after(() => server.close()); // Also when a check fails; an open server would hang the run.
    const page = await server.request('/track');
    assert.equal(page.status, 200);
    assert.match(page.text, /EVERY BUS\. EVERY MOMENT\./);
    assert.equal((await server.request('/track-assets/track.js')).status, 200);
  });
});
