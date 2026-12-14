# Risk rating

## Context that sets impact

- Users: university staff and students; admins and department heads manage accounts and schedules.
- Assets, most valuable first:
  1. **Admin and high-rank accounts** — full control over accounts, roles and all lessons.
  2. **Personal data** — full names, emails, student group membership, teacher–department links (personal data under Ukrainian law; a leak is a reportable incident, not just embarrassment).
  3. **Schedule integrity** — wrong or deleted lessons disrupt teaching; `involved` lessons must stay hidden from outsiders.
  4. **Availability** — one server, one instance per service; the API container has a hard memory limit.
  5. **Production server and CI secrets** — SSH deploy key, GHCR, DB credentials; compromise means everything above.
- Public surface: the API domain (login, reset-password, refresh, public `/lessons/list`), the web domain, both GitHub repos (source is public, so "security by obscurity" never counts).

## Likelihood

| Level | Meaning |
|---|---|
| High | Anonymous attacker, no preconditions, or trivially scriptable |
| Medium | Needs an ordinary account, a known email, or a common precondition |
| Low | Needs a privileged account, insider position, a chained bug, or a feature not used today |

## Impact

| Level | Meaning |
|---|---|
| High | Account takeover of others, privilege escalation, bulk personal-data read, RCE, production outage that needs manual recovery |
| Medium | Limited data exposure, integrity loss in a bounded scope, outage that self-heals (container restart) |
| Low | Minor information disclosure (internal names, versions), nuisance |

## Severity matrix

| Likelihood \ Impact | Low | Medium | High |
|---|---|---|---|
| High | Medium | High | Critical |
| Medium | Low | Medium | High |
| Low | Info | Low | Medium |

`Info` also covers hardening gaps with no concrete scenario today. You may move one step with an explicit reason (e.g. exploited in the wild, or fully mitigated by the deploy topology).

## Confidence

- `Confirmed` — seen in code / config / version with a concrete path.
- `Likely` — code supports the scenario, one precondition unverified (e.g. proxy behaviour).
- `Needs verification` — depends on something outside the repos (server, GitHub settings) or on an advisory whose reachability you could not establish.

## Writing a threat scenario

One paragraph: **who** (anonymous / student / teacher / department head / admin of rank N / CI attacker), **what they do** (requests in order), **what check is missing** (`path:line`), **what they get** (asset from the list above), **preconditions**. No exploit code and no real data.
