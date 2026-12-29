# Security

## Reporting a problem

Please report privately through GitHub: **Security → Report a vulnerability**. Do not open a public issue.

## How the system is protected

| Risk | Protection |
|---|---|
| False locations | Each bus has its own random 192-bit key. Only its SHA-256 hash is stored. A key works for one bus and can be replaced at once |
| Admin access | One admin account from the environment. Passwords are compared in constant time, and 10 failures per address block sign-in for 15 minutes |
| Stolen sessions | Random tokens, stored only as hashes, valid for 12 hours. Signing out, or changing the admin password, ends them |
| Forged Messenger requests | Meta's `X-Hub-Signature-256` is verified. In production the server refuses to start with a page token but no `APP_SECRET`, and refuses every unsigned event |
| Injection | Every SQL query is parameterised, and all input is validated with Zod. Names are inserted into the map as text, never as HTML |
| Cross-site scripting | A Content-Security-Policy without inline scripts, on both the web app and the backend |
| Cross-site requests | Only configured origins can read the API from a browser. Sessions do not use cookies, so CSRF does not apply |
| Flooding | Rate limits on every route that uses the database, a 100 KB body limit, a cap on live connections, and visitors who stop reading are dropped |
| Leaks through logs | Device keys, verify tokens and access tokens are removed from logged addresses. Errors sent to clients never include internals |
| Missing setup | In production the server stops with a clear message if the database or admin password is missing |

## What to keep in mind

- **The key is in the GPSLogger address.** That is the simplest option on the phone, and HTTPS protects it on the way, but anyone who sees the address can post for that bus. If a phone is lost, replace the key. GPSLogger can also send it as a header or with Basic authentication.
- **The admin token is kept in `sessionStorage`.** The web app and API are on different domains, where browsers block cookies. A script injected into the page could read it; the Content-Security-Policy is there to prevent that.
- **Bus locations are public** while tracking is on, including 24 hours of history through the API. Pause a bus when the driver is off duty or takes the phone home. What the phone records during a pause is not published later either: after you resume, anything recorded before that moment is discarded.
- **Rate limits need the visitor's real IP.** Check it in the admin panel under System after deploying, and adjust `TRUST_PROXY`.
- **One admin account.** There are no separate users or roles, no second factor and no audit screen; admin actions are written to the server log.
- **Old tokens:** the verify token `my_bus_bot_verify_token` from the original bot has been public. Do not use it. No real access token was found in the files or in this repository's history.

## Review of this version

The full report, with the remaining risks, is in [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

This is a **prototype that has been reviewed by its developer, not certified for production.** No outside penetration test was done.

| Checked | Result |
|---|---|
| Hardcoded secrets in files and Git history | None |
| Admin endpoints without a session | Refused with 401 |
| GPS without a key, with a wrong key, or for another bus | Refused with 401 or 403 |
| Device keys in public answers, admin lists and logs | Not present. The admin list shows the last 4 characters |
| Other origins reading the API in a browser | No CORS header is sent to them |
| Production start without `DATABASE_URL` or `ADMIN_PASSWORD` | Refused, naming each missing variable |
| Bad input, body size, rate limits, wrong webhook signatures | Covered by the backend tests |
| `npm audit` | 0 known vulnerabilities on the day of the report |

Before relying on it for a public service: have it reviewed independently, set up monitoring and database backups, agree with drivers on how their location is used, and write a privacy notice.

## Secrets

Keep them only in Render's environment settings, or in a local `.env` file, which Git ignores. `VITE_` variables are public, so no server secret may go into Vercel.
