---
paths:
  - "src/config/**"
  - "src/main.ts"
  - "src/app.module.ts"
  - "src/database/data-source.ts"
  - ".env*"
  - "docker-compose.yml"
  - "Dockerfile"
  - "deploy/**"
---

# Configuration (.env)

| Variable | Purpose |
|---|---|
| `APP_ENV`, `APP_PORT` | `production` disables Swagger and `synchronize` (the Docker image sets `production` itself) |
| `CORS_ORIGINS` | allowed frontend origins, comma-separated (`https://medscheduler.com`); required in production, empty outside it = any origin. No cookies, `credentials` disabled |
| `TRUST_PROXY` | number of reverse proxy hops in front of the API → express `trust proxy` (client IP for `req.ip` and the IP rate limit); an integer ≥ 0, never `true`. Default `1` with `APP_ENV=production`, `0` outside it; an invalid value stops startup |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | DB (used by both `docker-compose.yml` and the app) |
| `DB_MIGRATIONS_RUN` | `'FALSE'` disables `migrationsRun` on start; in production migrations run in a separate container (`docker run <image> migrate`) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | token secrets; required with `APP_ENV=production` (the app will not start without them), default strings in dev |
| `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `PASSWORD_RESET_TTL` | duration: seconds or a number with `s` / `m` / `h` / `d` (`15m`, `7d`), see `config/duration.ts`. An invalid value stops startup. Defaults: 900 / 604800 / 86400 |
| `EXPORTS_MAX_LESSONS` | most lessons in one Excel export; more → 400. Default `20000` |
| `EXPORTS_MAX_CONCURRENT` | Excel exports generated at once in the process; more → 503. Default `2`. An invalid value of either (not a positive integer) stops startup |
| `SCHEDULE_TZ` | IANA time zone of the schedule: decides a lesson's calendar day for semesters (`by-date`, preview, attach, `current`) and is the default `tz` of Excel exports. Default `Europe/Kyiv`; only `UTC` or an IANA zone name (no offsets like `UTC+3` — PostgreSQL reads their sign inverted), anything else stops startup |
| `CACHE_DRIVER` | cache implementation behind `CacheService` (`src/shared/cache/`): `local` (in-process `Map`, default) or `redis`. Anything else stops startup. The server stack sets `redis` by default (`deploy/docker-compose.yml`), `.env` can override it |
| `REDIS_URL` | `redis://host:port[/db]` or `rediss://`; required with `CACHE_DRIVER=redis` (the app will not start without it), ignored otherwise. Fixed to `redis://redis:6379/0` in the server stack |
| `REDIS_PASSWORD` | Redis password, passed to the client separately so it needs no URL encoding; overrides one in `REDIS_URL`. Server: required — compose will not start any service without it, and the `med-redis` container uses the same value. A secret |
| `CACHE_KEY_PREFIX` | prefix of every Redis key, so several apps / environments can share one Redis. Default `med-scheduler:` |
| `CACHE_DEFAULT_TTL` | TTL when `set` is called without one; duration as in `JWT_*_TTL`, `0` = no expiry. Default `5m` |
| `CACHE_LOCAL_MAX_ENTRIES` | most entries in the `local` cache, the least recently used is evicted beyond it. Default `10000`; not a positive integer stops startup |
| `FEATURE_REGISTER` | `'TRUE'` enables `POST /api/auth/register` |
| `INIT_EMAIL`, `INIT_PASSWORD` | admin credentials for `seed:run` |

New variable → `registerAs(...)` in `src/config/`, a row in this table, `.env.example` and the server env template.
