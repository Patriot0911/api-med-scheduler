# Деплой на сервер

Один сервер, Docker Compose, по одному інстансу кожного сервісу. Кожен репозиторій має власний compose-проєкт у своїй папці на сервері; деплоять їх незалежні workflow `deploy.yml`.

```
reverse proxy на хості (TLS, домени)
  ├─ сайт      ─► 127.0.0.1:4000 ─► med-web      (front-med-scheduler, /app/med-scheduler/front)
  └─ API       ─► 127.0.0.1:3000 ─► med-api ─┬─► med-postgres   (цей репозиторій, /app/med-scheduler/api)
                                              └─► med-redis      (кеш)
```

Браузер ходить в API напряму за його доменом (адреса вшита в образ фронту), тож спільна Docker-мережа між api і web не потрібна. Postgres доступний лише всередині проєкту `med-api` і на `127.0.0.1` хоста (бекапи, SSH-тунель). Redis — лише всередині проєкту `med-api`, порт на хост не публікується.

Redis — тільки кеш: з паролем (`REDIS_PASSWORD`), `maxmemory 128mb` з витісненням LRU, без запису на диск — після рестарту порожній, і це нормально. Якщо Redis недоступний, API працює далі без кешу (промах, у лозі одне попередження), тому `api` чекає лише його старту, а не `healthy`. Повернутися на кеш у пам'яті процесу — `CACHE_DRIVER=local` у `.env` і `docker compose up -d api`.

## Файли

| Файл | Що це | На сервері |
|---|---|---|
| `docker-compose.yml` | `postgres` + `redis` + одноразовий `migrate` + `api`; `api` стартує лише після успішного `migrate` | `/app/med-scheduler/api/docker-compose.yml` |
| `.env.example` | шаблон єдиного `.env` (БД, Redis, JWT, CORS, порти, тег образу) | `/app/med-scheduler/api/.env`, `chmod 600` |
| `docker/daemon.json` | ротація логів Docker, `live-restore` | `/etc/docker/daemon.json` |

Compose фронту — `front-med-scheduler/deploy/docker-compose.yml` → `/app/med-scheduler/front/`.

## Як іде деплой

Push (merge PR) у `production` → `.github/workflows/deploy.yml`:

1. `ci` — той самий `ci.yml` (lint, typecheck, build, міграції на порожній БД); без нього далі не йде.
2. `build · push` — образ у GHCR з тегами `latest` і `sha-<short>`.
3. `deploy to server` — SSH на сервер: `docker compose pull` → `up -d` (спершу `migrate`, потім перестворюється `api`) → чекає `healthy` до 90 с (інакше друкує логи й падає) → `docker image prune -f`.

Якщо `migrate` падає, `up -d` завершується помилкою, а `api` лишається на старому образі. Під час перестворення контейнера API кілька секунд недоступний — це прийнятно.

## Одноразове налаштування

На сервері:

```bash
mkdir -p /app/med-scheduler/api /app/med-scheduler/front
# скопіювати сюди docker-compose.yml (і .env з .env.example) з цього репо; фронт — свій compose у /front
docker login ghcr.io -u <github-user>      # PAT з read:packages, якщо пакети приватні
cd /app/med-scheduler/api && docker compose up -d
docker compose run --rm api seed           # лише на порожній БД; потім прибрати INIT_* з .env
```

У GitHub (обидва репо), environment `production`: secrets `SSH_HOST`, `SSH_USER`, `SSH_KEY`. Фронт додатково — repository variable `NEXT_PUBLIC_API_URL` (`https://<домен API>/api`).

`docker-compose.yml` на сервер workflow не копіює: змінив його в репо — онови вручну.

## Оновлення compose на вже розгорнутому сервері

Перестворювати стек (`docker compose down` + `up`) не треба, і `down -v` — ніколи (видалить том з БД). `docker compose up -d` сам порівнює конфіг кожного сервісу з тим, що запущено, і чіпає лише змінені: новий сервіс створює, змінений контейнер перестворює, решту лишає. Іменовані томи (`pgdata`) зберігаються.

Порядок важливий: обов'язкова змінна (як `REDIS_PASSWORD`) має з'явитися в `.env` **раніше** за новий compose — інакше будь-яка `docker compose …`, зокрема в `deploy.yml`, падає на інтерполяції ще до старту контейнерів.

На прикладі додавання Redis:

```bash
cd /app/med-scheduler/api
cp docker-compose.yml docker-compose.yml.bak
# 1. .env: додати REDIS_PASSWORD=<openssl rand -base64 48>
# 2. покласти новий docker-compose.yml з репо
docker compose config -q                 # перевірка: змінні й синтаксис
docker compose up -d                     # створить med-redis; postgres без змін; migrate відпрацює; api перествориться (кілька секунд простою)
docker compose ps                        # med-redis і med-api — healthy
docker compose logs --tail 50 api        # немає «Redis cache unavailable»
```

Старий образ API (без кешу) нові змінні просто ігнорує, тож compose можна оновити до або після деплою коду. Відкат: повернути `docker-compose.yml.bak` і `docker compose up -d --remove-orphans` — `med-redis` буде видалено.

## Ручні операції

```bash
cd /app/med-scheduler/api
docker compose ps
docker compose logs -f api
docker compose run --rm api migrate:show

# відкат на попередній образ (лише код — схема лишається новою, тому міграції expand / contract)
API_TAG=sha-abc1234 docker compose up -d api
```

## Вимоги до reverse proxy

API рахує per-IP ліміти (зокрема `POST /api/auth/reset-password`) за IP клієнта з `X-Forwarded-For` і довіряє стільки хопам, скільки задано в `TRUST_PROXY` (у production за замовчуванням `1` — reverse proxy на хості) — SEC-042.

- **`X-Forwarded-For` обов'язковий** на домені API. nginx: `proxy_set_header X-Forwarded-For $remote_addr;` (або `$proxy_add_x_forwarded_for`). Caddy `reverse_proxy` виставляє його сам.
- **CDN перед хостом** (Cloudflare тощо) → `TRUST_PROXY=2` у `.env` і origin закритий для всіх, крім CDN (firewall / allowlist його IP). Без закритого origin клієнт підробить IP і обійде ліміти.
- **Маскування `token` в access-лозі сайту** — посилання `/reset-password?token=…` містить секрет (SEC-043).

  nginx (у `http {}`; `$request` не логувати — у ньому повний URI):

  ```nginx
  map $request_uri $masked_uri {
      "~^(?<p>[^?]*\?(?:.*&)?token=)[^&]*(?<r>.*)$" "${p}***${r}";
      default $request_uri;
  }
  map $http_referer $masked_referer {
      "~^(?<p>.*[?&]token=)[^&]*(?<r>.*)$" "${p}***${r}";
      default $http_referer;
  }
  log_format masked '$remote_addr - [$time_local] "$request_method $masked_uri $server_protocol" '
                    '$status $body_bytes_sent "$masked_referer" "$http_user_agent"';
  # у server {} сайту:
  access_log /var/log/nginx/site.access.log masked;
  ```

  Caddy (≥ 2.8, у блоці сайту):

  ```caddy
  log {
      format filter {
          request>uri query {
              replace token ***
          }
          request>headers>Referer regexp "token=[^&]*" "token=***"
      }
  }
  ```

- **Після деплою перевірити**, що ліміти рахуються окремо для різних клієнтів, а не на одну спільну IP шлюзу: вичерпати ліміт з однієї мережі (отримати `429`), тоді з іншої (напр., мобільний інтернет) запит має пройти без `429`. Якщо з другої мережі теж `429` — `X-Forwarded-For` не доходить або `TRUST_PROXY` замалий.
