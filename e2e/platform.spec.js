const { test, expect } = require('@playwright/test');

const API = 'http://localhost:3200';
const PASSWORD = 'e2e-only-password';
const BLANK_TILE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mPU2/PfAAAF5gKQe5VqVQAAAABJRU5ErkJggg==', 'base64');

// One operator and passenger journey, in order, on one database.
test.describe.configure({ mode: 'serial' });

let gpsUrl;
let route;
/** A point on the stored road, by share of its length in points. */
const roadPoint = (share) => {
  const [lat, lng] = route.path[Math.round(share * (route.path.length - 1))];
  return { LAT: String(lat), LON: String(lng) };
};
const STOPS = ['Dhaka', 'Bhulta', 'Madhabdi', 'Panchdona', 'Shaheprotap', 'Narsingdi'];
const STOPS_BN = ['ঢাকা', 'ভুলতা', 'মাধবদী', 'পাঁচদোনা', 'সাহেপ্রতাপ', 'নরসিংদী'];
const problems = [];

test.beforeEach(async ({ page }) => {
  await page.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ contentType: 'image/png', body: BLANK_TILE }));
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of 401/.test(message.text())) problems.push(message.text());
  });
});
test.afterEach(() => expect(problems.splice(0)).toEqual([]));

const sendFix = async (request, fix) => {
  const url = Object.entries(fix)
    .reduce((text, [name, value]) => text.replace(`%${name}`, value), gpsUrl.replace('http://localhost:4173', API))
    .replace('%TIME', new Date().toISOString());
  const response = await request.get(url);
  expect(response.status()).toBe(200);
};

async function signIn(page) {
  await page.goto('/admin');
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

test('visitors see an honest empty state before any bus exists', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/BUSPULSE/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('EVERY BUS. EVERY MOMENT.');
  await expect(page.getByText('No bus is reporting right now')).toBeVisible();
  await expect(page.locator('.bus-pin, .bus-on-line')).toHaveCount(0);
  for (const path of ['/live', '/dashboard']) {
    await page.goto(path);
    await expect(page.getByText('No buses registered yet')).toBeVisible();
  }
  await page.goto('/routes/dhaka-narsingdi');
  await expect(page.getByText('No buses on this route yet')).toBeVisible();
});

test('the landing page leads to live tracking and to the route', async ({ page }) => {
  await page.goto('/');
  await page.locator('main').getByRole('link', { name: 'Open live tracking' }).first().click();
  await expect(page).toHaveURL(/\/live$/);
  await page.goBack();
  await page.getByRole('link', { name: 'See the route' }).click();
  await expect(page).toHaveURL(/\/routes\/dhaka-narsingdi$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dhaka to Narsingdi');
});

test('the map shows the Dhaka–Narsingdi road and its six stops, in both languages', async ({ page, request }) => {
  route = (await (await request.get(`${API}/api/routes`)).json()).routes[0];
  await page.goto('/live');
  await expect(page.locator('path.route-road')).toHaveCount(1);
  const labels = page.locator('.route-stop-label');
  await expect(labels).toHaveText(STOPS);
  expect(await page.locator('.route-stop').evaluateAll((all) => all.map((stop) => stop.dataset.kind)))
    .toEqual(['start', 'stop', 'stop', 'stop', 'stop', 'end']);
  // The line is the stored road: far more corners than five straight legs would have.
  const corners = await page.locator('path.route-road').evaluate((line) => line.getAttribute('d').split('L').length);
  expect(corners).toBeGreaterThan(30);
  // West to east on screen, as the stops lie on the ground, except the bend at Panchdona.
  const x = await page.locator('.route-stop').evaluateAll((all) => all.map((stop) => stop.getBoundingClientRect().x));
  expect(x[0]).toBeLessThan(x[1]);
  expect(x[1]).toBeLessThan(x[2]);
  expect(x[5]).toBe(Math.max(...x));
  await page.getByRole('button', { name: 'বাংলা' }).click();
  await expect(labels).toHaveText(STOPS_BN);
});

test('route pages show the stops with real road distances', async ({ page }) => {
  await page.goto('/routes');
  await expect(page.getByRole('list', { name: 'Stops in order' }).getByRole('listitem')).toHaveText(STOPS.map((name) => new RegExp(`^${name}, `)));
  await page.getByRole('link', { name: 'Dhaka to Narsingdi' }).click();
  await expect(page).toHaveURL(/\/routes\/dhaka-narsingdi$/);
  await expect(page.locator('path.route-road')).toHaveCount(1);
  const rows = page.getByRole('table').first().getByRole('row');
  await expect(rows).toHaveCount(7);
  for (const [index, stop] of route.stops.entries()) {
    await expect(rows.nth(index + 1)).toContainText(stop.name);
    if (index > 0) await expect(rows.nth(index + 1)).toContainText(`${Number((stop.pathMetres / 1000).toFixed(1))} km`);
  }
  // On the straightened line, every stop stands at its share of the road.
  const marks = await page.locator('ol .stop-mark').evaluateAll((all) => all.map((mark) => { const box = mark.getBoundingClientRect(); return box.x + box.width / 2; }));
  const length = route.stops.at(-1).pathMetres;
  route.stops.forEach((stop, index) =>
    expect(marks[index]).toBeCloseTo(marks[0] + (marks[5] - marks[0]) * (stop.pathMetres / length), 0));
});

test('an unknown route or page is explained', async ({ page }) => {
  await page.goto('/routes/nope');
  await expect(page.getByText('This route does not exist')).toBeVisible();
  await page.goto('/nope');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
});

test('a wrong password is refused', async ({ page }) => {
  await page.goto('/admin');
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill('not the password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Wrong username or password');
});

test('the operator adds a route and a bus, and gets a GPSLogger address', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Routes' }).click();
  await page.getByRole('button', { name: 'Add route' }).click();
  const routeForm = page.getByRole('dialog');
  await routeForm.getByRole('button', { name: 'Add route' }).click();
  await expect(routeForm.getByLabel('Name', { exact: true })).toBeFocused();
  await expect(routeForm.getByText('Enter this to continue').first()).toBeVisible();
  await routeForm.getByLabel('Name', { exact: true }).fill('Test route');
  await expect(routeForm.getByLabel('ID')).toHaveValue('test-route');
  await routeForm.getByLabel('From').fill('Gazipur');
  await routeForm.getByLabel('To', { exact: true }).fill('Bhulta');
  await routeForm.getByRole('button', { name: 'Add stop' }).click();
  await routeForm.getByLabel('Stop name').fill('Bhulta');
  await routeForm.getByLabel('Latitude').fill('23.7846');
  await routeForm.getByRole('button', { name: 'Add route' }).click();
  await expect(routeForm.getByText('Enter both coordinates, or neither')).toBeVisible();
  await routeForm.getByLabel('Longitude').fill('90.5653');
  await routeForm.getByRole('button', { name: 'Add route' }).click();
  await expect(page.getByText('Test route saved')).toBeVisible();
  await expect(page.getByRole('row', { name: /Test route.*Not mapped/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Dhaka – Narsingdi.*42 km/ })).toBeVisible();

  // Two mapped stops need the road; when it cannot be loaded the operator is told so.
  await page.getByRole('button', { name: 'Edit: Test route' }).click();
  await routeForm.getByRole('button', { name: 'Add stop' }).click();
  await routeForm.getByLabel('Stop name').nth(1).fill('Madhabdi');
  await routeForm.getByLabel('Latitude').nth(1).fill('23.8531');
  await routeForm.getByLabel('Longitude').nth(1).fill('90.6707');
  await routeForm.getByRole('button', { name: 'Move up: Madhabdi' }).click();
  await expect(routeForm.getByLabel('Stop name').first()).toHaveValue('Madhabdi');
  await routeForm.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText(/Test route saved, but the road could not be loaded/)).toBeVisible();
  await page.getByRole('button', { name: 'Delete: Test route' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('row', { name: /Test route/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Buses' }).click();
  await page.getByRole('button', { name: 'Register bus' }).click();
  const busForm = page.getByRole('dialog');
  await busForm.getByLabel('Name', { exact: true }).fill('Bus Narsingdi');
  await busForm.getByLabel('Number plate').fill('নরসিংদী-ব ১১-০১২৩');
  await expect(busForm.getByLabel('Route')).toHaveValue('dhaka-narsingdi');
  await busForm.getByRole('button', { name: 'Register bus' }).click();
  // The secret key stays masked until asked for, and leaving without it warns.
  await expect(page.getByTestId('gps-url')).toContainText('key=••••');
  await expect(page.getByTestId('gps-url')).not.toContainText('bt_');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('alert')).toContainText('You have not copied the address');
  await page.getByRole('button', { name: 'Show key' }).click();
  gpsUrl = await page.getByTestId('gps-url').innerText();
  expect(gpsUrl).toContain('lat=%LAT&lng=%LON');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('No GPS yet')).toBeVisible();
});

test('the map follows real GPS updates without reloading', async ({ page, request }) => {
  await sendFix(request, { ...roadPoint(0.3), SPD: '10', DIR: '90', ACC: '5', BATT: '80' });
  await page.goto('/live');
  await expect(page.getByLabel('Filter by status').getByRole('option', { name: 'Live (1)' })).toBeAttached();
  await expect(page.getByRole('button', { name: 'Bus Narsingdi', exact: true }).first()).toBeVisible();
  await expect(page.getByText('Live connection')).toBeVisible();
  await page.getByRole('region', { name: 'Buses' }).getByRole('button', { name: /Bus Narsingdi/ }).click();
  await expect(page).toHaveURL(/bus=bus-narsingdi/);
  const panel = page.getByRole('complementary', { name: 'Bus Narsingdi' }).filter({ visible: true });
  await expect(panel.getByText('36 km/h')).toBeVisible();
  const coordinates = (share) => { const [lat, lng] = route.path[Math.round(share * (route.path.length - 1))]; return `${lat.toFixed(5)}, ${lng.toFixed(5)}`; };
  await expect(panel.getByText(coordinates(0.3))).toBeVisible();
  await expect(panel.getByText('The next stop appears once the bus has moved')).toBeVisible();
  await expect(panel.getByText('Distance left')).toHaveCount(0);

  await page.evaluate(() => (window.isSamePage = true));
  await sendFix(request, { ...roadPoint(0.6), SPD: '15', DIR: '270', ACC: '5', BATT: '79' });
  await expect(panel.getByText('54 km/h')).toBeVisible();
  await expect(panel.getByText(coordinates(0.6))).toBeVisible();
  const { progress } = await (await request.get(`${API}/api/buses/bus-narsingdi`)).json();
  expect(progress.direction).toBe('outbound');
  const nextName = route.stops.find((stop) => stop.id === progress.nextStop.id).name;
  await expect(panel.locator('dl')).toContainText(`Next stop${nextName}`);
  await expect(panel.locator('dl')).toContainText(/Narsingdi \d/);
  expect(await page.evaluate(() => window.isSamePage)).toBe(true);
  await expect(page.locator('.bus-pin')).toHaveAttribute('data-status', 'online');

  await page.goBack();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Buses' }).getByText(/^(At|Between) /)).toBeVisible();

  // The straightened route shows the same bus at the same share of the road.
  await page.goto('/routes/dhaka-narsingdi');
  const onLine = page.locator('.bus-on-line');
  await expect(onLine).toHaveAttribute('data-status', 'online');
  const centre = (locator) => locator.evaluate((part) => { const box = part.getBoundingClientRect(); return box.x + box.width / 2; });
  const [start, end] = [await centre(page.locator('ol .stop-mark').first()), await centre(page.locator('ol .stop-mark').last())];
  expect((await centre(onLine.locator('svg')) - start) / (end - start)).toBeCloseTo(progress.metres / route.stops.at(-1).pathMetres, 2);
});

test('buses can be found by stop, filtered by status, and cleared', async ({ page }) => {
  await page.goto('/live');
  await page.getByLabel('Find a bus').fill('madhabdi');
  await expect(page).toHaveURL(/\/live\?q=madhabdi/);
  const rows = page.getByRole('region', { name: 'Buses' }).getByRole('button', { name: 'Bus Narsingdi' });
  await expect(rows).toHaveCount(1);
  await page.getByLabel('Find a bus').fill('bogura');
  await expect(page.getByText('No matching bus')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search and filters' }).click();
  await expect(rows).toHaveCount(1);
  await page.goto('/dashboard');
  await page.getByRole('button', { name: /^Offline\s*0$/ }).click();
  await expect(page.getByLabel('Filter by status')).toHaveValue('offline');
  await expect(page.getByText('No matching bus')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search and filters' }).click();
  await page.getByLabel('Route', { exact: true }).selectOption('No route');
  await expect(page.getByText('No matching bus')).toBeVisible();
  await page.getByLabel('Route', { exact: true }).selectOption('Dhaka – Narsingdi');
  await expect(page.getByRole('row', { name: /Bus Narsingdi.*Live/ })).toBeVisible();
});

test('missing map tiles are reported, and buses still show', async ({ page }) => {
  await page.unroute(/tile\.openstreetmap\.org/);
  let isUp = false;
  await page.route(/tile\.openstreetmap\.org/, (route) =>
    isUp ? route.fulfill({ contentType: 'image/png', body: BLANK_TILE }) : route.fulfill({ contentType: 'text/plain', body: 'down' }));
  await page.goto('/live');
  await expect(page.getByText('Map background unavailable')).toBeVisible();
  await expect(page.locator('.bus-pin-tag')).toBeVisible();
  isUp = true;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Map background unavailable')).toHaveCount(0);
});

test('when the server is down the page says so, and recovers on retry', async ({ page }) => {
  let isUp = false;
  await page.route(/\/api\//, (request) => (isUp ? request.continue() : request.abort()));
  await page.goto('/live');
  await expect(page.getByRole('alert')).toContainText('Bus locations could not be loaded');
  isUp = true;
  await page.getByRole('alert').getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.bus-pin')).toHaveCount(1);
  const failures = problems.splice(0);
  expect(failures.filter((text) => !/ERR_FAILED/.test(text))).toEqual([]);
});

test('on a phone the dock navigates and a bus opens below a usable map', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const dock = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
  await expect(dock).toHaveCount(1);
  for (const [name, path] of [['Routes', '/routes'], ['Operations', '/dashboard'], ['Admin', '/admin'], ['Live', '/live']]) {
    await dock.getByRole('link', { name }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(dock.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
    await expect(dock).toBeInViewport({ ratio: 1 });
  }
  const map = page.getByRole('region', { name: 'Map of bus locations' });
  await page.getByRole('region', { name: 'Buses' }).getByRole('button', { name: 'Bus Narsingdi' }).click();
  const panel = page.getByRole('complementary', { name: 'Bus Narsingdi' }).filter({ visible: true });
  await expect(panel.getByText('54 km/h')).toBeInViewport();
  expect((await map.boundingBox()).height).toBeGreaterThan(250);
  await panel.getByRole('button', { name: 'Close and show all buses' }).click();
  await expect(panel).toHaveCount(0);
});

test('bus details show the route, stops and recent updates', async ({ page }) => {
  await page.goto('/track?bus=bus-narsingdi');
  await expect(page).toHaveURL(/\/bus\/bus-narsingdi$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bus Narsingdi');
  await expect(page.getByText('Dhaka – Narsingdi').first()).toBeVisible();
  await expect(page.getByRole('list', { name: 'Stops in order' }).getByRole('listitem').filter({ hasText: 'Madhabdi' })).toHaveCount(1);
  await expect(page.getByRole('row')).toHaveCount(3);
  await expect(page.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute('href', /q=23\.\d+,90\.\d+/);
});

test('map controls, the speed chart and sharing work', async ({ page, context }) => {
  await context.grantPermissions(['geolocation', 'clipboard-read', 'clipboard-write']);
  await context.setGeolocation({ latitude: 23.8, longitude: 90.57 });
  await page.goto('/live');
  await expect(page.locator('.bus-pin')).toHaveCount(1);
  const scale = page.locator('.leaflet-control-scale-line');
  const before = await scale.innerText();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(scale).not.toHaveText(before);
  await page.getByRole('button', { name: 'Show all buses' }).click();
  await expect(page.locator('.bus-pin')).toBeInViewport();
  await page.getByRole('button', { name: 'Show my location' }).click();
  await expect(page.getByText('You are here')).toBeVisible();

  await page.goto('/bus/bus-narsingdi');
  await expect(page.getByRole('img', { name: 'Speed over the last 2 hours. Highest: 54 km/h.' })).toBeVisible();
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('http://localhost:4173/bus/bus-narsingdi');
});

test('an unknown bus is explained', async ({ page }) => {
  await page.goto('/bus/nope');
  await expect(page.getByText('This bus is not being tracked')).toBeVisible();
});

test('operations counts buses, shows the last hour and lists updates', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page.getByText('2 updates in 24 hours')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Live\s*1$/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Heard from in [12] of the last 60 minutes$/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Bus Narsingdi.*Live/ })).toBeVisible();
});

test('language and theme choices persist', async ({ page }) => {
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'বাংলা' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('অপারেশন');
  await page.getByRole('button', { name: 'গাঢ় থিম চালু করুন' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('অপারেশন');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
  await page.getByRole('button', { name: 'হালকা থিম চালু করুন' }).click();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Operations');
});

for (const lang of ['en', 'bn']) {
  test(`nothing overflows sideways on any screen size (${lang})`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('lang', value), lang);
    for (const path of ['/', '/live', '/live?bus=bus-narsingdi', '/routes', '/routes/dhaka-narsingdi', '/bus/bus-narsingdi', '/dashboard', '/admin', '/nope']) {
      await page.goto(path);
      await expect(page.locator('main :is(h1, h2)').first()).toBeVisible();
      for (const width of [320, 390, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        // Polled: tables switch to their phone layout a moment after the resize.
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: `${path} at ${width}px` })
          .toBeLessThanOrEqual(0);
      }
    }
  });
}

test('pausing hides the bus from open maps at once, and deleting removes it', async ({ page, context }) => {
  const passenger = await context.newPage();
  await passenger.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ contentType: 'image/png', body: BLANK_TILE }));
  await passenger.goto('/live');
  await expect(passenger.locator('.bus-pin')).toHaveCount(1);

  await signIn(page);
  await page.getByRole('button', { name: 'Edit: Bus Narsingdi' }).click();
  await page.getByLabel('Tracking on').uncheck();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Bus Narsingdi saved')).toBeVisible();
  await expect(passenger.locator('.bus-pin')).toHaveCount(0);

  await expect(page.getByText('Tracking off')).toBeVisible();
  await page.getByRole('button', { name: 'Delete: Bus Narsingdi' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('row', { name: /Bus Narsingdi/ })).toBeVisible();
  await page.getByRole('button', { name: 'Delete: Bus Narsingdi' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Register your first bus')).toBeVisible();
  await page.getByRole('button', { name: 'System' }).click();
  await expect(page.getByText('Set PAGE_ACCESS_TOKEN')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
});
