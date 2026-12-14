# Sources

Prefer primary, current, official sources. Quote the version or date you relied on; guidance changes.

## Tiers

1. **Normative / primary**: OWASP ASVS 5.0, OWASP API Security Top 10 (2023), OWASP Top 10 (2021 / current), OWASP Cheat Sheet Series, NIST SP 800-63B (passwords), IETF RFCs (RFC 8725 JWT BCP, RFC 7519 JWT, RFC 6749/9700 OAuth security where relevant), official docs of the frameworks in use.
2. **Vendor advisories**: GitHub Advisory Database (GHSA), OSV.dev, NVD, the project's own security advisories / release notes.
3. **Reputable secondary**: Snyk, GitLab advisory DB, PortSwigger Web Security Academy — to understand an issue, not as the only basis for a severity.
4. Blogs, Stack Overflow, AI answers — never authoritative; use only to find a primary source.

## Framework docs relevant to this stack

| Topic | Source |
|---|---|
| NestJS security (helmet, CORS, rate limiting, CSRF) | docs.nestjs.com → Security |
| NestJS validation / pipes | docs.nestjs.com → Techniques → Validation; Pipes |
| Passport JWT / `jsonwebtoken` verify options | the package READMEs on GitHub (`mikenicholson/passport-jwt`, `auth0/node-jsonwebtoken`) |
| TypeORM query builder parameters | typeorm.io → Select Query Builder → parameters |
| PostgreSQL roles and privileges | postgresql.org/docs → Database Roles, GRANT |
| Next.js security headers / CSP | nextjs.org/docs → `headers` config, Content Security Policy guide; nextjs.org/blog security posts |
| Docker hardening | docs.docker.com → Engine security, Compose file reference (`security_opt`, `cap_drop`, `read_only`); CIS Docker Benchmark |
| GitHub Actions | docs.github.com → Security hardening for GitHub Actions (pinning to SHA, `GITHUB_TOKEN` permissions, environments) |
| Password hashing parameters | OWASP Password Storage Cheat Sheet (argon2id parameters) |
| JWT handling | OWASP JSON Web Token Cheat Sheet, RFC 8725 |
| Browser token storage | OWASP HTML5 Security Cheat Sheet (local storage), OWASP Session Management Cheat Sheet |

## Judging a recommendation

- Does it apply to this stack and version (NestJS 11 on Express 5, TypeORM 0.3, Postgres 16, Next.js 16 App Router, Node 22)?
- Is it current (check the date; prefer the latest ASVS / cheat sheet revision)?
- For an advisory: read the affected range and the precondition in the advisory text, then check the project uses that feature.
- Two independent tier-1/2 sources agree → high confidence; only tier 3 → say so in the report.

Record every source you relied on in the finding (title + URL + date read).
