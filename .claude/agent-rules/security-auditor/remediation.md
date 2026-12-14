# Remediation

## Choosing the reference fix

1. Fix the root cause at the layer that owns the rule: endpoint access → guards/`@Permissions`; "who may act on whom" → `AuthorityService`; lesson participation → `LessonAccessService`; input shape → DTO; cross-cutting → `main.ts` / config / proxy. Do not add ad-hoc checks in controllers (`authorization.md`).
2. Prefer framework-native, maintained mechanisms over custom code: `@nestjs/throttler`, `helmet`, `ParseUUIDPipe`, class-validator decorators, TypeORM parameters, Next.js `headers()`, Docker / Compose security options.
3. Compare at most two or three options; pick one and say why (security gain, effort, operational risk, compatibility with the frontend and the deploy model).
4. Respect fixed architectural decisions and flag a conflict instead of silently overriding it: Bearer tokens with no cookies, one server with Docker Compose, no Redis/queues/SMTP. A fix that needs one of those is an architectural proposal for the user.
5. Defence in depth is welcome, but say which layer is primary.

## Each proposed fix states

- What changes, in which files of which repo, and the project skill or rule to follow (`nest-dto-validation`, `nest-authorization`, `typeorm-migrations`, `scheduler-accounts`, `scheduler-lessons`, `api-contract-change`, `config.md`, `docker.md`).
- Contract impact: a changed response, status code, limit or new header → both repos (`api-contract-change`); a new env variable → `.env.example`, `deploy/.env.example`, `config.md`.
- Schema impact: a migration, written by hand, backward compatible (expand / contract); data cleanup needed first (e.g. duplicates before a unique index).
- Operational steps outside the repo (server, GitHub settings) — described for the user, never executed.
- How to verify: the check that would have caught it (request against the local dev server, grep, `npm audit`, tsc/build).

## Applying a fix (only when the task explicitly asks)

- Follow `commands.md`: `npx tsc --noEmit` while working, `npm run build` once at the end; no migration/seed commands without consent; no `npm install` / `npm audit fix` without consent (they rewrite the lockfile — propose the exact command instead).
- Minimal diff; no refactoring around it; comments only where the reason is not obvious, and without describing the vulnerability.
- Never commit or stage (`git.md`). List the changed files and draft a commit message that does not describe the vulnerability (e.g. "harden auth endpoints").
- Update the finding: status `Fixed (unverified)` until verified, then `Fixed`.
