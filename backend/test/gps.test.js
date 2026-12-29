import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createPositionRepository } from '../src/repositories/positions.js';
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

  it('never publishes what a phone recorded during a pause, even when it is resent later', async () => {
    const phoneKey = await server.addBus(token, { id: 'bus-home', name: 'Bus Home' });
    const setTracking = (trackingEnabled) =>
      server.request('/api/admin/buses/bus-home', { method: 'PUT', token, body: { name: 'Bus Home', trackingEnabled } });
    const fixAt = (lat, time) => send({ lat, lng: '90.5', time: new Date(time).toISOString(), key: phoneKey });
    const shown = async () => (await server.request('/api/buses/bus-home/history')).body.points.map((point) => point.lat);

    await fixAt('23.1', Date.now() - 60_000);
    await setTracking(false);
    const duringPause = Date.now();
    assert.equal((await fixAt('23.2', duringPause)).status, 403);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await setTracking(true);

    const resent = await fixAt('23.2', duringPause);
    assert.equal(resent.status, 200, 'a success, so that GPSLogger stops resending');
    assert.deepEqual(resent.body, { status: 'ignored', bus: 'bus-home', latest: false, reason: 'recorded_while_paused' });
    const { rows } = await server.db.query("SELECT lat FROM positions WHERE bus_id = 'bus-home'");
    assert.deepEqual(rows.map((row) => row.lat), [23.1], 'not even stored');
    assert.equal((await server.request('/api/buses/bus-home')).body.location.lat, 23.1);

    await setTracking(true); // Saving other details is not a new start.
    await new Promise((resolve) => setTimeout(resolve, 20));
    const afterResume = Date.now();
    await setTracking(true);
    assert.equal((await fixAt('23.3', afterResume)).body.latest, true);
    assert.deepEqual(await shown(), [23.1, 23.3]);
  });

  it('refuses a location that was let in just before the pause took effect', async () => {
    const positions = createPositionRepository(server.db);
    const fix = { lat: 23, lng: 90, speedKmh: null, heading: null, accuracyM: null, battery: null, recordedAt: new Date(), receivedAt: new Date() };
    await server.addBus(token, { id: 'bus-off', name: 'Bus Off', trackingEnabled: false });
    assert.deepEqual(await positions.record('bus-off', fix), { isStored: false, isLatest: false });
    assert.deepEqual(await positions.record('bus-deleted', fix), { isStored: false, isLatest: false });
  });

  it('stores a very inaccurate location without showing it as the place of the bus', async () => {
    const phoneKey = await server.addBus(token, { id: 'bus-vague', name: 'Bus Vague' });
    const at = (secondsAgo) => new Date(Date.now() - secondsAgo * 1000).toISOString();
    const vague = await send({ lat: '24.5', lng: '91.5', acc: '3000', time: at(40), key: phoneKey });
    assert.deepEqual([vague.status, vague.body.status, vague.body.latest], [200, 'ok', false]);
    assert.equal((await server.request('/api/buses/bus-vague')).body.status, 'waiting', 'no place is better than a wrong one');

    assert.equal((await send({ lat: '23.1', lng: '90.1', acc: '500', time: at(30), key: phoneKey })).body.latest, true, 'the limit itself is accepted');
    assert.equal((await send({ lat: '24.5', lng: '91.5', acc: '500.1', time: at(20), key: phoneKey })).body.latest, false);
    assert.equal((await server.request('/api/buses/bus-vague')).body.location.lat, 23.1);
    assert.equal((await send({ lat: '23.2', lng: '90.2', time: at(10), key: phoneKey })).body.latest, true, 'accuracy is optional');

    const { points } = (await server.request('/api/buses/bus-vague/history')).body;
    assert.deepEqual(points.map((point) => point.lat), [23.1, 23.2], 'the trail does not jump');
    const { recent } = (await server.request('/api/overview')).body;
    assert.ok(recent.every((update) => update.lat !== 24.5));
    const { rows } = await server.db.query("SELECT count(*)::int AS total FROM positions WHERE bus_id = 'bus-vague'");
    assert.equal(rows[0].total, 4);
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
