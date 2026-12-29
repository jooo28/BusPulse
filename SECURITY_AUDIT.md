# Security audit

Audit of BUSPULSE at commit `bb25be1`, 29 December 2026, with the fixes made on top of it. This repository's history starts at the first public release, so commits named here belong to the earlier development history and cannot be opened here.

**Result:** no hardcoded production credential was found, and none is exposed to the web app. The flagged names were false positives. The audit did find six real weaknesses that the scans had not reported: one medium, five low. All six are fixed and covered by tests.

This is a code review with local tests, made by the project's developer. It is not an independent penetration test or a certification.

## 1. The flagged findings

All of them are **false positives**.

| File | What was flagged | What it really is |
|---|---|---|
| `backend/src/config.js` | `ADMIN_PASSWORD`, `PAGE_ACCESS_TOKEN` | Names of environment variables in the validation schema. There is no default value. Production refuses to start without `ADMIN_PASSWORD`, with one under 12 characters, or with a page token but no `APP_SECRET` |
| `backend/src/index.js` | `ADMIN_PASSWORD` | Checks whether it is set, and logs a warning with the name only |
| `backend/src/http/admin-router.js` | `ADMIN_PASSWORD`, `PAGE_ACCESS_TOKEN` | Compares the password from the environment in constant time. The monitoring answer says only whether each Messenger setting exists, as true or false |
| `backend/src/services/messenger/bot.js` | `PAGE_ACCESS_TOKEN` | Reads the token from the configuration and sends it to Meta. A different weakness was found here, see finding 5 |
| `playwright.config.js` | `ADMIN_PASSWORD: 'e2e-only-password'`, `PAGE_ACCESS_TOKEN: ''` | Given only to the server that the browser tests start, which uses an in-memory database |
| `e2e/platform.spec.js` | `'e2e-only-password'` | Signs in to that same test server |
| `backend/test/config.test.js` | `'long enough password'`, `PAGE_ACCESS_TOKEN: 'x'` | Input for the test that production refuses to start without its secrets |
| `backend/test/helpers.js` | `'correct horse battery'`, `'test-page-token'` | Used by a server on 127.0.0.1 with a throwaway database. The token goes to a local stand-in for Meta |
| `frontend/src/lib/i18n.ts` | `ADMIN_PASSWORD` | Help text that tells the operator which variable to set |

### How a production credential travels

1. The operator enters it in Render. `render.yaml` holds the names with `sync: false`, so no values.
2. `loadConfig` in `config.js` reads it from the environment. Locally it can come from `backend/.env`, which Git ignores.
3. It stays in the memory of the backend: the password is compared at sign-in, the app secret checks signatures, and the page token is sent to Meta.
4. It never reaches the web app. The frontend reads only `VITE_` variables, all of them public addresses. The production build contains variable **names** in help texts, but no values.

No file outside the tests uses a test credential, and production code never loads the tests.

## 2. Confirmed weaknesses, all fixed

Each one was reproduced before the fix. Its test in `backend/test/security.test.js` failed before the fix and passes now.

| # | Severity | Weakness | Evidence before | Fix |
|---|---|---|---|---|
| 1 | Medium | A visitor who left while the live stream was being prepared kept a place for ever. At 1,000 places, live updates stop for everyone until a restart, and pages fall back to polling. No sign-in was needed | 200 of 200 places leaked with a 40 ms database delay | `live-feed.js` ignores a connection that is already closed |
| 2 | Low | A visitor who opened the stream but never read it made the server store every update in memory | 40 MB held for one connection after 2,000 large updates | `live-feed.js` drops a connection more than 1 MB behind. The browser reconnects by itself |
| 3 | Low | Without `APP_SECRET`, production accepted unsigned Messenger events. No reply could be sent, because a page token requires the secret, but strangers could trigger database and place-name lookups | `200 EVENT_RECEIVED` | `webhook-router.js` answers 403. Unsigned events work only in development |
| 4 | Low | `/` and `/health/ready` query the database but had no rate limit | 400 of 400 requests accepted | `site-router.js` applies the public limit of 300 a minute. `/health`, which Render uses, stays unlimited and does not touch the database |
| 5 | Low | Error text from Meta was logged unchanged, so an error that quotes the page token would write it to the log | Shown with a simulated answer, not a real one from Meta | `bot.js` removes the token before logging |
| 6 | Low | A NUL character in an address or name caused a server error (500) and an error log entry. Nothing was leaked | `500 internal_error` | `errors.js` answers 400 `invalid_text` |

## 3. What was reviewed without a finding

| Area | Result |
|---|---|
| Admin sign-in | The one password lives in the environment and is not stored in the database, so there is no password table to hash. Comparison is constant-time. 10 failures per address block sign-in for 15 minutes |
| Sessions | Random 256-bit tokens, stored only as SHA-256 hashes, 12 hours. Sign-out and a changed password end them |
| Authorization | Every admin endpoint after sign-in passes one session check. Device keys work for one bus only |
| CORS and CSRF | Only configured origins. No cookies are used, so a foreign site cannot act as the admin |
| SQL injection | Every value is a query parameter. Text built into queries consists only of constants in the code |
| Cross-site scripting | React escapes text, map labels use `textContent`, and there is no raw HTML. A Content-Security-Policy blocks inline scripts |
| Webhook | HMAC-SHA256 over the raw body, compared in constant time. The verification answer is plain text |
| Input | Zod on every body and query, a 100 KB limit, and coordinates and speeds checked for range |
| Errors | Clients get a general message, never a stack trace or database text |
| Outgoing requests | Addresses come from the configuration, not from visitors |
| `.gitignore`, env examples, `render.yaml`, `vercel.json`, CI | `.env` files are ignored, the examples hold no secrets, and there are no source maps in the build. The CI password belongs to a temporary database |

## 4. Scans after the fixes

| Scan | Result |
|---|---|
| gitleaks 8.28.0: files, all Git history, production build | No leaks |
| `npm audit`, all packages and production only | 0 known vulnerabilities |
| Semgrep 1.190.0: 432 JavaScript, TypeScript and secret rules, 118 files. Its default settings skip the test folders | 33 results, **0 confirmed**: 7 warnings and 26 style notes |

The 7 Semgrep warnings are false positives. Six are HTML text in `vite.config.ts` and `scripts/brand-assets.mjs`, which run only on the developer's machine or in the build with the project's own values. One is a regular expression in a browser test, built from fixed words.

`npm audit signatures` could not run, because its server was not reachable from the audit environment.

## 5. Tests after the fixes

| Check | Result |
|---|---|
| Lint, type check, production build | Pass |
| Backend tests, embedded database | 66 of 66 |
| Backend tests, PostgreSQL 16 | 66 of 66 |
| Frontend tests | 23 of 23 |
| Browser tests in Chromium | 20 of 20 |

None were skipped. One browser test, "nothing overflows sideways", failed once during the audit and stopped the two tests after it. It sometimes measured the page a few milliseconds before a table had switched to its phone layout; the page itself was correct. The test now waits for the layout to settle, and still fails if anything stays too wide.

The interface, features and route data were not changed.

## 6. Changed files

| File | Why |
|---|---|
| `backend/src/services/live-feed.js` | Findings 1 and 2 |
| `backend/src/http/webhook-router.js` | Finding 3 |
| `backend/src/http/site-router.js`, `backend/src/app.js` | Finding 4 |
| `backend/src/services/messenger/bot.js` | Finding 5 |
| `backend/src/errors.js` | Finding 6 |
| `backend/test/security.test.js` | New: 6 tests, one per finding |
| `e2e/platform.spec.js` | One test no longer fails by chance, see section 5 |
| `SECURITY_AUDIT.md` | New: this report |
| `SECURITY.md`, `API_DOCUMENTATION.md`, `IMPLEMENTATION_REPORT.md`, `README.md` | Describe the new behaviour and test counts, and link here |

## 7. Remaining risks

| Risk | What to do |
|---|---|
| One address can still open all 1,000 live connections; others then get updates by polling every 15 seconds. A limit per address would also hit passengers who share one behind a mobile network | Watch the live viewers under **System** in the admin panel |
| Made-up GPS keys in the right format each cost one indexed database lookup, even past the limit. This is deliberate, so bad traffic cannot block a real driver on the same network | Accept, or add protection at the host if it is abused |
| Rate limits are kept in memory and restart with the server | Accept for one instance. Several instances would need shared storage |
| Wrong `TRUST_PROXY`: all visitors would share one address, so one person could lock out admin sign-in | After deploying, compare **your IP** under **System** with your real one |
| One admin account, no second factor | Use a long, random, unique password |
| The device key is part of the GPSLogger address, and may appear in the host's own access logs | Replace the key if a phone or address is lost |
| The admin session is kept in `sessionStorage`, readable by a script injected into the page | The Content-Security-Policy reduces this. Sign out when done |

## 8. Before deployment

1. Set `DATABASE_URL`, `ADMIN_PASSWORD` and `FRONTEND_URL` in Render, and `VITE_API_URL` in Vercel. Put no secret in Vercel.
2. For Messenger set `PAGE_ACCESS_TOKEN`, `APP_SECRET` and `VERIFY_TOKEN` in Render. Without `APP_SECRET`, production now refuses all message events.
3. Do not use the original bot's verify token `my_bus_bot_verify_token`. It is public.
4. Check that the database address uses TLS (`sslmode=require` with Neon).
5. Test the real Messenger webhook, a real phone and the real hosts. None of these could be tested here.
