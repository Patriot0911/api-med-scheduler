# Audit checklist

What to check per category and how. Paths are relative to the repository named in the heading (`api` = `api-med-scheduler`, `front` = `front-med-scheduler`). This file lists **what to look at**, never what was found: findings live only in the private register.

## Allowed commands

- Reading and searching: `cat`, `sed -n`, `grep -rn`, `find`, `git log`, `git show`, `git diff`, `git blame`, `git log -p -S'<pattern>'` (secret archaeology; print only the commit and file, never the value).
- Dependencies: `npm audit --omit=dev --json` and `npm audit --json` (both repos), `npm ls <pkg>`, `npm outdated`. Parse JSON with `python3 -I`.
- Type check `npx tsc --noEmit -p tsconfig.json`; lint `npx eslint <files>`.
- Config rendering: `docker compose -f <file> config` (with a dummy env file in the scratchpad, never the real `deploy/.env`).
- Local dev server (`http://localhost:3001/api`), only if already running and only with GET / OPTIONS or unauthenticated requests that change nothing: CORS preflight, error shape, invalid ids, headers.
- Not allowed: anything in `operations.md`'s consent list, `npm audit fix`, `npm install`, migrations, seeds, requests to any non-local host except reading documentation and advisories.

## Enumerate the surface first

Build or refresh the route map; it is the backbone of `attack-surface.md`:

```bash
cd api-med-scheduler
grep -rn "@Controller\|@UseGuards\|@Permissions\|@Feature\|@\(Get\|Post\|Put\|Patch\|Delete\)(" src/modules/*/controllers
```

For each route note: method + path, guard chain (none / `OptionalJwtAccessGuard` / `JwtAccessGuard` / `JwtRefreshGuard` + `PermissionsGuard`), required permissions, object-level check (`AuthorityService`, `LessonAccessService`, none), body/query DTO, `ParseUUIDPipe` on params. Class-level `@UseGuards` applies to every handler; check both levels.

## A. Authentication (api: `modules/auth`, `modules/users/services/password-reset.service.ts`, `config/auth.config.ts`)

- JWT: separate access/refresh secrets, `use` claim checked in both strategies, `ignoreExpiration: false`, algorithm pinned or implicitly limited, TTLs from config, production refuses to start without secrets; secret strength.
- Refresh: stored as a hash, rotated on every refresh, compared on refresh and logout; what revokes it (logout, password reset, password change, email change, role change).
- Login / register / reset: brute force and credential stuffing protection, user enumeration (messages, status codes, timing), password policy (min and max length), `FEATURE_REGISTER` gating and what a registered user can reach with no roles.
- Password reset token: entropy of selector/validator, hashing, TTL, single use, atomic consumption, old tokens invalidated, who may issue it (role hierarchy).
- Password hashing parameters vs current guidance and vs container memory limits (cost × concurrency).
- Email as login: uniqueness at the DB level, case normalisation.

## B. Authorization (api: guards, `roles/services/authority.service.ts`, `lesson/services/lesson-access.service.ts`)

- Every non-public route has `JwtAccessGuard`; every route with `@Permissions` also has `PermissionsGuard`; `PermissionsGuard` without metadata passes any authenticated user — find routes relying on that.
- OR semantics and admin bypass match `docs/domain.md`; read vs manage permissions on each route.
- Object level: every change to another user, profile, role or reset token goes through `AuthorityService`; added **and** removed roles are checked; self-management only via `/auth/me`.
- Lesson domain: every handler resolves the actor and calls `assertCanSee` / `assertCanEdit` / group checks before acting; list queries apply `applyVisibility`; hidden lessons return 404; ids in bodies (`teacherIds`, `studentGroupIds`, `departmentIds`, `lessonGroupId`, `lessonIds`, `baseLessonId`) cannot reference objects the actor may not touch.
- Indirect leaks: counts, stats, search, dictionaries and list endpoints revealing hidden lessons or other users' data.
- Stale authority: permissions in the access token after a role change; `AuthorityService` reads from the DB.
- Frontend checks (`usePermissions`, `RequireAuth`, `canManage`) are UX only; any gap there is a finding only if the API also lacks the check.

## C. Input validation and injection (api)

- Global `ValidationPipe`: `whitelist`, `forbidNonWhitelisted`, `transform`; DTOs without decorators on fields that reach the DB.
- Bounds: `MaxLength` on strings, `ArrayMaxSize` on arrays, `pageSize` max, numeric ranges, dates; `ParseUUIDPipe` on path params and `IsUUID` on id arrays.
- SQL: grep `createQueryBuilder`, `.query(`, `.where(` / `.andWhere(` / `.orderBy(` with template literals or concatenation; user input must go through parameters; `ILIKE` with `%` and `_` from input.
- Mass assignment: entities built from DTO spreads (`create({...dto})`, `update(id, dto)`).

## D. Error handling and information disclosure (api)

- `shared/filters/exception.filter.ts`: what reaches the client for non-HTTP exceptions (DB errors, stack traces).
- Swagger disabled in production; `/api/health/ready` output.
- Logging: no tokens, passwords or reset tokens in logs.

## E. HTTP layer

- API: CORS (origins, methods, headers, credentials), security headers (helmet or proxy), body size limits, `trust proxy` (relevant once IP-based rate limiting exists).
- Front: `next.config.ts` headers (CSP, `frame-ancestors` / X-Frame-Options, `X-Content-Type-Options`, Referrer-Policy, Permissions-Policy), HSTS (proxy).
- Reverse proxy and TLS are not in the repos: list what must be verified on the server.

## F. Frontend (front)

- Token storage (`lib/auth-accounts.ts`): where access and refresh tokens live, how many accounts, lifetime; impact of any XSS.
- XSS sinks: `dangerouslySetInnerHTML`, `innerHTML`, `href`/`src` from data, markdown rendering, i18n with HTML interpolation (`escapeValue`).
- Open redirects: `router.push/replace` with URL-derived targets.
- `NEXT_PUBLIC_*` values contain no secrets; JWT decoding on the client is used only for hints.
- Next.js features in use (`next/image`, server actions, middleware/proxy, route handlers) to judge which framework advisories are reachable.

## G. Secrets and configuration

- `.env*` ignored in both repos and absent from git history (`git log --all -- '*.env'`, `git log -p -S'SECRET'` — report commit ids only).
- Production-mandatory variables enforced in `src/config`; dev fallbacks impossible in production.
- `INIT_EMAIL` / `INIT_PASSWORD` lifecycle; `.env.example` and `deploy/.env.example` contain placeholders only.

## H. Data

- Personal data stored (names, emails, student group membership) and who can read it.
- DB role used by the app (superuser or least privilege), migrations role, backups (not in repo — verify).
- Cascades that let one action destroy a lot (`ON DELETE CASCADE` on user-reachable deletes).

## I. Containers and production stack

- Dockerfiles: non-root user, minimal runtime, no secrets in layers or build args, `.dockerignore` as allowlist.
- Compose: ports bound to `127.0.0.1`, `no-new-privileges`, `cap_drop`, `read_only`, memory limits vs per-request memory cost, healthchecks, `env_file` contents reach only the services that need them.

## J. CI/CD and supply chain

- Workflow `permissions` minimal per job; triggers (`pull_request_target`, `workflow_run`) and untrusted input in `run:`.
- Actions pinned by commit SHA vs tag; third-party actions that receive secrets (SSH key) and their host key verification.
- `environment: production` protection rules (verify in GitHub with the user; do not call `gh` to change anything).
- Dependabot coverage and cadence; `npm ci` with a lockfile; image registry visibility.

## K. Dependencies

- `npm audit` both repos, production deps first. For each advisory: affected range, installed version, **is the vulnerable path reachable here** (feature used? input reaches it?), fixed version, semver-major or not.
- Record one finding per meaningful upgrade (e.g. "framework X to Y"), not one per transitive advisory.

## L. Availability

- Unauthenticated endpoints that do expensive work (password hashing, large queries); rate limits; bulk endpoints (series generation, bulk delete, `with-lessons`) bounded; pagination caps; regexes on user input.
