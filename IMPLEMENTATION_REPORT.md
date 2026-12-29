# Implementation report

BUSPULSE 1.0.0. This report describes the project as it was before its first public release: at that point it **had not been deployed or pushed**, and no outside service had been changed. It was built in its own folder; the original project was not touched.

## What was built

- **Brand:** name, tagline, mark, colours, type, icons, social image, page titles, loading, empty and error states. See [docs/BRAND_IDENTITY.md](docs/BRAND_IDENTITY.md).
- **Web app:** every page rebuilt with a new structure, a new design system and two themes, plus route pages. See [UI_REFINEMENT_REPORT.md](UI_REFINEMENT_REPORT.md).
- **Backend additions:** `GET /api/activity`, `progress.metres`, and the brand in the bot's replies and the `/track` page.

## Features kept

| Feature | Status |
|---|---|
| `GET /gps` for GPSLogger, device keys, GPS validation | Unchanged |
| Speed conversion: `speed` in m/s, `speed_kph` in km/h | Unchanged, tested |
| Many buses, routes, stops, 7-day history, live stream with polling fallback | Unchanged |
| Next stop and distance left from movement along the road | Unchanged |
| Admin sign-in; buses, routes, stops, assignment, keys, pausing, system status | Same functions, new screens |
| Messenger webhook, Bangla and English keywords, signature check | Unchanged; replies carry the new name |
| `/track`, `/api/location`, `/`, `/health`, `/health/ready` | Same addresses and fields |
| Environment variables, migrations, `node server.js` | Unchanged; `VITE_SITE_URL` is new and optional |

## Architecture changes

- `Dashboard` became `Operations`. Its address is still `/dashboard`, so saved links work.
- Two shared drawings, `Corridor` (the route line) and `SignalStrip`, use server data only.
- The draggable phone panel, count tiles and plate markers were removed with the old design.
- Package names are now `buspulse`, `@buspulse/backend` and `@buspulse/frontend`. Database tables, key format and API fields kept their names.

## The Dhaka – Narsingdi route: what was checked

| Question | Finding |
|---|---|
| Real stop positions | Bus stands and terminals in OpenStreetMap, listed with their IDs in `backend/migrations/003_dhaka_narsingdi_route.sql` |
| Order | The six stops come in the requested order along the road: 0, 18.3, 32.7, 37.6, 41.0 and 42.2 km |
| Road connection | OSRM connects every pair, with no U-turn. Each stop is within 28 m of a road |
| Detour for Madhabdi | None. The old bus stand is on the N2, 2 m from the fastest line. OpenStreetMap's newer "Madhabdi Bus Stop" was not used: it is on the Dhaka-bound side, which would add 1.4 km for a U-turn |
| Panchdona | The bus stop at the highway junction is used. The "Panchdona Bus Stand" in OpenStreetMap is about 2 km away, on the Ghorashal road |
| Geometry | 609 road points. Saving the same stops through the running app gave exactly the same line from OSRM |

**Choices to confirm:** Dhaka starts at Sayedabad Bus Terminal, and Narsingdi ends at the bus station on New Bus Stand Road, about 2 km before the town centre. Buses that take another way out of Dhaka, such as through Kanchpur or Purbachal, are shown as away from the route until they join it. Someone who knows the route should check the stops on the map.

**Database:** stops moved from a JSON column to a `route_stops` table, with a permanent ID and a position number. Existing routes are carried over. Buses keep their route, and positions keep their bus, through foreign keys as before.

## Tests

Run on Node.js 22, Linux, after the final change.

**Passed**

| Check | Result |
|---|---|
| Backend tests on the embedded database: units, API, GPS keys, many buses, routes, database, Messenger webhook, security | 66 of 66 |
| The same tests on PostgreSQL 16 | 66 of 66 |
| Frontend tests: live data, route line, signal, languages, formatting | 23 of 23 |
| Browser tests in Chromium, on the production build with Vercel's security headers | 20 of 20 |
| ESLint, TypeScript, production build | No errors |
| Accessibility and layout: 192 scans | No findings |
| Web app and API on separate origins: CORS, live stream; another origin is refused | Works |
| Render's build command in a clean copy, production mode, PostgreSQL 16: refuses to start without secrets, keeps data after a restart, stops cleanly | Works |
| Upgrading a database from the first schema | Routes, stops and buses kept |
| Real OpenStreetMap tiles, Nominatim names and OSRM roads in the running app | Work |
| `npm audit`; search for secrets in files and history | 0; none |

**Failed:** none. **Skipped:** none.

**Could not be done here,** because they need accounts, devices or people:

- Real deployments on Render, Vercel and Neon. `render.yaml` and `vercel.json` were not read by the platforms themselves.
- Real Messenger messages. Tests use a local stand-in for Meta's API, with real signature checks.
- A real phone or a real bus. Test positions were points on the stored road, sent through the real GPS endpoint. The address format was checked against GPSLogger's source.
- Safari, Firefox and screen readers.
- The GitHub workflow. Its commands were run locally, but not on GitHub.

To repeat the backend tests on your own PostgreSQL (each run uses temporary schemas and removes them):

```bash
TEST_DATABASE_URL=postgres://user:password@localhost:5432/dbname npm test -w backend
```

## Known limitations

- There is one admin account, not separate users with roles.
- Live updates assume one backend instance.
- No arrival time estimates; the project does not guess where a bus will be.
- Tracking needs GPSLogger over HTTP. Hardware trackers such as the GT06N use raw TCP, which Render's web services do not accept.
- One road line serves both directions. On the way back, distances can differ slightly from the road actually driven.
- OSRM's public server has no guarantee. If it is down, routes still save, without a new line.
- The Bangla text should be read by a native speaker before launch.

## Left for you to do

1. Create the Neon database, the Render service and the Vercel project, with the settings in [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#everything-you-have-to-set-by-hand).
2. Check the first and last stop of the route with someone who knows it.
3. Register each bus and paste its address into GPSLogger. Phones set up for the original bot need a new address.
4. Connect Messenger, and ask Meta to approve `pages_messaging`.
5. Check `TRUST_PROXY` under **Admin → System** after deploying.
6. Ask a native Bangla speaker to read the interface, and check that the name BUSPULSE is free to use.
