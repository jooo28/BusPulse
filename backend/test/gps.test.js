import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { startTestServer } from './helpers.js';

describe('GPS endpoint', () => {
  let server, token, key, otherKey;
  before(async () => {
    server = await startTestServer();
    token = await server.signIn();
    key = await server.addBus(token, { id: 'bus-one', name: 'Bus One' });
    otherKey = await server.addBus(token, { id: 'bus-two', name: 'Bus Two' });
  });
  after(() => server.close());

  const send = (query, options) => server.request(`/gps?${new URLSearchParams(query)}`, options);
  const busOne = async () => (await server.request('/api/buses/bus-one')).body;

  it('accepts the original GPSLogger URL once a key is added', async () => {
    const { status, body } = await send({ lat: '23.460', lng: '91.187', speed: '10', key });
    assert.equal(status, 200);
    assert.equal(body.status, 'ok');
    assert.deepEqual(Object.keys(body.location), ['lat', 'lng', 'speed', 'timestamp']);
    assert.equal(body.location.speed, 36, 'speed arrives in m/s and is stored in km/h');
    assert.equal((await busOne()).status, 'online');
  });

  it('rejects missing, malformed and unknown keys without storing anything', async () => {
    const before = (await busOne()).location;
    for (const bad of [{}, { key: 'nope' }, { key: `bt_${'a'.repeat(32)}` }]) {
      const { status } = await send({ lat: '1', lng: '1', ...bad });
      assert.equal(status, 401);
    }
    assert.deepEqual((await busOne()).location, before);
  });

  it('accepts the key as a bearer token, a header, basic auth or a form field', async () => {
    const position = 'lat=23.5&lng=91.2';
    const basic = Buffer.from(`bus-one:${key}`).toString('base64');
    for (const headers of [{ Authorization: `Bearer ${key}` }, { 'X-Device-Key': key }, { Authorization: `Basic ${basic}` }]) {
      assert.equal((await server.request(`/gps?${position}`, { headers })).status, 200);
    }
    const form = await server.request('/gps', {
      method: 'POST', body: `${position}&key=${key}`, headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    assert.equal(form.status, 200);
  });

  it('does not let one bus report for another', async () => {
    const { status } = await send({ lat: '23', lng: '91', bus: 'bus-one', key: otherKey });
    assert.equal(status, 403);
  });

  it('rejects coordinates that are not real positions', async () => {
    const bad = [
      { lat: '23' }, { lat: 'abc', lng: '91' }, { lat: '23abc', lng: '91' }, { lat: '91', lng: '91' },
      { lat: '23', lng: '181' }, { lat: 'NaN', lng: '91' }, { lat: '0', lng: '0' }, { lat: '', lng: '' },
    ];
    for (const query of bad) assert.equal((await send({ ...query, key })).status, 400, JSON.stringify(query));
    assert.equal((await server.request(`/gps?lat=23&lat=24&lng=91&key=${key}`)).status, 400);
  });

  it('keeps a location whose extra readings are unusable', async () => {
    const { status } = await send({ lat: '23.1', lng: '91.1', speed: 'null', batt: '', dir: '999', acc: '-1', key });
    assert.equal(status, 200);
    const { location } = await busOne();
    assert.equal(location.lat, 23.1);
    assert.equal(location.speedKmh, null);
    assert.equal(location.heading, null);
  });

  it('prefers %SPD_KPH and drops impossible speeds', async () => {
    await send({ lat: '23.1', lng: '91.1', speed: '10', speed_kph: '41.5', key });
    assert.equal((await busOne()).location.speedKmh, 41.5);
    await send({ lat: '23.1', lng: '91.1', speed: '300', key });
    assert.equal((await busOne()).location.speedKmh, null);
  });

  it('stores an offline backlog without moving the bus backwards', async () => {
    await send({ lat: '23.9', lng: '91.9', key });
    const old = new Date(Date.now() - 30 * 60_000).toISOString();
    const { body } = await send({ lat: '22.2', lng: '90.2', time: old, key });
    assert.equal(body.latest, false);
    assert.equal((await busOne()).location.lat, 23.9);
    const { points } = (await server.request('/api/buses/bus-one/history?minutes=60')).body;
    assert.equal(points[0].lat, 22.2, 'history is in time order');
    assert.equal(points.at(-1).lat, 23.9);
  });

  it('accepts a resent fix without duplicating it', async () => {
    const time = new Date(Date.now() - 5 * 60_000).toISOString();
    for (let i = 0; i < 2; i += 1) assert.equal((await send({ lat: '24', lng: '90', time, key: otherKey })).status, 200);
    assert.equal((await server.request('/api/buses/bus-two/history')).body.points.length, 1);
  });

  it('never dates a location in the future', async () => {
    const { body } = await send({ lat: '23.9', lng: '91.9', timestamp: String(Math.floor(Date.now() / 1000) + 86_400), key });
    assert.ok(new Date(body.location.timestamp) <= new Date());
  });

  it('refuses locations while tracking is paused, and hides the bus', async () => {
    await server.request('/api/admin/buses/bus-two', { method: 'PUT', token, body: { name: 'Bus Two', trackingEnabled: false } });
    assert.equal((await send({ lat: '23', lng: '91', key: otherKey })).status, 403);
    assert.equal((await server.request('/api/buses/bus-two')).status, 404);
    assert.equal((await server.request('/api/buses/bus-two/history')).status, 404);
  });

  it('stops accepting a replaced key at once', async () => {
    const { body } = await server.request('/api/admin/buses/bus-one/device-key', { method: 'POST', token });
    assert.equal((await send({ lat: '23', lng: '91', key })).status, 401);
    assert.equal((await send({ lat: '23', lng: '91', key: body.deviceKey })).status, 200);
    key = body.deviceKey;
  });

  it('limits rejected attempts without blocking the real driver', async () => {
    let status;
    for (let i = 0; i < 35; i += 1) ({ status } = await send({ lat: '1', lng: '1', key: 'wrong' }));
    assert.equal(status, 429);
    assert.equal((await send({ lat: '23', lng: '91', key })).status, 200);
  });
});
