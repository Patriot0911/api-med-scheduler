# api-med-scheduler

REST API системи розкладу занять медичного університету. Клієнт — [front-med-scheduler](https://github.com/Patriot0911/front-med-scheduler).

## Про проєкт

Університет веде розклад у таблицях і чатах: заняття переносяться, викладачі з різних кафедр ведуть спільні курси, студенти дізнаються про зміни із запізненням. Med Scheduler збирає розклад в одному місці:

- викладачі самі створюють заняття й серії занять, завідувачі кафедр бачать і правлять заняття своєї кафедри;
- студенти бачать розклад своєї групи, гість — публічний розклад без входу;
- адміністрація веде довідники (кафедри, групи, семестри, типи занять, дисципліни), користувачів і ролі;
- поверх розкладу — засідання викладачів, бібліотека навчальних матеріалів і експорт в Excel.

## Стек

| Шар | Технології |
|---|---|
| Фреймворк | NestJS 11 (Express), TypeScript |
| БД | PostgreSQL 16, TypeORM 0.3, міграції raw SQL |
| Автентифікація | Passport JWT (access + refresh з ротацією), argon2 |
| Валідація | class-validator, class-transformer, глобальний `ValidationPipe` (`whitelist`, `transform`) |
| Кеш | `CacheService` з двома реалізаціями: у пам'яті процесу або Redis 7 |
| Інше | `@nestjs/throttler`, exceljs (потоковий xlsx), dayjs, Swagger |
| Інфраструктура | Docker (multi-stage, alpine, tini), Docker Compose, GitHub Actions, GHCR |

## Архітектура

### Модулі

```
src/
  main.ts            CORS, trust proxy, Swagger, глобальні interceptor / filter / pipe
  app.module.ts      ConfigModule, TypeORM, ThrottlerModule, CacheModule, доменні модулі
  config/            типізовані секції конфігу: app, database, auth, features, exports, schedule, cache
  database/          data-source для CLI, міграції, seed адміністратора
  shared/            обгортка відповіді, фільтр помилок, ErrorCode, Permission, кеш, feature-флаги
  modules/
    auth             логін, refresh, logout, /auth/me, скидання пароля
    users            користувачі, профілі викладача й студента
    roles            ролі, дозволи, ієрархія (AuthorityService)
    departments      кафедри, склад, завідувач
    student-groups   академічні групи й теги
    semester         семестри (без перетинів періодів)
    lesson-types     довідник типів занять
    disciplines      дисципліни кафедр і їх склад викладачів
    lesson           заняття, групи занять, серії, правила доступу
    meetings         засідання викладачів
    materials        бібліотека матеріалів і зв'язки з дисциплінами, заняттями, засіданнями
    lesson-exports   експорт занять у xlsx
    stats            лічильники домашньої сторінки
    dictionaries     легкі списки { id, name } для селектів і фільтрів (кешуються)
    health           healthcheck
```

Кожен модуль має однакову розкладку: `controllers/`, `services/`, `entities/`, `dto/` (класи запитів з валідацією), `models/` (інтерфейси відповідей), `mappers/` (entity → модель відповіді). Сутності не віддаються назовні напряму.

### База даних

Спрощена схема зв'язків. Таблиці-зв'язки багато-до-багатьох згорнуто в пряму лінію з їх назвою. Повна діаграма з колонками, правила `ON DELETE` і обмеження — у [docs/database.md](docs/database.md).

```mermaid
erDiagram
    users }o--o{ roles : "user_roles"
    users ||--o{ password_reset_tokens : ""
    users ||--o| teachers : "профіль"
    users ||--o| students : "профіль"

    departments |o--o{ teachers : "склад"
    teachers |o--o| departments : "завідувач"
    student_groups |o--o{ students : ""
    student_groups }o--o{ group_tags : "student_group_tags"

    departments ||--o{ disciplines : "власник"
    disciplines }o--o{ teachers : "discipline_teachers"

    lesson_types ||--o{ lessons : "обов'язковий"
    disciplines |o--o{ lessons : ""
    semesters |o--o{ lessons : ""
    lessons_group |o--o{ lessons : "серія"
    lessons }o--o{ teachers : "teacher_lesson"
    lessons }o--o{ student_groups : "student_group_lesson"
    lessons }o--o{ departments : "lesson_departments"

    meetings }o--o{ teachers : "meeting_teachers"
    meetings }o--o{ departments : "meeting_departments"

    teachers |o--o{ materials : "автор"
    materials }o--o{ disciplines : "material_disciplines"
    materials }o--o{ lessons : "material_lessons"
    materials }o--o{ meetings : "meeting_materials"
```

- Один користувач може мати профіль викладача, студента, обидва або жодного. Заняття, дисципліни, засідання й матеріали посилаються на `teachers.id`, а не на `users.id`.
- Дисципліна належить одній кафедрі (`RESTRICT`: кафедру з дисциплінами не видалити), тип заняття обов'язковий (`RESTRICT`). Решта посилань на довідники — `SET NULL`: видалення семестру, групи занять чи дисципліни лишає заняття в розкладі.
- Таблиці-зв'язки видаляються каскадно з обох боків. Видалення заняття, дисципліни чи засідання прибирає лише зв'язок із матеріалом, сам матеріал лишається в бібліотеці автора.
- Семестри не перетинаються на рівні БД: `EXCLUDE USING gist (daterange(...) WITH &&)`.

Бізнес-правила поверх схеми — у [docs/domain.md](docs/domain.md).

### Три механізми доступу

1. **Дозволи** (`Permission`, `@Permissions(...)` + `PermissionsGuard`) відкривають ендпоінт. Семантика OR; `admin` проходить будь-який guard; `manage_*` включає `read_*`.
2. **Ієрархія ролей** (`AuthorityService`) вирішує, над ким можна діяти. Ранг користувача — максимальний `rolePriority` його ролей; керувати можна лише тими, чий ранг нижчий, і видавати лише ролі, нижчі за свій ранг і з підмножиною власних дозволів.
3. **Участь** вирішує доступ до занять, дисциплін, засідань і матеріалів у домені викладачів. Дозволи тут не діють: права дає те, що користувач — викладач заняття, завідувач кафедри або автор.

Заняття живуть у двох доменах, які свідомо не перетинаються:

| Домен | Шляхи | Хто вирішує |
|---|---|---|
| Викладачі | `/api/lessons`, `/api/lessons-groups`, `/api/disciplines`, `/api/meetings`, `/api/materials` | правила участі (`LessonAccessService`, `DisciplineAccessService`, `MeetingAccessService`, `MaterialAccessService`) |
| Адмін-панель | `/api/admin/*` | дозволи `read_*` / `manage_*` |

### Шлях запиту

```mermaid
flowchart LR
    C([Клієнт]) --> G["Guards<br/>JwtAccessGuard / опційний JWT<br/>PermissionsGuard, throttler"]
    G --> P["ValidationPipe<br/>DTO, whitelist, transform"]
    P --> CT[Controller]
    CT -->|домен викладачів| M["Managed*Service"]
    CT -->|адмінка| S["*Service<br/>CRUD без перевірок доступу"]
    M --> A["*AccessService<br/>can / assert / apply"]
    M --> S
    S --> DB[(PostgreSQL)]
    S -.-> K[(Кеш<br/>local / Redis)]
    CT --> RI["ResponseInterceptor<br/>{ status: true, data }"]
    RI --> C
    G & P & M & S -. виняток .-> F["AllExceptionsFilter<br/>{ status: false, code, ... }"]
    F --> C
```

Сервіси шаруються так, щоб перевірки доступу жили в одному місці:

| Шар | Роль |
|---|---|
| `Managed*Service` | домен викладачів: спершу правила (`*AccessService`), потім базовий сервіс, потім прапорці `canEdit` для поточного користувача |
| `*Service` | CRUD і запити без перевірок доступу; адмін-контролери викликають його напряму, бо доступ уже дав `PermissionsGuard` |
| `*AccessService` | правила участі; окремі модулі (`DisciplineAccessModule`, `MeetingAccessModule`, `MaterialAccessModule`), щоб доменні модулі не утворювали циклів імпорту |

Кожен `*AccessService` має трійку методів на правило: `can*` (предикат для одного об'єкта), `assert*` (виняток), `apply*` (умова в SQL-запит для списків). Тому списки фільтруються в БД, а не в пам'яті.

Приховане заняття (`visibility: involved`) для стороннього не існує: 404, а не 403. Видиме, але чуже — 403.

### Контракт відповіді

Префікс `api/` задається в кожному `@Controller('api/...')`, глобального префікса немає.

```jsonc
// успіх (ResponseInterceptor)
{ "status": true, "data": { ... } }

// списки
{ "status": true, "data": { "items": [ ... ], "meta": { "count": 120 } } }

// помилка (AllExceptionsFilter)
{
  "status": false,
  "statusCode": 409,
  "code": "semester-overlap",
  "message": "...",
  "params": { "name": "...", "dateFrom": "...", "dateTo": "..." },
  "errors": [{ "field": "dateTo", "code": "invalid-period", "params": { "maxDays": 366 } }]
}
```

- `code` — значення `ErrorCode` (kebab-case). Текст для користувача складає клієнт за кодом і `params`; `message` — англійський fallback.
- Помилки валідації DTO перетворюються на `400 validation-failed` з `errors[]` по полях (`required`, `too-long`, `invalid-id`, ...).
- Бізнес-помилки — `AppException` і підкласи з кодом і, за потреби, полем.
- Помилки БД мають страховку: unique / FK → `409 conflict`, невідомий рядок → `404 not-found`, решта → `500 internal-error` без деталей назовні.

### Кешування

Кешуються лише дані, однакові для всіх користувачів (`/api/dictionaries/*`). Рішення про доступ і персональні списки не кешуються. Ключі — тільки з `CACHE_KEYS`; кожен запис у таблицю за кешованим ключем скидає ключ після коміту транзакції. Драйвер — `CACHE_DRIVER=local|redis`; якщо Redis недоступний, запит не падає, а йде в БД.

## Основні flow

### Автентифікація

```mermaid
sequenceDiagram
    autonumber
    participant C as Клієнт
    participant API as AuthController / AuthService
    participant DB as users

    C->>API: POST /api/auth/login { email, password }
    API->>DB: користувач за email, argon2.verify(password)
    API->>DB: refreshToken = argon2(refresh), lastLoginAt = now()
    API-->>C: { tokens: { accessToken, refreshToken }, user }

    Note over C,API: access { use: 'access', sub, permissions, roles }, TTL 15m<br/>refresh { use: 'refresh', sub }, TTL 7d, окремий секрет

    C->>API: GET /api/... Authorization: Bearer access
    API-->>C: 401, коли access прострочений

    C->>API: POST /api/auth/refresh Authorization: Bearer refresh
    API->>DB: argon2.verify(refresh, users.refreshToken)
    alt хеш збігся
        API->>DB: новий хеш (ротація)
        API-->>C: нова пара токенів
    else токен застарів або сесію завершено
        API-->>C: 401
    end

    C->>API: POST /api/auth/logout Authorization: Bearer refresh
    API->>DB: refreshToken = null
```

Один активний refresh на користувача: новий логін завершує інші сесії. Logout працює за refresh-токеном, тож клієнт може завершити й неактивний збережений акаунт, для якого не має access.

Скидання пароля працює без пошти: адміністратор отримує токен `selector.validator` (`POST /api/users/:id/password-reset-token`), передає користувачу посилання або QR, користувач задає пароль через `POST /api/auth/reset-password`. Validator зберігається як хеш, токен споживається атомарно одним умовним `UPDATE`, ендпоінт обмежений за IP.

### Створення заняття викладачем

```mermaid
sequenceDiagram
    autonumber
    participant C as Клієнт
    participant CT as LessonsController
    participant M as ManagedLessonsService
    participant A as LessonAccessService / DisciplineAccessService
    participant S as LessonsService
    participant DB as PostgreSQL

    C->>CT: POST /api/lessons
    CT->>CT: @LessonActor(): teacherId, departmentId,<br/>headOfDepartmentId, studentGroupId
    CT->>M: create(actor, dto)
    M->>A: є профіль викладача, автор серед teacherIds
    M->>A: додані departmentIds — лише кафедри викладачів заняття
    M->>A: disciplineId — у складі дисципліни або завідувач її кафедри
    alt правило порушено
        A-->>C: 400 / 403 з кодом помилки і полем
    end
    M->>S: create(dto)
    S->>DB: викладачі, тип, семестр, група існують
    S->>DB: lessons + teacher_lesson + student_group_lesson + lesson_departments (транзакція)
    S-->>M: заняття з назвами для показу
    M->>A: canEdit для actor
    M-->>C: { status: true, data: lesson }
```

Серія занять (`POST /api/lessons-groups/with-lessons`) створює групу занять і всі дати серії однією транзакцією.

### Перегляд розкладу

| Ендпоінт | Що повертає |
|---|---|
| `GET /api/lessons/my?scope=teaching\|department\|studying` | заняття, пов'язані з користувачем |
| `GET /api/lessons/list` | публічні заняття плюс приховані, де користувач учасник; доступний і без токена (публічний розклад) |
| `GET /api/admin/lessons` | усі заняття без обмежень, для адмін-панелі |

Усі три мають спільні фільтри (`dateFrom`, `dateTo`, `search`, масиви id за викладачами, групами, кафедрами, семестрами, типами, дисциплінами, тегами груп) і один конструктор запиту `LessonsService.buildLessonsQuery`. Без `page` / `pageSize` повертається весь діапазон для календаря.

### Семестри

Семестр — проміжок календарних днів. Періоди не перетинаються: сервіс перевіряє це до запису, а БД страхує від гонок через `EXCLUDE USING gist (daterange(...) WITH &&)`. День заняття визначається в поясі `SCHEDULE_TZ`. Прив'язка заняття до семестру — асоціація, а не похідна від дати; `POST /api/semesters/preview` показує перетини й заняття, які варто прив'язати, до збереження.

### Експорт в Excel

| Ендпоінт | Хто | Джерело |
|---|---|---|
| `POST /api/lessons/exports` | завідувач кафедри | заняття своєї кафедри |
| `POST /api/admin/lessons/exports` | `read_lessons` / `manage_lessons` | усі заняття |

```mermaid
flowchart TD
    R([POST exports]) --> T{throttler<br/>10 / 60 с на користувача}
    T -->|понад ліміт| E429a[429]
    T --> V{валідація DTO}
    V -->|помилка| E400a[400 validation-failed]
    V --> AC{доступ}
    AC -->|ні| E403[403]
    AC --> U{активний експорт<br/>цього користувача?}
    U -->|так| E429b[429 export-in-progress]
    U --> SL{вільний слот<br/>EXPORTS_MAX_CONCURRENT}
    SL -->|ні| E503[503]
    SL --> CNT{COUNT ≤ EXPORTS_MAX_LESSONS}
    CNT -->|ні| E400b[400 export-too-many-lessons]
    CNT --> H[заголовки 200]
    H --> ST[порція 500 рядків з БД<br/>→ рядки xlsx → очікування drain]
    ST -->|є ще| ST
    ST -->|кінець| END([файл завершено, слоти звільнено])
    ST -.->|обрив клієнта або 120 с| ABORT([з'єднання закрито, слоти звільнено])
```

Файли на сервері не зберігаються. Усі помилки повертаються звичайним JSON до першого байта файлу; обрив клієнта зупиняє читання з БД, дедлайн — 120 с.

## Запуск локально

Потрібні Node.js 22 і Docker.

```bash
cp .env.example .env
docker compose up -d           # Postgres (DB_PORT) і Redis (REDIS_PORT)
npm ci
npm run start:dev              # міграції застосовуються на старті (DB_MIGRATIONS_RUN=TRUE)
npm run seed:run               # роль Admin і користувач INIT_EMAIL / INIT_PASSWORD
```

Swagger — `http://localhost:<APP_PORT>/api/docs` (поза `APP_ENV=production`).

### Команди

| Команда | Що робить |
|---|---|
| `npm run start:dev` | dev-сервер з watch |
| `npm run build` | збірка в `dist/` |
| `npm run lint` / `npm run lint:check` | eslint з виправленням / без |
| `npm run migration:generate -- src/database/migrations/<name>` | генерація міграції з різниці entity ↔ БД |
| `npm run migration:run` / `migration:revert` | застосувати / відкотити останню |
| `npm run seed:run` | seed адміністратора |

Скрипти TypeORM працюють із зібраним `dist/`, тому кожен спершу робить `npm run build`. Міграції пишуться вручну в raw SQL з явними іменами обмежень і повним `down()`.

### Змінні середовища

Повний перелік з коментарями — [.env.example](.env.example). Основні групи:

| Група | Змінні |
|---|---|
| Застосунок | `APP_ENV`, `APP_PORT`, `CORS_ORIGINS`, `TRUST_PROXY` |
| БД | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_MIGRATIONS_RUN` |
| JWT | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `PASSWORD_RESET_TTL` |
| Експорт | `EXPORTS_MAX_LESSONS`, `EXPORTS_MAX_CONCURRENT` |
| Розклад | `SCHEDULE_TZ` |
| Кеш | `CACHE_DRIVER`, `REDIS_URL`, `REDIS_PASSWORD`, `CACHE_KEY_PREFIX`, `CACHE_DEFAULT_TTL` |
| Seed | `INIT_EMAIL`, `INIT_PASSWORD` |

Некоректне значення критичних змінних (`SCHEDULE_TZ`, `CACHE_DRIVER`, `TRUST_PROXY`, секрети в production) зупиняє старт.

## Деплой

```mermaid
flowchart LR
    B([Браузер]) -->|HTTPS| RP[reverse proxy<br/>TLS, домени]
    RP -->|сайт| WEB["med-web<br/>127.0.0.1:4000<br/>front-med-scheduler"]
    RP -->|API| API["med-api<br/>127.0.0.1:3000"]
    MIG["migrate<br/>одноразовий"] --> PG
    API --> PG[(med-postgres)]
    API -.->|лише кеш| RD[(med-redis)]
```

Браузер ходить в API напряму за його доменом (адреса вшита в образ фронту), тож спільна Docker-мережа між `med-web` і `med-api` не потрібна.

```mermaid
flowchart LR
    PR[PR master → production] --> CI["ci.yml<br/>lint, typecheck, build,<br/>міграції на порожній БД, образ"]
    CI --> IMG["образ у GHCR<br/>latest, sha-short"]
    IMG --> SSH["SSH на сервер<br/>docker compose pull"]
    SSH --> M[migrate]
    M -->|успіх| UP["перестворення api<br/>очікування healthy"]
    M -->|помилка| OLD[api лишається на старому образі]
```

- Гілки: `master` — розробка, `production` — задеплоєний стан (PR `master → production`).
- `ci.yml` (PR, push у `master`): lint, typecheck, build; міграції й seed на порожній БД і старт застосунку; збірка Docker-образу.
- `deploy.yml` (push у `production`): CI → образ у GHCR (`latest`, `sha-<short>`) → SSH на сервер → `docker compose pull && up -d`. Спершу одноразовий контейнер `migrate`, `api` перестворюється лише після його успіху.
- Образ має entrypoint з командами `serve`, `migrate`, `migrate:revert`, `migrate:show`, `seed`.

Налаштування сервера, reverse proxy і ручні операції — [deploy/README.md](deploy/README.md).

## Документація

- [docs/domain.md](docs/domain.md) — доменна модель, правила доступу, коди помилок, карта ендпоінтів.
- [docs/database.md](docs/database.md) — повна ER-діаграма, зовнішні ключі й правила видалення, обмеження.
- [deploy/README.md](deploy/README.md) — продакшн-стек і деплой.
- [.claude/README.md](.claude/README.md) — як організована специфікація для ШІ-агентів.
