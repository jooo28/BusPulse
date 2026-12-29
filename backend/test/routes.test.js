import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { pathLength, routeProgress, trackDirection } from '../src/services/route-geometry.js';
import { startTestServer, waitFor } from './helpers.js';

const STOP_NAMES = ['Dhaka', 'Bhulta', 'Madhabdi', 'Panchdona', 'Shaheprotap', 'Narsingdi'];
const STOP_NAMES_BN = ['ঢাকা', 'ভুলতা', 'মাধবদী', 'পাঁচদোনা', 'সাহেপ্রতাপ', 'নরসিংদী'];

describe('the Dhaka–Narsingdi route', () => {
  let server, token, route;
  before(async () => {
    server = await startTestServer();
    token = await server.signIn();
    ({ routes: [route] } = (await server.request('/api/routes')).body);
  });
  after(() => server.close());
  const call = (method, path, body) => server.request(`/api/admin${path}`, { method, body, token });
  const busNow = async (id) => (await server.request(`/api/buses/${id}`)).body;
  const nameOf = (id) => route.stops.find((stop) => stop.id === id)?.name;

  it('is the only route in a new database, with its six stops in order', async () => {
    const { body } = await server.request('/api/routes');
    assert.equal(body.routes.length, 1);
    assert.equal(route.id, 'dhaka-narsingdi');
    assert.deepEqual([route.origin, route.destination, route.nameBn], ['Dhaka', 'Narsingdi', 'ঢাকা – নরসিংদী']);
    assert.deepEqual(route.stops.map((stop) => stop.name), STOP_NAMES);
    assert.deepEqual(route.stops.map((stop) => stop.nameBn), STOP_NAMES_BN);
    assert.equal(new Set(route.stops.map((stop) => stop.id)).size, 6);
    const { rows } = await server.db.query('SELECT position FROM route_stops ORDER BY position');
    assert.deepEqual(rows.map((row) => row.position), [1, 2, 3, 4, 5, 6]);
  });

  it('follows a road, not straight lines, and passes every stop in order', () => {
    const metres = route.stops.map((stop) => stop.pathMetres);
    assert.deepEqual(metres, [...metres].sort((a, b) => a - b));
    assert.ok(route.path.length > 500);
    assert.ok(Math.abs(pathLength(route.path) - metres.at(-1)) < 5);
    const straight = pathLength(route.stops.map((stop) => [stop.lat, stop.lng]));
    assert.ok(metres.at(-1) > straight * 1.05, 'the road is longer than the straight lines');
    for (const stop of route.stops) {
      const nearest = Math.min(...route.path.map((point) => pathLength([point, [stop.lat, stop.lng]])));
      assert.ok(nearest < 150, `${stop.name} is ${Math.round(nearest)} m from the road`);
    }
  });

  it('reports the next stop and road distance only after real movement, in both directions', async () => {
    const keys = {
      out: await server.addBus(token, { id: 'out', name: 'Out', routeId: route.id }),
      home: await server.addBus(token, { id: 'home', name: 'Home', routeId: route.id }),
    };
    let minutesAgo = 9;
    const drive = (id, share) => {
      const [lat, lng] = route.path[Math.round(share * (route.path.length - 1))];
      minutesAgo -= 1;
      const time = new Date(Date.now() - minutesAgo * 60_000).toISOString();
      return server.request(`/gps?key=${keys[id]}&lat=${lat}&lng=${lng}&time=${time}`);
    };
    await drive('out', 0.5);
    const first = (await busNow('out')).progress;
    assert.deepEqual([first.direction, first.nextStop, first.destination], [null, null, null]);
    await drive('out', 0.55);
    await drive('home', 0.55);
    await drive('home', 0.5);

    const out = await busNow('out');
    const home = await busNow('home');
    assert.equal(out.progress.direction, 'outbound');
    assert.equal(nameOf(out.progress.destination.id), 'Narsingdi');
    assert.equal(home.progress.direction, 'return');
    assert.equal(nameOf(home.progress.destination.id), 'Dhaka');
    const next = route.stops.findIndex((stop) => stop.id === out.progress.nextStop.id);
    assert.equal(route.stops[next - 1].id, out.progress.previousStopId);
    assert.ok(out.progress.nextStop.metres < out.progress.destination.metres);

    await server.request(`/gps?key=${keys.out}&lat=23.60&lng=90.50`);
    assert.equal((await busNow('out')).progress, null, 'no distance once the bus is off the road');
    await drive('home', 0.45);
    await server.ageLastFix('home', 7200);
    assert.equal((await busNow('home')).progress, null, 'no next stop from an old location');
  });

  it('keeps stop IDs and the road when only names change, and asks again when a stop moves', async () => {
    const calls = server.stub.calls.routing;
    const before = calls.length;
    const renamed = route.stops.map((stop, index) => (index === 1 ? { ...stop, name: 'Bhulta Gausia' } : stop));
    const kept = (await call('PUT', `/routes/${route.id}`, { ...route, stops: renamed })).body.route;
    assert.deepEqual(kept.stops.map((stop) => stop.id), route.stops.map((stop) => stop.id));
    assert.deepEqual(kept.path, route.path);
    assert.equal(calls.length, before);

    const swapped = [route.stops[0], route.stops[2], route.stops[1], ...route.stops.slice(3)];
    const moved = (await call('PUT', `/routes/${route.id}`, { ...route, stops: swapped })).body.route;
    assert.deepEqual(moved.stops.map((stop) => stop.id), swapped.map((stop) => stop.id));
    assert.equal(calls.length, before + 1);
    assert.equal(moved.path.length, 11, 'five legs with one bend each');
    assert.equal((await busNow('out')).progress, null);

    const shorter = (await call('PUT', `/routes/${route.id}`, { ...route, stops: route.stops.slice(0, 5) })).body.route;
    assert.equal(shorter.stops.length, 5);
  });

  it('saves the route without a road when routing fails, and never invents one', async () => {
    server.stub.behaviour.routingStatus = 503;
    const stops = [{ name: 'A', lat: 23.7, lng: 90.4 }, { name: 'Unmapped' }, { name: 'B', lat: 23.8, lng: 90.5 }];
    const input = { id: 'other', name: 'Other', origin: 'A', destination: 'B', stops };
    const created = await call('POST', '/routes', input);
    assert.equal(created.status, 201);
    assert.equal(created.body.route.path, null);
    assert.equal(created.body.route.stops[0].pathMetres, null);

    server.stub.behaviour.routingStatus = 200;
    const retried = (await call('PUT', '/routes/other', { ...input, stops: created.body.route.stops })).body.route;
    assert.equal(retried.path.length, 3);
    assert.equal(retried.stops[1].pathMetres, null);
    assert.ok(retried.stops[2].pathMetres > 0);
    assert.equal((await call('PUT', '/routes/missing', input)).status, 404);
  });

  it('tells open apps when routes change', async () => {
    const version = async () => (await server.request('/api/buses')).body.routesVersion;
    const before = await version();
    await call('DELETE', '/routes/other');
    await waitFor(async () => (await version()) !== before, 'a new routes version');
  });
});

describe('route progress', () => {
  const stops = [0, 5000, 9000].map((pathMetres, index) => ({ id: index + 1, pathMetres }));

  it('names the stop the bus is at and the one after it', () => {
    assert.deepEqual(routeProgress(stops, 4900, 1), {
      metres: 4900, atStopId: 2, previousStopId: 1, direction: 'outbound', nextStop: { id: 3, metres: 4100 }, destination: { id: 3, metres: 4100 },
    });
    assert.deepEqual(routeProgress(stops, 5100, -1).nextStop, { id: 1, metres: 5100 });
  });
  it('has no next stop at the end of the line', () => {
    assert.equal(routeProgress(stops, 8950, 1).nextStop, null);
    assert.equal(routeProgress(stops, 40, -1).nextStop, null);
  });
  it('ignores GPS noise, notices a turn, and starts again after a long silence', () => {
    const start = trackDirection({ direction: null, anchor: null }, 1000, NaN);
    assert.deepEqual(start, { direction: null, anchor: 1000 });
    const moving = trackDirection(start, 1400, 30_000);
    assert.deepEqual(moving, { direction: 1, anchor: 1400 });
    assert.deepEqual(trackDirection(moving, 1250, 30_000), moving);
    assert.deepEqual(trackDirection(moving, 1050, 30_000), { direction: -1, anchor: 1050 });
    assert.deepEqual(trackDirection(moving, 6000, 45 * 60_000), { direction: null, anchor: 6000 });
    assert.deepEqual(trackDirection(moving, null, 30_000), moving);
  });
});
