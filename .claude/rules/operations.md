# Operations and secrets

- Without the user's explicit consent — no actions outside the local machine: `ssh` and anything on the production server, `docker push` / publishing images, changes in GitHub via `gh` (secrets, variables, environments, running workflows, PRs, comments, releases).
- Actions that destroy data — only on direct request: `docker compose down -v`, `docker volume rm`, `docker system prune`, deleting or wiping any database.
- Never print secrets (`.env`, `deploy/.env`, JWT secrets, DB passwords, tokens) in replies or write them into files tracked by git. Only `*.env.example` with placeholders goes to git.
- Both repositories are public. Details of security weaknesses (what is vulnerable, where, how to exploit it, lists of open issues) never go into tracked files, commit messages, PRs or issues — only into `med-scheduler/.private/security/` (parent folder, not under git). Tracked text may carry at most a `SEC-NNN` id.
