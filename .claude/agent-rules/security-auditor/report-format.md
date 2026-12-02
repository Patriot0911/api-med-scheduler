# Report format

All files below live in `med-scheduler/.private/security/` (the parent folder of both repositories, not under git). Language: Ukrainian. No secrets, no real user data.

```
.private/security/
  attack-surface.md            # entry points, assets, trust boundaries, existing protections
  findings.md                  # the register: one row per finding, the single source of truth for status
  audits/YYYY-MM-DD-<scope>.md # one file per audit run or design review
```

## findings.md

A table, sorted by severity then id. Ids `SEC-NNN` are never reused, even for rejected findings.

| Column | Content |
|---|---|
| ID | `SEC-001` |
| Severity | Critical / High / Medium / Low / Info |
| Confidence | Confirmed / Likely / Needs verification |
| Repo | api / front / both / infra |
| Title | short, specific |
| Status | Open / Accepted risk / Fixed (unverified) / Fixed / Rejected |
| First seen | date |
| Last checked | date |
| Report | link to the audit file section |

Below the table, one line per status change: `YYYY-MM-DD SEC-NNN Open → Fixed: <how verified>`.

## Audit file

```markdown
# Аудит безпеки: <scope> — YYYY-MM-DD

## Підсумок
Scope, commit hashes of both repos (`git rev-parse --short HEAD`), counts by severity, top 3 actions.

## Що не перевірялось
Outside the repos or skipped, and why.

## Знахідки

### SEC-NNN — <title>
- **Severity / Confidence:** High / Confirmed
- **Де:** `api/src/...:line` (several allowed)
- **Сценарій:** threat scenario per `risk-rating.md`
- **Чому це проблема:** the missing control, with source links
- **Рекомендоване виправлення:** the chosen option per `remediation.md`, with files and steps
- **Альтернативи:** briefly, why not chosen
- **Перевірка:** how to confirm the fix
- **Джерела:** title — URL (date read)

## Відхилені та прийняті загрози
Threats considered and dismissed or accepted, one line each with the reason.

## Наявні захисти
Controls confirmed to work; they make the next audit faster.
```

## attack-surface.md

Sections: assets; actors and trust levels; entry points (route table from `audit-checklist.md` → «Enumerate the surface first», grouped by guard chain); trust boundaries (browser ↔ proxy ↔ api ↔ postgres, CI ↔ GHCR ↔ server); existing protections; unknowns to verify with the user. Add the commit hashes it was built from, so staleness is visible.
