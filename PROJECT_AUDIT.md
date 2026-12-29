# Project audit

Two audits: the starting point of BUSPULSE, checked against the source rather than the earlier reports, and the original bot below it. This repository's history starts at the first public release, so commits named here belong to the earlier development history and cannot be opened here.

## Part 1: the platform before BUSPULSE

Commit `2b9bbc8`: Express backend, React web app, PostgreSQL or PGlite, 59 backend, 19 frontend and 15 browser tests.

**Confirmed in the source, and kept:** GPS intake with device keys, many buses, routes and stops in the database, next stop from movement along the road, statuses by age, live stream with polling as the fallback, admin sign-in, rate limits, structured logs with secrets removed, health checks, migrations, the Messenger bot and its six original keywords, and the speed conversion from m/s to km/h.

| # | Found | Now |
|---|---|---|
| 1 | The product had a descriptive working name, no mark, no social image and a generic browser icon | BUSPULSE identity, icons, social image and metadata |
| 2 | Every page used one layout habit: a top bar, a list beside a map, and count tiles | New structure for every page, see [UI_REFINEMENT_REPORT.md](UI_REFINEMENT_REPORT.md) |
| 3 | A route had no page; its stops appeared only inside other pages | `/routes` and `/routes/:id` |
| 4 | Signal gaps, the thing operators look for, could only be read from a table of times | One hour of signal for each bus, from the new `/api/activity` |
| 5 | The server knew how far along the route a bus was, but did not publish it | `progress.metres`, used to draw buses on the route |
| 6 | The Bangla genitive was written as "ভুলতা-এর" | "ভুলতার", "সাহেপ্রতাপের" |
| 7 | Old names in package names, the bot's texts, the `/track` page and the Nominatim user agent | Replaced |

**Kept under the old name on purpose:** one constant in `backend/src/keys.js` that is mixed into the admin session check. It is never shown; changing it would only sign admins out.

## Part 2: the original bot

At commit `af74e69`: `server.js` (about 330 lines), `package.json` and `README.md`. There were no tests, lockfile or `.gitignore`.

### How it worked

- One Express 4 server. `GET /gps` stored a single location in a variable; `/api/location` returned it.
- `/track` was an HTML page inside a template string. It polled every 30 seconds and looked up the place name from each visitor's browser.
- `GET /webhook` verified the Messenger webhook. `POST /webhook` matched six keywords and replied with the location.
- Hosted on Render's free plan, configured with `PAGE_ACCESS_TOKEN`, `VERIFY_TOKEN` and `PORT`.
- `package.json` mentions a GT06N tracker. The first commit had a TCP server for that device, but it was removed before the last version, so it was not part of the working system.

### What worked, and was kept

GPSLogger over HTTP GET, webhook verification, all six keywords, bilingual help, Nominatim place names, the Google Maps link, the share link, `/`, `/track`, `/api/location`, and `node server.js` as the start command.

### Problems found

| # | Severity | Problem | Now |
|---|---|---|---|
| 1 | Critical | Anyone could post a location to `/gps` | Key for each bus |
| 2 | High | Webhook requests were not checked for Meta's signature, so anyone could make the bot send messages | Signature verified |
| 3 | High | **Speed was 3.6 times too low.** GPSLogger's `%SPD` is metres per second, but was shown as km/h (confirmed in GPSLogger's source) | Converted |
| 4 | High | An old location still showed "Live", hours later | Status comes from the age of the location |
| 5 | High | The location was lost at every restart, which is often on Render's free plan | PostgreSQL |
| 6 | High | Only one bus | Many buses and routes |
| 7 | Medium | A webhook call without `messaging` crashed the request, and only the first event of each batch was answered | Every event handled |
| 8 | Medium | Bad coordinates were accepted: `lat=abc` stored `NaN`, and `23abc` was read as 23 | Strict validation |
| 9 | Medium | The verify token had a default that is public in the repository | No default |
| 10 | Medium | Each visitor's browser called Nominatim every 30 seconds, against its usage policy, with a `User-Agent` header that browsers may ignore | One cached, rate-limited lookup on the server |
| 11 | Medium | Graph API `v18.0` dates from September 2023, beyond Meta's two-year support | Configurable, default `v25.0` |
| 12 | Medium | Two moderate advisories in the dependencies (`npm audit`) | None |
| 13 | Low | "business" matched the keyword "bus", and কোথায় typed with the single-character য় did not match | Whole words, Unicode normalisation |
| 14 | Low | The share link on `/track` was fixed to one Render address | Uses the current address |
| 15 | Low | Latitude or longitude of exactly 0 counted as "no location" | Checked properly |
| 16 | Low | No rate limits, security headers, health check, graceful shutdown or structured logs | Added |

Secrets: no real token was found in the files or the Git history, only placeholders and the default verify token.
