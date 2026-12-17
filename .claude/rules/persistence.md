---
paths:
  - "src/modules/**/entities/**"
  - "src/database/**"
---

# Entities, migrations, seeds

- Outside production `synchronize: true` (`app.module.ts`) and `migrationsRun: true`: the dev server adjusts the schema and applies migrations itself. So an entity change without a migration "works" locally but breaks production, and `migration:generate` against the dev DB may produce an empty diff.
- Every entity change comes with a migration.
- Migration: `src/database/migrations/<timestamp>-<kebab-name>.ts`, timestamp greater than the latest file (recent ones are a manual series `17858000000NN`), class and `name` = `<PascalName><timestamp>`.
- **A migration is self-sufficient: deploying it never needs a manual command on the host** (no SQL in `psql`, no pre-deploy checks or data fixes by hand, no `docker run … migrate` with extra steps, no "run this before / after deploy"). Production applies migrations automatically on deploy, so everything the change needs lives inside `up()`: data checks, backfills, conversions, permission grants. Data that cannot be converted safely is handled deterministically in code (convert, fill a default, or fail the migration with a clear list of offending rows so the deploy stops untouched) — never left as an instruction for a person. Read-only SQL in a report is optional context only, never a required step. Asking for a manual step on the host is a categorical anti-pattern.
- Raw SQL, explicit names `FK_<table>_<column>` / `UQ_` / `IDX_`; a header comment with the business meaning and what happens to existing data; data migration for existing rows; a full `down()`.
- Idempotency: `hasTable` / `hasColumn`; find constraints by column (synchronize may have renamed them).
- Postgres enums — only by recreating the type (rename → create → `ALTER COLUMN ... USING` → drop old), never `ALTER TYPE ... ADD VALUE`.
- Entity: uuid PK, FK as relation + column, snake_case columns via `name:` (legacy `users` / `roles` / `semesters` are camelCase, quoted in SQL), `timestamptz`, `type: 'text'`, `onDelete` per the rule in `docs/domain.md`.
- Do not run migrations yourself (they build `dist/` and break `nest --watch`) — see `commands.md`.
