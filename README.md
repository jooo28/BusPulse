<p><img src="frontend/public/icon-192.png" alt="" width="72"></p>

# BUSPULSE

**EVERY BUS. EVERY MOMENT.**

BUSPULSE is an intelligent bus tracking and mobility platform designed to make public transportation more transparent, accessible, and connected through real-time GPS tracking. It serves Bangladesh, starting with the road from Dhaka to Narsingdi, in Bangla and English.

![The landing page: the route drawn to scale with the buses on it, above the live map](screenshots/01-landing-desktop-en-light.jpg)

```
GPSLogger on the driver's phone ──> backend (Render) ──> PostgreSQL
                                        │
                          ┌─────────────┴─────────────┐
                    web app (Vercel)          Facebook Messenger bot
```

**Replacing the earlier Messenger bot on Render?** Read [Upgrading](DEPLOYMENT_GUIDE.md#upgrading-the-existing-render-service) before you push to `main`: the server now needs a database, and each driver's phone needs a new address.

## What it does

| Page | Address | Shows |
|---|---|---|
| Landing | `/` | What the service is, the route with the buses on it now, the real live map, travel information |
| Live tracking | `/live` | The map first, with a departures-style board of every bus. Choosing a bus shows its place, speed, next stop, distance left, last update and accuracy |
| Routes | `/routes`, `/routes/:id` | Each route drawn to scale, its stops and road distances, its road on the map and the buses on it |
| Bus details | `/bus/:id` | One bus: identity, status, position on the route, driven trail, speed over 2 hours, GPS log, a link to share |
| Operations | `/dashboard` | Registered, live, delayed and offline buses, an hour of signal for each, route overview, GPS activity, search and filters |
| Admin | `/admin` | Sign-in, buses, routes and stops, route assignment, device keys, system status |

- A bus is **live** for 2 minutes after its last position, then **delayed**, and **offline** after 10. An old position is never shown as live.
- Every bus and number comes from the server. Without buses, pages say so; there is no demo data.
- Each bus has its own secret key, so nobody else can post a false location.
- A Facebook Messenger bot answers in Bangla and English.
- Light and dark themes, and Bangla and English on every page.

## Architecture

| Folder | What it holds |
|---|---|
| `server.js` | Starts the backend. Kept at the root so existing Render services keep working |
| `backend/src/http` | Endpoints: GPS, public API, admin API, Messenger webhook, original pages |
| `backend/src/services` | Tracking, live feed, routes by road, place names, Messenger bot |
| `backend/src/repositories` | Every SQL query |
| `backend/migrations` | Database schema, applied automatically at startup |
| `backend/public` | The original `/track` page, served when no web app is configured |
| `frontend/src` | React web app: `pages`, `components`, and `lib` for data, text and formatting |
| `docs/BRAND_IDENTITY.md` | Name, mark, colours, type and writing rules |
| `scripts` | Redraws the PNG icons and the social image from the mark |
| `e2e` | Browser tests of the whole system |
| `screenshots` | The current interface, taken from the running app. The buses in them are test data |

Locations reach the browser over Server-Sent Events. If the stream drops, the web app checks every 15 seconds until it returns.

**Stack:** Node.js, Express 5, PostgreSQL, Zod, Pino. React 19, Vite, TypeScript, Tailwind CSS 4, Leaflet with OpenStreetMap, Framer Motion, Lucide, and the Archivo and Anek Bangla typefaces.

## Run it on your computer

You need Node.js 22.12 or newer. You do not need to install a database. Run these in the project folder.

```bash
npm install
```

```bash
cp backend/.env.example backend/.env
```

Open `backend/.env` and set `ADMIN_PASSWORD` (12 characters or more). Then start both parts:

```bash
npm run dev
```

- Web app: http://localhost:5173
- Admin panel: http://localhost:5173/admin (username `admin`)
- Backend: http://localhost:3000

There are no demo buses. The Dhaka – Narsingdi route is already there. Choose **Register bus** in the admin panel and copy the address it shows. Replace the `%…` parts with numbers and open it to send a test location, for example `http://localhost:5173/gps?lat=23.8292&lng=90.6089&speed=8&key=YOUR_KEY`.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Backend and web app, restarting on changes |
| `npm start` | Backend only, as in production |
| `npm run build` | Type check and production build of the web app |
| `npm run lint` / `npm run typecheck` | Code checks |
| `npm test` | Backend and frontend tests |
| `npm run test:e2e` | Browser tests. Run `npm run build` first, and once `npx playwright install chromium` |
| `node scripts/brand-assets.mjs` | Redraw the icons and social image after changing the mark |
| `npm run db:migrate` | Apply database migrations without starting the server |
| `npm run check` | Lint, types, tests and build together |

## Environment variables

Copy `backend/.env.example` and `frontend/.env.example`. They describe every setting. The important ones:

| Variable | Where | Needed | Purpose |
|---|---|---|---|
| `NODE_ENV` | backend | production | Set to `production` |
| `DATABASE_URL` | backend | production | PostgreSQL connection string |
| `ADMIN_PASSWORD` | backend | production | Admin sign-in, 12 characters or more |
| `ADMIN_USERNAME` | backend | no | Default `admin` |
| `FRONTEND_URL` | backend | recommended | Web app address, for bot links, `/track` and CORS |
| `VERIFY_TOKEN` | backend | Messenger | Any secret text; the same one goes into Meta's webhook form |
| `PAGE_ACCESS_TOKEN` | backend | Messenger | Lets the bot reply |
| `APP_SECRET` | backend | Messenger | Proves requests come from Meta. Required in production with `PAGE_ACCESS_TOKEN` |
| `ROUTING_URL` | backend | no | OSRM server used when a route is saved. Default: OSRM's public server |
| `TRUST_PROXY` | backend | no | Number of proxies in front of the server. Default 1 in production |
| `VITE_API_URL` | frontend | production | Backend address |
| `VITE_SITE_URL` | frontend | no | Web app address for link previews. Vercel fills it in by itself |
| `VITE_MESSENGER_URL` | frontend | no | Adds Messenger links |

`VITE_` values are built into the web app and visible to everyone. Never put a secret in one.

## Database

- **Local:** leave `DATABASE_URL` empty. An embedded PostgreSQL-compatible database (PGlite) is stored in `backend/.data`.
- **Production:** any PostgreSQL 14 or newer. The [deployment guide](DEPLOYMENT_GUIDE.md#1-create-the-database) uses Neon's free tier.
- **Schema:** the files in `backend/migrations` run in order at startup, once each. To change the schema, add a new numbered file; never edit one that has been deployed.
- Location history is deleted after `POSITION_RETENTION_DAYS` (7).

## The Dhaka – Narsingdi route

| # | Stop | | OpenStreetMap place used | Latitude, longitude | By road |
|---|---|---|---|---|---|
| Start | Dhaka | ঢাকা | Sayedabad Bus Terminal | 23.7153498, 90.4275444 | 0 km |
| 1 | Bhulta | ভুলতা | Bhulta Bus Stand | 23.7845855, 90.5652836 | 18.3 km |
| 2 | Madhabdi | মাধবদী | Madhabdi Old Bus Stand | 23.8530553, 90.6706773 | 32.7 km |
| 3 | Panchdona | পাঁচদোনা | Panchdona Bus Stop | 23.8935487, 90.6648257 | 37.6 km |
| 4 | Shaheprotap | সাহেপ্রতাপ | Saheprotab bus station | 23.9097783, 90.6877195 | 41.0 km |
| End | Narsingdi | নরসিংদী | Bus station on New Bus Stand Road | 23.9123807, 90.6990185 | 42.2 km |

- **Where it is:** `backend/migrations/003_dhaka_narsingdi_route.sql` adds it once, when the server first starts. Changes made later in the admin panel are kept. The web app has no copy; it reads `GET /api/routes`.
- **The road line** came from OSRM, through the six stops in this order: Demra road, then the Dhaka–Sylhet Highway (N2), then Narsingdi Road. **Madhabdi needs no detour:** its old bus stand is on the N2.
- **To change it:** admin panel → **Routes** → edit. When a stop is added, moved or reordered, the server asks OSRM for the new road. If OSRM cannot answer, the route is saved with its stops but no line, and the panel says so. Saving again retries.
- **If your buses leave from another place in Dhaka,** such as Gulistan or Mohakhali, change the coordinates of the first stop.
- **Next stop** appears after a bus has moved 300 m along the road, because that is how the server learns its direction. It disappears when the bus leaves the road or its signal is more than 10 minutes old. No arrival times are estimated.

## Set up GPSLogger on the driver's phone

1. Install **GPSLogger for Android** by mendhak.
2. In the admin panel, choose **Register bus**, check that its route is Dhaka – Narsingdi, and choose **Copy address**. The key inside it is hidden on screen, and can be copied only this once.
3. In GPSLogger, open **Logging details → Log to custom URL**. Turn it on, paste the address into **URL**, keep the method as **GET**.
4. Under **Performance**, log every **30 seconds**.
5. Turn off battery optimisation for GPSLogger, then tap **Start logging**.

The address looks like this. GPSLogger fills in the `%` parts.

```
https://YOUR-BACKEND/gps?lat=%LAT&lng=%LON&speed=%SPD&dir=%DIR&acc=%ACC&batt=%BATT&time=%TIME&bus=BUS-ID&key=DEVICE-KEY
```

If a phone is lost or a key leaks, choose **Replace device key** (the key icon). The old key stops working at once.

## Set up Facebook Messenger

See [step 4 of the deployment guide](DEPLOYMENT_GUIDE.md#4-connect-facebook-messenger-optional). Passengers can send:

| Message | Reply |
|---|---|
| `location`, `where`, `bus`, `কোথায়`, `লোকেশন`, `বাস` | The bus, or a choice when there are several |
| A bus name, plate, other name or destination | That bus |
| `list`, `সব বাস` | Every bus with its status |
| Anything else | Short instructions |

## Put it on GitHub

The project is a Git repository on the branch `feat/buspulse`, with the full original history. **Nothing has been pushed.**

- **To your existing repository,** as a branch to review before merging:

  ```bash
  git remote add origin https://github.com/YOUR-NAME/YOUR-REPOSITORY.git
  ```

  ```bash
  git push -u origin feat/buspulse
  ```

- **To a new, empty repository:** add it as `origin` in the same way, then make this branch its `main`:

  ```bash
  git push -u origin feat/buspulse:main
  ```

- **From the bundle:** `BUSPULSE-Git-History.bundle` is the whole repository in one file.

  ```bash
  git clone -b feat/buspulse BUSPULSE-Git-History.bundle BUSPULSE
  ```

  In that clone, `origin` is the bundle. Point it at GitHub with `git remote set-url origin https://github.com/YOUR-NAME/YOUR-REPOSITORY.git`.

The ZIP file has no Git history. `.env` files are ignored by Git; check `git status` before every first push. GitHub then runs `.github/workflows/ci.yml`: every check and test, on each push and pull request. If the push is refused because of this file, your token needs the `workflow` permission.

Merging to `main` makes an existing Render service redeploy. Read [Upgrading](DEPLOYMENT_GUIDE.md#upgrading-the-existing-render-service) first.

## Deploy

[DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) covers Neon, **Render** (`render.yaml`) and **Vercel** (`vercel.json`) step by step.

## Troubleshooting

| Problem | What to do |
|---|---|
| Server stops with "Invalid environment configuration" | The lines below it name each variable to fix |
| GPSLogger gets `401` | The key is missing or was replaced. Create a new one in the admin panel |
| GPSLogger gets `403` | Tracking is paused for that bus, or the key belongs to another bus |
| Bus shows "Delayed" or "Offline" while driving | Check mobile data, battery optimisation and that logging is running |
| Web app says it could not load bus locations | Render's free server sleeps after 15 quiet minutes and takes about a minute to wake |
| It never loads, and the browser console mentions CORS | `FRONTEND_URL` must match the web app address exactly |
| Coordinates instead of a place name | Nominatim was unreachable or does not know the place. It is tried again after a minute |
| "The road could not be loaded" after saving a route | OSRM was unreachable, or a stop is more than 300 m from any road. Check the coordinates and save again |
| A bus shows no next stop | It has not moved 300 m yet, it is away from the route's road, or it has no route |
| Webhook verification fails | `VERIFY_TOKEN` must match Meta's form. Open the backend address first to wake it |
| Bot does not reply | Admin panel → System shows what is missing. Then check the Render logs |
| Many visitors see "Too many requests" | Admin panel → System shows your address as the server sees it. If it is not your public IP, raise `TRUST_PROXY` by 1 |

## More documents

[API](API_DOCUMENTATION.md), [Security](SECURITY.md), [Security audit](SECURITY_AUDIT.md), [Brand identity](docs/BRAND_IDENTITY.md), [Project audit](PROJECT_AUDIT.md), [Implementation report](IMPLEMENTATION_REPORT.md), [Interface report](UI_REFINEMENT_REPORT.md)

## License and credits

Free to use for personal and community projects. Built with [GPSLogger](https://github.com/mendhak/gpslogger), [OpenStreetMap](https://www.openstreetmap.org/copyright), [Nominatim](https://nominatim.org/), [OSRM](https://project-osrm.org/), [Leaflet](https://leafletjs.com/) and [Express](https://expressjs.com/).
