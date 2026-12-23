# Доменна модель і бізнес-правила

Контекст: розклад занять медичного університету. Адміністратор веде довідники (кафедри, групи, семестри, ролі) і користувачів. Викладачі створюють заняття й серії занять. Студенти та викладачі дивляться свій розклад, а публічні заняття видно анонімно в публічному календарі (`/schedule` на фронті).

## Сутності

ER-діаграма з колонками, зовнішні ключі з правилами `ON DELETE` і обмеження БД — у [database.md](database.md).

```
User ──< user_roles >── Role (permissions: Permission[], rolePriority)
 │
 ├── 0..1 Teacher ──> 0..1 Department ── 0..1 headTeacher (Teacher цієї ж кафедри)
 └── 0..1 Student ──> 0..1 StudentGroup ──< student_group_tags >── GroupTag

Lesson ──> LessonsGroup? (необов'язково)       LessonsGroup ──> createdByTeacher?, department?
   │──> LessonType (обов'язково)
   │──> Discipline? ──< discipline_teachers >── Teacher;  Discipline ──> Department (власник), createdByTeacher?
   │──> Semester?
   ├──< lesson_departments >── Department
   ├──< teacher_lesson (teacherId) >── Teacher
   └──< student_group_lesson >── StudentGroup

Meeting ──> createdByTeacher?
   ├──< meeting_departments >── Department
   ├──< meeting_teachers >── Teacher
   └──< meeting_materials >── Material

Material ──> createdByTeacher?   (бібліотека викладача)
   ├──< material_disciplines >── Discipline
   ├──< material_lessons >── Lesson
   └──< meeting_materials >── Meeting

PasswordResetToken ──> User
```

| Сутність | Таблиця | Суть |
|---|---|---|
| `UserEntity` | `users` | Обліковий запис. `email` — логін. `refreshToken` зберігається як argon2-хеш. `lastLoginAt` оновлюється при логіні |
| `RoleEntity` | `roles` | Набір дозволів + `rolePriority` (0–256, Admin = 100) |
| `TeacherEntity` | `teachers` | Профіль викладача (1:1 до user). `departmentId` — кафедра або null |
| `StudentEntity` | `students` | Профіль студента (1:1 до user). `studentGroupId`, `isGroupMonitor` (староста) |
| `DepartmentEntity` | `departments` | Кафедра. Унікальна назва. `headTeacherId` — завідувач, має бути викладачем цієї кафедри |
| `StudentGroupEntity` | `student_groups` | Академічна група (`name`, `studyYear`) з тегами |
| `GroupTagEntity` | `group_tags` | Мітка групи (форма навчання, спеціальність тощо) |
| `SemesterEntity` | `semesters` | Навчальний період: дні `dateFrom`–`dateTo` включно (`date`, `YYYY-MM-DD`). Одночасно — щонайбільше один семестр, див. [Семестри](#семестри) |
| `LessonsGroupEntity` | `lessons_group` | Серія або логічно пов'язані заняття («Анатомія, лекція»). Має творця-викладача і, за бажанням, кафедру. Заняттю група не обов'язкова; видалення групи лишає її заняття без групи (`ON DELETE SET NULL`) |
| `LessonTypeEntity` | `lesson_types` | Тип заняття (лекція, практичне тощо): унікальна `name` (точний збіг, 2–100). Тип, що використовується, видалити не можна (`ON DELETE RESTRICT`, 409 `lesson-type-in-use`) |
| `DisciplineEntity` | `disciplines` | Дисципліна належить **одній кафедрі**: `departmentId` (обов'язковий, `ON DELETE RESTRICT` — кафедру з дисциплінами видалити не можна, змінити кафедру дисципліни не можна). `name` (2–150) унікальна **в межах кафедри** (`UNIQUE (department_id, name)`, точний збіг; у різних кафедр назви можуть збігатися). `createdByTeacherId?` — автор, лише для показу, прав не дає (`null` — створена в адмінці або автора видалено; `ON DELETE SET NULL`), `createdAt`. Видалення дисципліни лишає її заняття без дисципліни (`ON DELETE SET NULL`) |
| `DisciplineTeacherEntity` | `discipline_teachers` | Склад дисципліни: викладачі з будь-яких кафедр. PK (`discipline_id`, `teacher_id`), каскад з обох боків |
| `MaterialEntity` | `materials` | Навчальний матеріал — власний ресурс викладача (бібліотека), посилання `https://`: `title` (1–200), `url` (нормалізований, ≤ 2048), `description?` (≤ 2000), `createdByTeacherId?` (автор; `null` — створено в адмінці або автора видалено, `ON DELETE SET NULL`), `createdAt`, `updatedAt`. Не більше 500 на автора. Зв'язки з дисциплінами, заняттями й засіданнями необов'язкові; без зв'язків матеріал лишається в бібліотеці автора. Студентам не показується |
| `MaterialDisciplineEntity` | `material_disciplines` | Матеріал ↔ дисципліна. PK (`material_id`, `discipline_id`), каскад з обох боків, `createdAt`. Не більше 200 матеріалів на дисципліну |
| `MaterialLessonEntity` | `material_lessons` | Матеріал ↔ заняття. PK (`material_id`, `lesson_id`), каскад з обох боків, `createdAt`. Не більше 50 на заняття |
| `MeetingEntity` | `meetings` | Засідання викладачів, окремо від занять: `title` (1–200), `date` (початок), `duration` (хв, 5–1440), `meetingUrl?` (https, ≤ 2048), `notes?` (≤ 10000), `createdByTeacherId?` (автор; `null` — створено в адмінці або автора видалено, `ON DELETE SET NULL`), `createdAt`, `updatedAt` |
| `MeetingDepartmentEntity` | `meeting_departments` | Кафедри-учасниці засідання. PK (`meeting_id`, `department_id`), каскад з обох боків |
| `MeetingTeacherEntity` | `meeting_teachers` | Окремі викладачі-учасники. PK (`meeting_id`, `teacher_id`), каскад з обох боків |
| `MeetingMaterialEntity` | `meeting_materials` | Матеріал ↔ засідання («пов'язані матеріали», без затвердження): PK (`meeting_id`, `material_id`), каскад з обох боків, `createdAt`. Матеріал може бути на скількох завгодно засіданнях; не більше 100 на засідання |
| `LessonEntity` | `lessons` | Одне заняття: `date`, `duration` (хв, ≥5), `note`, `visibility`, `lessonTypeId` (обов'язковий), `disciplineId?`, `semesterId?` (асоціація; видалення семестру лишає заняття без семестру — `ON DELETE SET NULL`), `lessonGroupId?`. Окремого «перенесення» немає: щоб перенести заняття, редагують його `date` |
| `LessonDepartmentEntity` | `lesson_departments` | Кафедри заняття (0..N). Завідувач кожної з них редагує заняття й бачить його |
| `TeacherLessonEntity` | `teacher_lesson` | Викладачі заняття. Усі рівні: кожен може редагувати заняття |
| `StudentGroupLessonEntity` | `student_group_lesson` | Групи, для яких проводиться заняття |
| `PasswordResetTokenEntity` | `password_reset_tokens` | Токен скидання пароля у форматі selector/validator |

**Ідентичність.** Один user може мати одночасно профіль викладача і профіль студента, або жодного. Усі `teacherIds` у заняттях і довіднику `/dictionaries/teachers` — це `teachers.id`, **не** `users.id`.

## Дозволи (`Permission`)

| Дозвіл | Що дає |
|---|---|
| `admin` | Усе: `PermissionsGuard` пропускає його на будь-який ендпоінт. В ієрархії ролей звільнений від умови «лише свої дозволи», але не від рангу. Бачить усі заняття й керує ними |
| `read_users` / `manage_users` | Список користувачів / створення, редагування, профілі, токени скидання пароля |
| `read_roles` / `manage_roles` | Довідник ролей і дозволів / CRUD ролей (`GET /roles` вимагає `manage_roles`) |
| `read_groups` / `manage_groups` | Студентські групи та теги |
| `read_departments` / `manage_departments` | Кафедри, завідувач, склад кафедри |
| `read_lesson_types` / `manage_lesson_types` | Довідник типів занять (`/lesson-types`): перегляд / CRUD. Обирати тип у занятті може кожен, хто створює заняття, — дозвіл для цього не потрібен |
| `read_disciplines` / `manage_disciplines` | Адмін-довідник дисциплін (`/admin/disciplines`): перегляд / CRUD і склад будь-яких дисциплін. У домені викладачів (`/disciplines`) дозволи не діють — права дає завідування |
| `read_meetings` / `manage_meetings` | Адмінка засідань (`/admin/meetings`): перегляд усіх / створення, редагування, видалення будь-яких. У домені викладачів (`/meetings`) дозволи не діють |
| `read_materials` / `manage_materials` | Адмінка матеріалів (`/admin/materials`): перегляд усіх / створення, редагування, видалення будь-яких і їх зв'язків. У домені викладачів (`/materials`) дозволи не діють. Міграція видала їх ролям, що мали `read_disciplines` / `manage_disciplines` |
| `read_lessons` / `manage_lessons` | Адмін-панель занять (`/admin/lessons*`): перегляд / усі зміни. У домені викладачів дозволи не діють |
| `read_comments`, `manage_comments` | Оголошені, але в коді поки не перевіряються |

Кожен `manage_*` дає й відповідне читання: читальні ендпоінти приймають і `read_*`, і `manage_*`.

Семестри читає будь-хто з токеном, змінює лише `admin` (див. [Семестри](#семестри)).

## Ієрархія ролей

Дозвіл відкриває ендпоінт, а ієрархія вирішує, **над ким** дозволено діяти. Реалізація — `AuthorityService` (`modules/roles/services/authority.service.ts`), дані завжди беруться з БД.

```
rank(u)             = max(rolePriority ролей u), або -1, якщо ролей немає
isAdmin(u)          = admin ∈ permissions(u)

canManageUser(A, B) = A ≠ B ∧ rank(A) > rank(B)
canManageRole(A, R) = rank(A) > R.rolePriority ∧ (isAdmin(A) ∨ R.permissions ⊆ permissions(A))
```

| Дія | Умова |
|---|---|
| Змінити користувача, його профілі teacher / student, видати reset-токен | `canManageUser` |
| Видати / забрати ролі (при створенні та редагуванні) | `canManageUser` + `canManageRole` для кожної доданої **і** забраної ролі |
| Створити роль | `canManageRole` для нової ролі (її пріоритет < мій ранг) |
| Змінити роль | `canManageRole` для поточного **і** нового стану ролі |
| Видалити роль | `canManageRole` |

Наслідки:
- Рівні за рангом не керують один одним, і це стосується й двох адмінів з однаковим пріоритетом.
- Адмін (seed, пріоритет 100) не може створити роль з пріоритетом ≥ 100.
- Своїм акаунтом керують лише через `/auth/me` (зміна email і пароля з поточним паролем). Через `/users/:id` себе змінити не можна.
- Видавати ролі можна лише нижчі за свій ранг, тож підняти комусь ранг до свого або вище неможливо.
- Читання (`GET /users`, `GET /roles`) ієрархією не обмежене. Відповідь містить `canManage` для поточного користувача.
- Кафедри (`PUT /departments/:id/teachers`, `head`) ієрархію не перевіряють: це організаційні дані, а не акаунт.

## Автентифікація

- `POST /auth/login` → `{ tokens: { accessToken, refreshToken }, user }`. Access-токен містить `{ use: 'access', sub, permissions, roles }`, refresh — `{ use: 'refresh', sub }`. Секрети різні.
- `user` (у login, refresh і `GET /auth/me`) містить профілі `teacher` / `student`. `teacher.headOfDepartmentId` — кафедра, яку користувач очолює, або `null`: за ним фронт вирішує, чи показувати заняття кафедри.
- `POST /auth/refresh` з `Authorization: Bearer <refreshToken>`: токен звіряється з хешем у `users.refreshToken`, видається нова пара (ротація). Один активний refresh на користувача: новий логін розлогінює інші сесії.
- `POST /auth/logout` з `Authorization: Bearer <refreshToken>` (як refresh, а не access) обнуляє `refreshToken`. Так фронт завершує й неактивні збережені акаунти, для яких у нього немає access-токена; застарілий refresh дає 401 і не зачіпає новішу сесію.
- `PUT /auth/me` — зміна email вимагає `currentPassword` (email — це логін). `PUT /auth/me/password` завжди вимагає поточний пароль.
- Скидання пароля без пошти: адмін викликає `POST /users/:id/password-reset-token` і отримує `selector.validator` + `expiresAt` (TTL `PASSWORD_RESET_TTL`, дефолт 24 год), передає користувачу посилання, той викликає `POST /auth/reset-password` `{ token, newPassword }`. Посилання будує фронт: `<origin>/reset-password?token=<selector.validator>` (той самий рядок — у QR). Попередні невикористані токени видаляються; validator зберігається як argon2-хеш.
- `POST /auth/reset-password`: `token` ≤ 256 символів, `newPassword` 8–128. Токен споживається атомарно (SEC-013): в одній транзакції умовний `UPDATE … SET usedAt = now() WHERE id = … AND usedAt IS NULL AND expiresAt > now()` (змінено не рівно 1 рядок — 400) і оновлення пароля з обнуленням refresh-токена. Неіснуючий, використаний, прострочений і невалідний токен дають один і той самий `400 Invalid or expired token`.
- Ліміт на `POST /auth/reset-password`: 30 запитів / 15 хв на IP клієнта (`req.ip`, IPv6 агрегується до /64), понад — 429. `PasswordResetThrottlerGuard` (модуль `auth`), константи — `auth.constants.ts`.
- Адмін встановлює пароль: `PUT /users/:id/password` `{ password }` (8–128), `manage_users` + ієрархія (`assertCanManageUser`). В одній транзакції — новий хеш, обнулення refresh-токена й видалення невикористаних токенів скидання цього користувача. Access-токени лишаються чинними до кінця `JWT_ACCESS_TTL` (SEC-046).
- Rate limit: `ThrottlerModule.forRoot` — в `app.module.ts`, не глобальний (без `APP_GUARD`), іменовані throttler-и `lesson-exports` і `password-reset`. Кожен guard (`UserThrottlerGuard`, `PasswordResetThrottlerGuard`) застосовує лише свій throttler, інші пропускає (SEC-045).
- IP клієнта за reverse proxy: `TRUST_PROXY` — кількість проксі-хопів перед API → express `trust proxy` (SEC-042); ціле ≥ 0, дефолт `1` при `APP_ENV=production`, `0` поза ним, некоректне значення зупиняє старт. Проксі має виставляти `X-Forwarded-For`.
- Адмін може створити користувача без пароля: генерується випадковий, і користувач задає свій через токен скидання.

## Кафедри

- `PUT /departments/:id/teachers` — **повний** склад: викладачі з інших кафедр переводяться сюди, відсутні в списку відв'язуються. Усе в транзакції. Завідувач, що пішов з кафедри, перестає бути завідувачем (і на старій кафедрі теж).
- `PUT /departments/:id/head` — `teacherId` має належати цій кафедрі; `null` знімає завідувача.
- Зміна `departmentId` профілю викладача (`PUT /users/:id/teacher`) теж знімає з нього завідування старою кафедрою.
- Видалення кафедри: якщо в неї є дисципліни — 409 `department-has-disciplines` (`params.count`), нічого не змінюється; спершу треба видалити дисципліни (страховка — FK `ON DELETE RESTRICT`, у гонці — загальний 409 `conflict`). Інакше у викладачів і груп занять `department_id` стає NULL (`ON DELETE SET NULL`), із занять кафедра просто зникає (рядки `lesson_departments` видаляються каскадно).
- Завідувач кафедри редагує всі заняття, серед кафедр яких є його кафедра (`lesson_departments`), і керує групами занять своєї кафедри (див. нижче).

## Дисципліни

Модуль `disciplines`. Дисципліна належить **одній кафедрі** (кафедра-власник), керує нею завідувач цієї кафедри. Склад (`discipline_teachers`) — викладачі будь-яких кафедр. Два домени, як у занять:

- **Домен викладачів** (`/disciplines`): права дає завідування кафедрою, а не `Permission`; actor — той самий `ILessonActorModel` (`@LessonActor()`). Правила — `DisciplineAccessService`.
- **Адмінка** (`/admin/disciplines`): `read_disciplines` / `manage_disciplines`, будь-які дисципліни, `canEdit = true`. `POST` з адмінки — з обов'язковим `departmentId` (неіснуюча кафедра — 400 `departments-not-found`, `field: departmentId`), без автора; `PUT` кафедру не змінює.

| Дія (домен викладачів) | Хто |
|---|---|
| Бачити список і картку | завідувач — лише дисципліни кафедри, яку він очолює |
| Створити | завідувач; кафедра = `actor.headOfDepartmentId` (з body не береться), `createdByTeacherId = actor.teacherId` |
| Перейменувати, змінити склад, видалити | завідувач кафедри-власника (`discipline.departmentId = actor.headOfDepartmentId`) |
| Обрати дисципліну заняття | викладач у складі цієї дисципліни або завідувач її кафедри; адмінка — будь-яку (див. [Хто редагує](#хто-редагує)) |

- Порядок перевірок: не завідувач на `/disciplines*` (крім `usable`) → 403 `discipline-forbidden` **до** пошуку дисципліни; далі 404 `discipline-not-found`; дисципліна іншої кафедри (`GET /:id`, `PUT`, `DELETE`) → 403 `discipline-forbidden` (дисципліни не секретні, тож не 404); потім `discipline-name-taken` (409, `field: name`, у межах кафедри дисципліни) / `teachers-not-found` (400, `field: teacherIds`).
- Відповідь — `{ id, name, departmentId, departmentName, createdByTeacherId, createdByTeacherName, teachers: { id, name, departmentId, departmentName }[] (за ПІБ), lessonsCount, materialsCount, canEdit }`. `canEdit` (перейменувати, склад, видалити) = кафедра дисципліни — та, яку очолює actor. Склад, `lessonsCount` і `materialsCount` списку — по одному запиту на сторінку.
- `GET /disciplines` — дисципліни кафедри, яку я очолюю; `search`, сортування `name, id`.
- `GET /disciplines/usable` — дисципліни, які я можу обрати в занятті: де я у складі, плюс усі дисципліни кафедри, яку я очолюю; без профілю викладача — `[]`. Формат — як у довідника: `{ id, name, departmentId, departmentName }[]`, за `name`, потім `departmentName`.
- Поза своєю кафедрою дисципліна підписується «Назва — Кафедра» (фільтри, селект, деталі заняття; складає клієнт, у xlsx — сервер).
- `name` — 2–150, унікальна в межах кафедри (точний збіг). `teacherIds` — ≤ 500, унікальні UUID, порожній масив дозволено. `PUT /:id/teachers` — **повний** склад (заміна в транзакції).
- `materialsCount` — кількість матеріалів, пов'язаних з дисципліною (`material_disciplines`).
- Видалення: заняття лишаються без дисципліни (`ON DELETE SET NULL`), матеріали лишаються — зникають лише їхні зв'язки з дисципліною (`ON DELETE CASCADE`); попередження з `lessonsCount` і `materialsCount` показує клієнт.
- `GET /disciplines/my` — дисципліни, де я у складі (без вимоги завідування; без профілю викладача — `[]`): `{ id, name, departmentId, departmentName, materialsCount }[]`, за назвою, потім кафедрою.

## Навчальні матеріали

Модуль `materials`. Матеріал — посилання на зовнішній ресурс, **власний ресурс викладача** (бібліотека). Сервер посилання **ніколи не відкриває** (не завантажує, не робить прев'ю), лише зберігає й віддає. Студентам, анонімам і користувачам без профілю викладача матеріалів не існує. Матеріал пов'язується (багато-до-багатьох) з дисциплінами, заняттями й засіданнями; видалення сутності прибирає лише зв'язок. Два домени:

- **Домен викладачів** (`/materials`, `/disciplines/:id/materials`, `/lessons/:id/materials`, `/meetings/:id/materials`): actor — `@LessonActor()`, правила — `MaterialAccessService`, дозволи не діють.
- **Адмінка** (`/admin/materials`): `read_materials` — бачити всі; `manage_materials` — усе інше. Без `MaterialAccessService`.

**Видимість.** Без профілю викладача — нічого. Інакше матеріал видимий, якщо виконується хоча б одне: (1) я автор; (2) він пов'язаний з дисципліною, де я у складі або яку очолює моя кафедра; (3) він пов'язаний із заняттям, яке я можу редагувати (той самий предикат, що `LessonAccessService.canEdit`, SQL — `applyEditable`); (4) він пов'язаний із засіданням, видимим мені (`MeetingAccessService.applyVisibility`). `canSee` і `applyVisibility` — один предикат, SQL — лише `EXISTS` без фільтрувальних JOIN (SEC-058). Невидимий або неіснуючий → 404 `material-not-found` на всіх ендпоінтах домену викладачів.

**Право на ціль** (`canEditTarget`): дисципліна — я у складі або завідувач її кафедри (`DisciplineAccessService.applyMaterialsVisibility`); заняття — `LessonAccessService.canEdit`; засідання — я автор (`MeetingAccessService.canEdit`).

| Дія (домен викладачів) | Хто |
|---|---|
| Створити | будь-який викладач (автор = actor); без профілю — 403 `teachers-only` |
| Редагувати, видалити матеріал | лише автор (завідувач — ні), інакше 403 `material-edit-forbidden` |
| Прив'язати | бачить матеріал **і** має право на ціль |
| Відв'язати | (автор і бачить матеріал) **або** має право на ціль |

- `PUT` / `DELETE /materials/:id`: 404 → 403 `material-edit-forbidden` → запис. `DELETE` повертає матеріал у стані до видалення.
- `POST /materials/:id/links` `{ type, targetId }`: 404 матеріалу → ціль не існує або невидима → 404 `discipline-not-found` / `lesson-not-found` / `meeting-not-found` (дисципліна «невидима» = немає права на неї) → немає права на ціль → 403 `material-link-forbidden` → уже пов'язано → 200 без змін (ідемпотентно) → ліміт → 409 `material-links-limit-reached` → вставка.
- `DELETE /materials/:id/links/:type/:targetId`: 404 матеріалу → зв'язку немає → 404 `material-link-not-found` → немає права відв'язати → 403 `material-link-forbidden` → видалення. Відповідь — матеріал після зміни (навіть якщо actor його більше не бачить).
- `POST /materials` body `{ title, url, description?, link?: { type, targetId } }` → 201; `link` — атомарна прив'язка на створенні за правилами «Прив'язати» (ті самі помилки).
- Body `POST` / `PUT` (повна заміна): `title` (trim, 1–200), `url` (trim, ≤ 2048, `IsSafeHttpsUrl`), `description?` (≤ 2000; порожній рядок → `null`). Автор — лише з actor-а (адмінка — `null`), на `PUT` не змінюється. `link.type` — `discipline` | `lesson` | `meeting` (`invalid-option`), `link.targetId` — UUID (`invalid-id`); те саме для `:type` / `:targetId` у шляху (400 `validation-failed`).
- `IsSafeHttpsUrl` (`src/shared/validation/`, SEC-052): розбір WHATWG `URL`, лише `https:`, без логіна / пароля, непорожній host, без пробілів, керівних символів і `\`; довжина ≤ 2048 і до, і після нормалізації. Зберігається `href` (IDN — punycode). Порт, query, фрагмент, IP і `localhost` дозволені. Помилка — код поля `invalid-url`.
- Ліміти: 500 матеріалів на автора → 409 `materials-limit-reached` (`params.max`), підрахунок і вставка — в транзакції з `FOR UPDATE` рядка викладача (SEC-054); адмінка (автор `null`) — без ліміту. Зв'язків у цілі: дисципліна 200, заняття 50, засідання 100 → 409 `material-links-limit-reached` (`params.max`), `FOR UPDATE` рядка цілі; діють і в адмінці.

**Відповідь** `MaterialItem`: `{ id, title, url, description, createdByTeacherId, createdByTeacherName, createdAt, updatedAt, canEdit, links: { disciplines: { id, name, departmentName, canUnlink }[] (за назвою, кафедрою), lessons: { id, date, lessonTypeName, disciplineName, lessonGroupName, canUnlink }[] (за датою), meetings: { id, title, date, canUnlink }[] (за датою) }, hiddenLinksCount }`.
- `canEdit` — я автор; в адмінці — є `manage_materials` (або `admin`) у токені. `canUnlink` — за таблицею вище; в адмінці — `canEdit`.
- `links` домену викладачів: дисципліни — завжди (назви не секретні); заняття — лише видимі мені (`LessonAccessService.applyVisibility`); засідання — лише видимі мені. Решта — лише кількістю в `hiddenLinksCount`. В адмінці — усі зв'язки, `hiddenLinksCount = 0`.
- Зв'язки й прапорці для сторінки — фіксована кількість запитів (без N+1).

**Списки.**
- `GET /materials` — видимі мені: `scope` (`all` | `own`, дефолт `all`), `search` (≤ 100, `ILIKE` за `title`, `description`), `disciplineIds[]` (≤ 100, пов'язані з будь-якою), `unlinked` (`true` / `1` — без жодного зв'язку), `notLinkedToType` + `notLinkedToId` (лише разом, інакше 400 `validation-failed`; для пікера), `page`, `pageSize` (0–100, дефолт 20); за `updatedAt DESC, id DESC`; без профілю викладача — порожньо.
- За сутністю — `MaterialItem[]` без пагінації, за `createdAt` зв'язку `DESC`: `GET /disciplines/:id/materials` — без права на дисципліну 404 `discipline-not-found`, усі пов'язані; `GET /lessons/:id/materials` — невидиме заняття 404 `lesson-not-found`, пов'язані **й видимі** мені; `GET /meetings/:id/materials` — невидиме засідання 404 `meeting-not-found`, усі пов'язані (видимість засідання дає видимість матеріалу).
- `GET /admin/materials` — усі: `search`, `authorIds[]` (`teachers.id`, ≤ 100), `departmentIds[]` (кафедра автора, ≤ 100), `disciplineIds[]`, `withoutAuthor`, `unlinked`, `page`, `pageSize`; той самий порядок. Адмін-`POST` — без автора й ліміту на автора, `link` — будь-яка наявна ціль; адмін-зв'язки — будь-які наявні цілі, ліміти зв'язків і ідемпотентність ті самі.

## Засідання

Модуль `meetings`. Засідання (збори викладачів) — окрема від занять сутність, **лише для профілів викладачів**: студентам, анонімам, `/schedule` і користувачам без профілю викладача засідань не існує; адмін працює з ними лише в адмінці. Два домени, як у занять:

- **Домен викладачів** (`/meetings`): actor — `ILessonActorModel` (`@LessonActor()`), правила — `MeetingAccessService`, дозволи не діють.
- **Адмінка** (`/admin/meetings`): `read_meetings` — бачити всі; `manage_meetings` — створювати, редагувати, видаляти будь-які; `canEdit` = є `manage_meetings` або `admin` у токені. Без `MeetingAccessService`; `POST` — без автора.

**Видимість.** Засідання видиме actor-у з профілем викладача, якщо він автор, або серед `meeting_teachers`, або його кафедра (`teachers.department_id`, рахується **під час читання**) серед `meeting_departments`. Невидиме чи неіснуюче → 404 `meeting-not-found` на всіх ендпоінтах домену викладачів, зокрема `PUT` / `DELETE`. `canSee` і `applyVisibility` — один предикат (SQL — `EXISTS`, без фільтрувальних JOIN; SEC-058); через нього йдуть `GET my`, `GET /:id`, `PUT`, `DELETE`, `nextMeeting` в Overview, видимість матеріалів і їх зв'язків із засіданнями.

| Дія (домен викладачів) | Хто |
|---|---|
| Створити | завідувач будь-якої кафедри, з будь-якими кафедрами й викладачами; інакше 403 `meeting-create-forbidden` |
| Редагувати, видалити | автор (`createdByTeacherId = actor.teacherId`), навіть якщо вже не завідувач; видиме, але не моє → 403 `meeting-edit-forbidden` |

- Порядок: невидиме / неіснуюче → 404 → не автор → 403 → учасники, кафедри, викладачі, матеріали → запис. На `POST` спершу 403 `meeting-create-forbidden`.
- Відповідь — `{ id, title, date, duration, meetingUrl, notes, createdByTeacherId, createdByTeacherName, departments: { id, name }[] (за назвою), teachers: { id, name }[] (за ПІБ), materials: { id, title }[] (за назвою, **без `url`**), canEdit }`. Учасників і матеріали бачить кожен, хто бачить засідання; повні дані матеріалів — `GET /meetings/:id/materials`.
- Body `POST` / `PUT` (обидва домени; `PUT` — повна заміна полів і складів у транзакції): `title` (trim, 1–200), `date` (у межах ±5 років від поточної дати, інакше `invalid-date`), `duration` (ціле, 5–1440), `meetingUrl?` (trim, порожній → `null`, ≤ 2048, `IsSafeHttpsUrl`, зберігається `href`), `notes?` (trim, ≤ 10000, порожній → `null`), `departmentIds`, `teacherIds`, `materialIds` (UUID, унікальні, ≤ 100 / 500 / 100, дефолт `[]`; `materialIds` — повний набір пов'язаних матеріалів). Автор — лише з actor-а, на `PUT` не змінюється.
- Хоча б одна кафедра або викладач — інакше 400 `meeting-participants-required` (`field: teacherIds`); неіснуючі кафедри / викладачі — 400 `departments-not-found` / `teachers-not-found`.
- Сервер не логує `meetingUrl` і не вставляє його в тексти помилок (SEC-062).

**Пов'язані матеріали (`materialIds`).** Без затвердження: матеріал може бути на скількох завгодно засіданнях.
- Доданий матеріал має існувати **і** бути видимим автору зміни за [правилами матеріалів](#навчальні-матеріали); інакше 400 `materials-not-found` (`field: materialIds`) без розрізнення причини. Адмінка — будь-які наявні матеріали.
- Перевіряються лише **додані** матеріали; прибрані — без перевірки (автор засідання має право на ціль); наявні лишаються зі своїм `createdAt` зв'язку, навіть якщо автор втратив до них доступ.
- Ті самі зв'язки змінюються й через `POST|DELETE /materials/:id/links` (ліміт 100 на засідання). Видалення засідання чи матеріалу прибирає зв'язок (каскад).

**Списки.**
- `GET /meetings/my?from&to` — видимі мені засідання, що **перетинають** `[from, to)` (`date < to AND date + duration > from`), за `date, id`; без профілю викладача — `[]`. `from`, `to` — обов'язкові ISO 8601, `to` не раніше `from` і не далі 62 днів (`invalid-period`, `field: to`, `params.maxDays`).
- `GET /meetings/created` — створені мною: `page`, `pageSize` (0–100, дефолт 20), `search` (за `title`, ≤ 100), `dateFrom`, `dateTo` (за `date`, включно); за `date DESC, id DESC`; без профілю викладача — порожньо.
- `GET /admin/meetings` — те саме для всіх засідань + `departmentIds[]` (≤ 100; засідання, де серед учасників будь-яка з кафедр).

## Заняття — правила доступу

Заняття живуть у двох доменах, і вони свідомо не перетинаються:

- **Домен викладачів** (`/lessons`, `/lessons-groups`). Права визначаються лише участю в занятті та завідуванням кафедрою, дозволи (`Permission`) тут ролі **не грають**. Правила — `services/lesson-access.service.ts`.
- **Адмін-панель** (`/admin/lessons`, `/admin/lessons-groups`). Доступ дає `read_lessons` / `manage_lessons` (admin проходить завжди). Будь-які заняття, без обмежень видимості, складу викладачів чи кафедри. Адмін без профілю викладача в домені викладачів не має жодних особливих прав.

### Хто редагує

| Хто | Що може |
|---|---|
| Будь-який викладач заняття (`teacher_lesson`) | Усе: поля, кафедри, склад викладачів і груп, групу занять, видалення, генерацію серії від заняття |
| Завідувач кафедри | Те саме для всіх занять, серед кафедр яких є його, навіть якщо він їх не викладає |
| Адмін | Усе через адмін-панель, зокрема створення занять і серій від імені будь-яких викладачів. Сам до викладачів не додається й власником не стає (профіль викладача не потрібен); група серії з адмінки — без автора й кафедри, тож у домені викладачів її ніхто не перейменовує й не наповнює, а її заняття, як і будь-які, редагують їхні викладачі й завідувачі кафедр |

Правила створення в домені викладачів:
- створювати може лише користувач із профілем викладача;
- автор **завжди** серед `teacherIds`, зокрема завідувач, що створює заняття своєї кафедри (інакше 400; `LessonAccessService.assertIsAuthorAmongTeachers`). Те саме для `POST /lessons-groups/with-lessons`. Адмінки це не стосується;
- кафедри (`departmentIds`, 0..N) — лише кафедри викладачів цього заняття (свою й співвикладачів), щоб заняття не можна було передати непов'язаній кафедрі та її завідувачу. Перевіряються лише **додані** кафедри: наявні лишаються, навіть якщо їхній викладач пішов із заняття. Адмін ставить будь-які (`LessonAccessService.assertCanAddLessonDepartments`);
- співвикладачі можуть бути з будь-якої кафедри;
- група занять **необов'язкова**: це зв'язка для серій і логічно пов'язаних занять, а не атрибут кожного заняття. `lessonGroupId` (якщо є) — група, яку автор може використати; `null` у `PATCH` виймає заняття з групи;
- `lessonTypeId` **обов'язковий** у створенні (будь-який наявний тип, доступ до типу не обмежується); у `PATCH` — опційний, але не `null` (400 `validation-failed`). Неіснуючий тип — 400 `lesson-type-not-found`, `field: lessonTypeId`, до запису;
- `disciplineId` опційний (`null` / відсутнє на створенні — без дисципліни; `null` у `PATCH` прибирає дисципліну — це може будь-хто, хто редагує заняття; відсутнє в `PATCH` — без змін). Неіснуюча — 400 `discipline-not-found`, `field: disciplineId`. Перевіряється лише **нове** значення (на створенні — будь-яке не-`null`, у `PATCH` — якщо відрізняється від поточного): поставити його може викладач у складі цієї дисципліни або завідувач її кафедри, інакше 403 `discipline-forbidden`, `field: disciplineId` (`DisciplineAccessService.assertCanUseDiscipline`, виклик — `ManagedLessonsService.assertCanUseDiscipline`: спершу існування, потім право). Уже встановлену дисципліну не скидаємо, навіть коли викладач вийшов зі складу. Адмін ставить будь-яку наявну;
- `semesterId` опційний (`null` — без семестру); сервер перевіряє лише, що семестр існує (інакше 400 `semester-not-found`, `field: semesterId`). Відповідність дати заняття періоду семестру **не** перевіряється: заняття може належати семестру й поза його межами (додаткова сесія, перескладання).

Інваріанти: у заняття завжди є хоча б один викладач, і всі вони існують (`LessonsService.assertTeachersExist`). Викладач може прибрати себе із заняття і після цього втрачає доступ.

### Видимість (`LessonVisibility`)

| Значення | Хто бачить |
|---|---|
| `all` (за замовч.) | Усі, включно з анонімами публічного розкладу |
| `involved` | Викладачі заняття, завідувачі його кафедр, студенти його груп. Для решти заняття **не існує** (404, а не 403) |

`ILessonActorModel` (`@LessonActor()`) описує користувача в домені викладачів: `teacherId`, `departmentId` (кафедра викладача), `headOfDepartmentId`, `studentGroupId`. Для аноніма всі поля `null`. Для прихованого заняття редагування й видалення теж дають 404; для видимого, але чужого — 403.

Кожне заняття у відповіді має `canEdit` для поточного користувача (у адмін-панелі завжди `true`).

Крім id (`teacherIds`, `studentGroupIds`, `departmentIds`, `lessonGroupId`, `lessonTypeId`, `disciplineId`) заняття у відповіді несе назви для показу: `teachers` / `studentGroups` / `departments` (`{ id, name }[]`), `lessonGroupName`, `semesterName`, `lessonTypeName` (завжди є), `disciplineName` і `disciplineDepartmentName` (кафедра дисципліни; обидва `null` без дисципліни). Тож клієнтам, зокрема анонімному `/schedule`, довідники не потрібні.

### Мої заняття (`LessonScope`)

`GET /lessons/my?scope=` — заняття, пов'язані з користувачем. Предикати живуть у `LessonAccessService.applyScope` і збігаються з частинами `canEdit` / `canSee`, тож видимість такі заняття ніколи не ховає.

| `scope` | Що повертає | Для кого порожньо |
|---|---|---|
| `teaching` | я серед викладачів заняття (сам чи разом з іншими) | немає профілю викладача |
| `department` | серед кафедр заняття є та, яку я очолюю | не завідувач |
| `studying` | заняття моєї студентської групи | немає профілю студента або групи |
| без `scope` | `teaching` ∪ `studying` | |

«Усі доступні заняття» — це `GET /lessons/list`: публічні плюс приховані, у яких я учасник.

### Фільтри списків занять

Спільні для `/lessons/list`, `/lessons/my` і `/admin/lessons` (`LessonsService.buildLessonsQuery`). Масив означає «будь-яке зі значень», різні фільтри поєднуються через AND.

| Фільтр | Суть |
|---|---|
| `dateFrom`, `dateTo` | межі `lessons.date`; за нею ж сортуються всі списки |
| `search` | `ILIKE` за назвою й нотаткою заняття, назвою групи занять (курсу), ПІБ викладачів, назвами студентських груп |
| `teacherIds[]`, `studentGroupIds[]`, `departmentIds[]`, `lessonGroupIds[]`, `semesterIds[]`, `lessonTypeIds[]`, `disciplineIds[]` | за відповідними зв'язками (`search` тип і дисципліну не враховує) |
| `withoutLessonGroup` | лише заняття без групи (`true` / `1`) |
| `groupTagIds[]` | заняття, де хоча б одна студентська група має один із тегів |
| `visibility` | звужує те, що користувач і так бачить |
| `page`, `pageSize` | опційно; без них повертається весь список (для календаря), завжди у форматі `{ items, meta }` і за датою |

### Групи занять

| Дія | Хто може (домен викладачів) |
|---|---|
| Бачити список | Будь-хто з токеном. `GET /lessons-groups/usable` — лише ті, куди я можу класти заняття (`{ id, name }[]` для селекта; `LessonAccessService.applyUsableGroups`); `GET /lessons-groups/usable/list` — ті самі групи сторінками, у форматі `GET /lessons-groups/list` з прапорцем `canManageLessons` (список викладача на `/dashboard/teaching`) |
| Створити | Викладач; кафедра — жодна або власна. Автор записується в `createdByTeacherId` |
| Покласти в групу заняття, згенерувати серію в ній | Автор групи або член її кафедри (і заняття має бути доступне для редагування) |
| Перейменувати / видалити | Автор групи або завідувач її кафедри |
| Додати наявні заняття, вийняти заняття з групи | Лише автор групи (`canManageGroupLessons`; завідувач кафедри — ні). Вийняти можна будь-яке заняття групи, додати — лише ті, де я серед викладачів (зокрема з іншої групи: заняття переходить у мою) |

### Шари сервісів

| Сервіс | Роль |
|---|---|
| `LessonAccessService` | Правила домену викладачів: actor, `canEdit`, `canSee`, `applyVisibility`, групи, assert-и |
| `LessonsService` / `LessonsGroupsService` | Логіка **без перевірок доступу**: CRUD, `buildLessonsQuery`, `getPage` / `getList`, серії. Адмін-контролери викликають їх напряму |
| `ManagedLessonsService` / `ManagedLessonGroupsService` | Домен викладачів: спершу правила, потім базові сервіси, і `canEdit` перераховується для actor-а |
| `DisciplineAccessService` (модуль `disciplines`) | Правила дисциплін домену викладачів: завідування (`canManage`), керування дисципліною своєї кафедри (`canEdit` / `assertCanEdit`, прапорець `canEdit` — `withFlags`), вибір дисципліни заняття (`canUseDiscipline` / `assertCanUseDiscipline` / `applyUsable`), право прив'язувати матеріали до дисципліни й бачити її список матеріалів (`applyMaterialsVisibility`, те саме правило). Живе в окремому `DisciplineAccessModule`, який імпортують `LessonModule`, `DisciplinesModule` і `MaterialAccessModule` — так модулі не утворюють циклу (`DisciplinesModule` імпортує `LessonModule` заради actor-а) |
| `DisciplinesService` / `ManagedDisciplinesService` | Дисципліни без перевірок доступу (адмін-контролер напряму) / домен викладачів: спершу правила, потім базовий сервіс, прапорці для actor-а |
| `MaterialAccessService` (модуль `materials`) | Правила матеріалів домену викладачів: видимість (`canSee` / `applyVisibility` — один предикат через `EXISTS` поверх `DisciplineAccessService.applyMaterialsVisibility`, `LessonAccessService.applyEditable`, `MeetingAccessService.applyVisibility`), видимість зв'язків (`linksRestriction`), редагування автором (`canEdit` / `assertCanEdit`), право на ціль (`canEditTarget`, `assertCanLink`, `assertCanUnlink`, `assertCanSeeTarget`), прапорці `canEdit` / `canUnlink` — `withFlags` (по запиту на тип цілі для всієї сторінки). Живе в окремому `MaterialAccessModule` (імпортує `LessonModule`, `DisciplineAccessModule`, `MeetingAccessModule`), який імпортують `MaterialsModule` і `MeetingsModule` — циклу немає |
| `MaterialsService` / `ManagedMaterialsService` | Матеріали й зв'язки без перевірок доступу (адмін-контролер напряму; `canEdit` читальних адмін-ендпоінтів — з дозволів токена; видимість передається обмеженнями запиту; зв'язки сторінки — фіксована кількість запитів) / домен викладачів: видимість → ціль чи автор → базовий сервіс з обмеженнями → прапорці для actor-а |
| `MeetingAccessService` (модуль `meetings`) | Правила засідань домену викладачів: видимість (`canSee` / `applyVisibility` — один предикат, `getVisibleIds` для списку), створення (`canCreate` / `assertCanCreate`), редагування автором (`canEdit` / `assertCanEdit`, прапорець — `withFlags`). Живе в окремому `MeetingAccessModule` (лише `MeetingEntity`), який імпортують `MeetingsModule`, `MaterialAccessModule` і `StatsModule` (`nextMeeting`) |
| `MeetingsService` / `ManagedMeetingsService` | Засідання без перевірок доступу (адмін-контролер напряму; видимість і правило матеріалів передаються обмеженнями запиту) / домен викладачів: видимість → автор → базовий сервіс з `applyVisibility` і `MaterialAccessService.applyVisibility` для доданих матеріалів, прапорці для actor-а |
| `MyLessonsService` | `/lessons/my`: базовий запит + `applyScope` |
| `StatsService` (модуль `stats`) | `/stats/overview`: персональні лічильники — `applyScope` окремо для `teaching` і `studying`, `nextMeeting` — `MeetingAccessService.applyVisibility`, загальні — без правил доступу |
| `LessonsExportDataService` / `LessonExportsService` (модуль `lesson-exports`) | Джерело занять експорту визначає ендпоінт: `department` — базовий запит + `applyScope(department)`, `admin` — базовий запит без правил видимості. Хто може експортувати в домені викладачів — `LessonAccessService.assertCanExport`; адмін-ендпоінт — лише `PermissionsGuard`, без `LessonAccessService`. `LessonExportsService` — спільні для обох ендпоінтів перевірки, слоти, дедлайн і потік файлу у відповідь |

Нова дія над заняттями: правило → `LessonAccessService`, логіка → `LessonsService`, зв'язка → `Managed*Service`, ендпоінт → контролер з `@LessonActor()`. Адмін-варіант — в `admin-*.controller.ts` поверх базового сервісу.

Список груп занять (`GET /lessons-groups/list`, `GET /lessons-groups/usable/list`, `GET /admin/lessons-groups`) відсортований за назвою; кожен рядок має `departmentName`, `createdByTeacherName`, `lessonsCount` і період `firstLessonDate`–`lastLessonDate` (найраніша й найпізніша `date` її занять).

### Серії занять

- `POST /lessons-groups/with-lessons` — нова група й заняття на кожну з дат: `{ lessonGroup: { name, note? }, lesson: <поля POST /lessons без date і lessonGroupId>, dates: Date[] (1–200) }`. Дати — готовий список: правило повторення (щодня, по днях тижня, раз на два тижні, вручну) будує клієнт, тож сервер створює рівно те, що користувач бачив у попередньому перегляді; дублікати відкидаються, заняття йдуть за датою. Ті самі правила, що й для одного заняття (автор серед викладачів, кафедри викладачів); `lesson.lessonTypeId` обов'язковий — усі заняття серії отримують цей тип; `lesson.disciplineId?` — дисципліна всіх занять серії (існування й право, як для одного заняття, — один раз); усі посилання (викладачі, кафедри, семестр, тип, дисципліна) перевіряються до запису групи. Автор — `createdByTeacherId` групи, кафедри в групи немає.
- `POST /lessons-groups/:lessonGroupId/lessons` — заняття в **наявну** групу на кожну з дат: `{ lesson, dates }` (той самий формат без `lessonGroup`). Крім правил заняття, автор має могти використати групу (`canUseGroup`). `GET /lessons-groups/my` — групи, автор яких я (`{ id, name }[]` для вибору наявної групи у формі).
- `POST /lessons-groups/generate-series` — копіює наявне заняття (`baseLessonId`) на нові дати: `dates[]` або `intervalDays` + `repeatCount` (нові заняття **після** базового). Копіюються викладачі, групи, кафедри, видимість, тип заняття, дисципліна (без перевірки права: значення не нове). Базове заняття має бути в групі (інакше 400): серія живе в групі.
- **Семестр занять серії** — `semesterMode` у корені body (поруч із `dates` / `lesson`; у `generate-series` — з `baseLessonId`), дефолт `fixed`:
  - `none` — усі заняття без семестру;
  - `fixed` — у всіх той самий семестр: `lesson.semesterId` (у `generate-series` — семестр базового заняття), `null` → без семестру;
  - `by-date` — кожне заняття отримує семестр, що містить його день у `SCHEDULE_TZ`, або жодного. Семестри для всіх дат визначаються одним запитом (`SemesterResolver`).
  У `none` і `by-date` `lesson.semesterId` ігнорується й не перевіряється.
- Заняття створюються в циклі без транзакції; помилки вхідних даних відсікаються перевірками до запису, тож частину серії може лишити лише збій самої БД.
- Обидва ендпоінти мають адмін-аналоги в `/admin/lessons-groups`.

### Керування групою (адмінка)

Викладацькі аналоги `PUT /lessons-groups/:id/lessons` і `POST /lessons-groups/:id/lessons/remove` мають той самий формат `{ lessonIds }` і ті самі відповіді, але дозволені лише автору групи. Для додавання кожне заняття має існувати й мати мене серед викладачів, інакше 403 і нічого не змінюється. Видалити заняття разом із групою викладач не може.

- `DELETE /admin/lessons-groups/:id?withLessons=true` — разом із заняттями групи (в одній транзакції); без параметра заняття лишаються без групи.
- `PUT /admin/lessons-groups/:id/lessons` `{ lessonIds }` (1–200) — наявні заняття в групу, зокрема з іншої групи; усі мають існувати (інакше 400, нічого не змінюється). Відповідь — кількість.
- `POST /admin/lessons-groups/:id/lessons/remove` `{ lessonIds }` — виймає заняття з **цієї** групи (заняття інших груп не чіпає); відповідь — скільки вийнято.
- `POST /admin/lessons/delete` `{ lessonIds }` — кілька занять одразу; відсутні id пропускаються, відповідь — скільки видалено.

### Експорт занять в Excel

Модуль `lesson-exports`, два ендпоінти — відповідь одразу потік xlsx. Файли на сервері не зберігаються (немає задач, черги, статусів). Експорт доступний лише на сторінці завідувача кафедри й в адмін-панелі; звичайним викладачам і студентам — ні.

| Ендпоінт | Хто | Джерело | Тіло |
|---|---|---|---|
| `POST /lessons/exports` | Лише завідувач кафедри (`headOfDepartmentId`), `LessonAccessService.assertCanExport(actor, kind, scope)`, default-deny. Інакше 403 `Only the head of a department may export its lessons` | Заняття його кафедри: `buildLessonsQuery` + `applyScope([department])`, як `GET /lessons/my?scope=department` | `{ kind, scope: 'department', params }`; `scope` обов'язковий, інше значення — 400 |
| `POST /admin/lessons/exports` | `read_lessons` / `manage_lessons` (`PermissionsGuard`; admin завжди) | Усі заняття, зокрема приховані: `buildLessonsQuery`, як `GET /admin/lessons` | `{ kind, params }` (`scope` відкидається whitelist-ом) |

- **Джерело визначає ендпоінт (+ `scope`)**, не клієнтські фільтри: фільтри `params` лише звужують його. Вид `filtered_list` — список із тими самими фільтрами, що й у відповідному `GET`; період `dateFrom`–`dateTo` обов'язковий (≤ 366 днів). Невідомий вид / scope — відмова (default-deny, SEC-029).
- **Спільне для обох**: throttler (один лічильник на користувача для обох ендпоінтів), слоти, ліміт занять, дедлайн і потік.
- **Порядок, усе до першого байта** (помилки — звичайний JSON): throttler 10 запитів / 60 с на користувача (429) → валідація (400) → доступ (403: `assertCanExport` або `PermissionsGuard`, в адмінці він іде ще до throttler-а) → якщо клієнт уже закрив з'єднання — нічого не робиться, слот не захоплюється → один експорт одночасно на користувача (вже є активний — 429 `export-in-progress`) → слот семафора `EXPORTS_MAX_CONCURRENT` (дефолт 2, немає вільного — 503) → `COUNT` тим самим запитом, понад `EXPORTS_MAX_LESSONS` (дефолт 20 000) — 400 → заголовки й потік (200).
- **Колонки** (`params.columns`, порядок файлу): `date`, `startTime`, `endTime`, `duration`, `name`, `lessonType` («Тип» / «Type»), `discipline` («Дисципліна» / «Discipline», значення «Назва — Кафедра», порожньо без дисципліни), `lessonGroup`, `teachers`, `studentGroups`, `departments`, `visibility`, `note`; без `columns` — усі, крім `visibility`. Фільтри `params` — ті самі, що в `GET`, id-масиви ≤ 100.
- **Генерація** — порціями по 500 за `(date, id)`; між порціями очікується `drain` відповіді. Обрив клієнта зупиняє читання з БД. Дедлайн 120 с стартує одразу після захоплення слоту й покриває `COUNT`: спрацював до заголовків — 503 JSON, після — з'єднання обривається, як і за будь-якої помилки після першого байта (JSON уже неможливий, SEC-026). Слот користувача й слот семафора звільняються завжди.

## Семестри

Модуль `semester`. Семестр — проміжок **календарних днів** `[dateFrom, dateTo]` включно (колонки `date`, в API — рядки `YYYY-MM-DD`). Період — щонайбільше 366 днів, `dateTo ≥ dateFrom` (`invalid-period`, `field: dateTo`, `params.maxDays`). Назва — 3–100 символів.

- **Один семестр у момент часу.** Періоди семестрів не перетинаються; проміжки між ними (канікули) — звичайні дні без семестру. Сервіс перевіряє перетин до запису й віддає 409 `semester-overlap` з `params: { name, dateFrom, dateTo }` першого (за `dateFrom`) семестру, з яким перетин. Страховка від гонок — БД: `CHECK ("dateFrom" <= "dateTo")` і `EXCLUDE USING gist (daterange("dateFrom", "dateTo", '[]') WITH &&)` з назвою `semesters_no_overlap` (`DEFERRABLE INITIALLY IMMEDIATE`); порушення constraint-а — той самий 409, але без `params`.
- **День заняття** — `lessons.date` у поясі розкладу `SCHEDULE_TZ` (дефолт `Europe/Kyiv`): `(date AT TIME ZONE tz)::date`. Заняття без `date` дня не мають: не потрапляють у preview, не прив'язуються через `attachLessons`, у `by-date` лишаються без семестру.
- **Прив'язка заняття — асоціація**, а не похідна від дати: заняття може належати будь-якому семестру, зокрема поза його межами, або жодному. Зміна меж семестру прив'язані заняття не чіпає: вони лишаються прив'язаними, навіть опинившись поза періодом (попереджає клієнт через preview).
- **`attachLessons`** у `POST` / `PUT /:id` — у тій самій транзакції, що й запис семестру, прив'язує заняття **без семестру**, чий день у (новому) періоді: `{ mode: 'all' }` — усі такі на момент запиту; `{ mode: 'selected', lessonIds }` (1–2000, унікальні UUID) — лише такі з переліку, решта мовчки пропускаються (дані змінились після preview). `attachedCount` — скільки прив'язано фактично.
- **Видалення** відв'язує заняття (`semester_id = NULL`, FK `ON DELETE SET NULL`), вони лишаються в розкладі. Відповідь — `{ semester, detachedCount }`. Перелік прив'язаних занять для попередження клієнт бере з `GET /admin/lessons?semesterIds=<id>`.
- **Пакетна зміна меж** `PUT /semesters/periods` `{ items: { id, dateFrom, dateTo }[] }` (1–10, унікальні `id`) — одна транзакція з `SET CONSTRAINTS semesters_no_overlap DEFERRED`: спершу оновлюються всі періоди, потім перевіряються перетини (між собою й з рештою) → 409 `semester-overlap` без `field` і відкат. Так сусіди зсувають спільну межу без проміжного перетину. Заняття не змінюються. Будь-який неіснуючий `id` — 404. Відповідь — оновлені семестри за `dateFrom`.
- **Preview** `POST /semesters/preview` `{ semesterId?, dateFrom, dateTo }` (200) нічого не змінює й повертає `{ overlaps, lessonsOutside, unassignedInside }`: `overlaps` — інші семестри (крім `semesterId`), що перетинаються з періодом; `lessonsOutside` — лише з `semesterId`: його заняття, чий день поза періодом (без `semesterId` — порожньо); `unassignedInside` — заняття без семестру, чий день у періоді. Вибірки — `{ items, count }`: перші 200 за `(date, id)` (`{ id, name, date, duration, lessonGroupName, studentGroups, semesterId }`, групи за назвою) і загальна кількість.
- **Читання** — будь-хто з токеном: `GET /semesters` (`lessonsCount` — усі прив'язані заняття; сортування `dateFrom, id`; фільтри `dateFrom` / `dateTo` — семестри, що **перетинаються** з інтервалом; `search`, `page`, `pageSize` ≤ 100), `GET /semesters/:id`, `GET /semesters/current` (семестр, що містить сьогоднішній день у `SCHEDULE_TZ`, або `null`), словник `GET /dictionaries/semesters` (`{ id, name, dateFrom, dateTo }[]` за `dateFrom`). Зміни й preview — лише `admin`.
- Неіснуючий семестр на ендпоінтах семестрів — 404 `semester-not-found`; у полі `semesterId` заняття — 400 `semester-not-found`.

## Статистика Overview

Модуль `stats`, `GET /stats/overview` 🔑 — дані для карток домашньої сторінки (`/dashboard`). Доступ — `JwtAccessGuard` без `PermissionsGuard`: будь-який авторизований користувач; actor — `@LessonActor()`. Query `tz` — IANA-пояс (`@IsTimeZone`, ≤ 64 символи; невалідний — 400 `validation-failed`), дефолт — `SCHEDULE_TZ`, як в експорті.

Відповідь `{ currentSemester, semesterLessons, studentGroups, teachers, personal: { teaching, studying } }`:

| Поле | Що рахується |
|---|---|
| `currentSemester` | `SemestersService.getCurrent()` — той самий семестр, що `GET /semesters/current` (містить сьогодні в `SCHEDULE_TZ`, не в `tz`), або `null` |
| `semesterLessons` | `COUNT` занять, **прив'язаних** до поточного семестру (`semester_id`), зокрема поза його межами — як `lessonsCount` у `GET /semesters`; `null`, якщо семестру немає |
| `studentGroups` | `COUNT` усіх студентських груп |
| `teachers` | `COUNT` усіх профілів викладачів |
| `personal.teaching` | заняття, де я серед викладачів (`applyScope([teaching])`, як `GET /lessons/my?scope=teaching`); `null` без профілю викладача |
| `personal.studying` | заняття моєї групи (`applyScope([studying])`, як `?scope=studying`); `null` без профілю студента або групи |

Кожна роль — `{ nextLesson, weekLessons, todayLessons }`:

- `nextLesson` — найближче заняття ролі з `date > now` (момент сервера), порядок `date, id`: `{ id, name, date, duration }` або `null`. Заняття без дати не враховуються.
- `weekLessons` — заняття ролі в поточному ISO-тижні в `tz`: з понеділка 00:00 до наступного понеділка 00:00.
- `todayLessons` — заняття ролі за поточну добу в `tz`.

Профіль ролі (дані віджета профілю, щоб клієнт не тягнув довідники):

- `teaching` додає `nextMeeting` — найближче **видиме мені** засідання (`applyVisibility`, як `GET /meetings/my`) з `date > now`, порядок `date, id`: `{ id, title, date, duration, meetingUrl }` або `null`; `departmentName` — назва кафедри викладача (`teachers.department_id`, не та, яку він очолює; `null` — без кафедри), `isHeadOfDepartment` — чи є він завідувачем (будь-якої кафедри), `completed: { month, year }` — проведені заняття, кожне `{ lessons, minutes }`.
- `studying` додає `groupName`, `studyYear` (рядок довідника як є) групи студента, `isGroupMonitor` (`students.is_group_monitor`), `completed: { month, year }` — пройдені заняття, кожне `{ lessons }`.
- **Проведене / пройдене** — заняття ролі (той самий `applyScope`), що вже закінчилось: `date + duration ≤ now` (той самий момент сервера, що й для `nextLesson`); без дати не враховуються. Період — поточний календарний місяць / рік у `tz` (`[1-ше число 00:00, 1-ше наступного місяця 00:00)`, `[1 січня 00:00, 1 січня наступного року 00:00)`), заняття відноситься до періоду за `date`. Семестр тут не використовується. `minutes` — сума `duration` (реальні хвилини), `lessons` / `minutes` — числа.

Правила:

- **Видимість занять не враховується**: загальні лічильники — агрегати без деталей; персональні — мої заняття, які я й так бачу. `nextMeeting` — лише через видимість засідань.
- **Ролі рахуються окремо**: заняття, де я і викладач, і студент, потрапляє в обидві. Участь лише як завідувач кафедри (`department`) не рахується.
- Межі тижня, доби, місяця й року рахуються в застосунку (dayjs, від календарних днів у `tz`, тож перехід на літній час не зсуває північ); інтервали напіввідкриті `[from, to)` і йдуть у SQL моментами часу, `tz` у Postgres не передається.
- Модель розширюється сумісно; клієнт ігнорує невідомі поля.

## Помилки API

Будь-яка помилка — `{ status: false, statusCode, code, message, params?, errors? }` (`AllExceptionsFilter`, моделі — `src/shared/models/api-error.model.ts`).

- `code` — значення `ErrorCode` (`src/shared/models/error-code.enum.ts`), kebab-case. **Текст для користувача складає фронт за кодом** (i18n); `message` — англійський fallback для невідомого коду й логів, завжди рядок.
- `params` — підстановки для перекладу (`{ count, max }` у `export-too-many-lessons`).
- `errors[]` — `{ field, code, message, params? }`: помилки валідації й бізнес-помилки, що стосуються поля. `field` — шлях у DTO через крапку, елементи масиву — індексом (`lesson.teacherIds`, `dates.2`). Перевірки, спільні для кількох ендпоінтів (вчителі й кафедри заняття), дають шлях відносно об'єкта заняття (`teacherIds`), навіть коли в DTO він вкладений (`lesson.teacherIds`).
- **Валідація** (`validationExceptionFactory`) → 400 `validation-failed`, по одній помилці на поле. Коди: значення немає → `required`; `isEmail` → `invalid-email`; `isSafeHttpsUrl` → `invalid-url`; `maxLength` / `minLength` → `too-long` / `too-short` (`max` / `min`; `MinLength(1)` → `required`); `isUuid` → `invalid-id`; `isDate`, `isDateString`, `isWithinYears` → `invalid-date`; `isPeriodEnd` → `invalid-period` (`maxDays`); `min` / `max` → `too-small` / `too-large`; `arrayMinSize` / `arrayMaxSize` → `too-few` / `too-many`; `arrayUnique` → `duplicates`; `isEnum`, `isIn` → `invalid-option`; решта → `invalid-value`.
- **Бізнес-помилки** — `AppException` і підкласи (`AppBadRequestException`, `AppForbiddenException`, `AppNotFoundException`, `AppConflictException`), `field` — коли помилку можна показати біля поля. «Вже існує» — 409.
- **Без коду** (`HttpException` Nest, throttler, 401 стратегій JWT) — код за статусом: `bad-request`, `unauthorized`, `forbidden`, `not-found`, `conflict`, `too-many-requests`, `service-unavailable`.
- **Страховка БД**: `EntityNotFoundError` → 404 `not-found`; порушення unique / FK → 409 `conflict`; невалідний UUID / значення в запиті → 400 `bad-request`. Інше → 500 `internal-error` з `message: 'Internal server error'`; деталі винятку — лише в лог.

| Код | Статус | `field` |
|---|---|---|
| `invalid-credentials` | 400 | — (свідомо без поля) |
| `current-password-incorrect` | 400 | `currentPassword` |
| `email-taken` | 409 | `email` |
| `reset-token-invalid` | 400 | — |
| `feature-disabled` | 403 | — (`params.feature`) |
| `user-not-found` | 404 | — |
| `user-rank-forbidden`, `role-rank-forbidden` | 403 | — |
| `role-name-taken`, `department-name-taken` | 409 | `name` |
| `teacher-profile-exists`, `student-profile-exists` | 409 | — |
| `department-head-not-member` | 400 | `teacherId` |
| `department-has-disciplines` | 409 | — (`params.count` — кількість дисциплін кафедри) |
| `teachers-not-found` | 400 | `teacherIds` |
| `departments-not-found` | 400 | `departmentIds` · `departmentId` (`POST /admin/disciplines`) |
| `lesson-not-found` | 404 | — (зокрема невидиме заняття, і як ціль зв'язку матеріалу) |
| `lesson-edit-forbidden`, `teachers-only` | 403 | — |
| `lesson-author-not-teacher`, `lesson-teacher-required` | 400 | `teacherIds` |
| `lesson-departments-forbidden` | 403 | `departmentIds` |
| `own-department-only` | 403 | `departmentId` |
| `lesson-group-forbidden`, `lesson-group-manage-forbidden`, `lesson-group-lessons-forbidden` | 403 | — |
| `lessons-not-found` | 400 | `lessonIds` |
| `lessons-not-taught` | 403 | `lessonIds` |
| `lesson-not-in-group`, `recurrence-invalid` | 400 | — |
| `lesson-type-not-found` | 404 (ендпоінти `/lesson-types/:id`) · 400 (посилання із заняття) | 400 — `lessonTypeId` |
| `lesson-type-name-taken` | 409 | `name` |
| `lesson-type-in-use` | 409 | — (`params.count` — кількість занять) |
| `discipline-not-found` | 404 (ендпоінти `/disciplines/:id`, `/admin/disciplines/:id`; ціль зв'язку матеріалу — і дисципліна без права на неї) · 400 (посилання із заняття) | 400 — `disciplineId` |
| `discipline-name-taken` | 409 | `name` (у межах кафедри) |
| `discipline-forbidden` | 403 | — (ендпоінти `/disciplines*`) · `disciplineId` (заняття) |
| `material-not-found` | 404 | — (зокрема невидимий матеріал) |
| `material-edit-forbidden` | 403 | — |
| `materials-limit-reached` | 409 | — (`params.max` — на автора) |
| `material-link-forbidden` | 403 | — |
| `material-link-not-found` | 404 | — |
| `material-links-limit-reached` | 409 | — (`params.max` — на ціль) |
| `meeting-not-found` | 404 | — (зокрема невидиме засідання) |
| `meeting-create-forbidden`, `meeting-edit-forbidden` | 403 | — |
| `meeting-participants-required` | 400 | `teacherIds` |
| `materials-not-found` | 400 | `materialIds` (неіснуючий або невидимий матеріал) |
| `semester-not-found` | 404 (ендпоінти семестрів) · 400 (посилання із заняття) | 400 — `semesterId` |
| `semester-overlap` | 409 | `dateFrom` (`POST` / `PUT /:id`; у `periods` — без поля); `params: { name, dateFrom, dateTo }` (без `params`, якщо спрацював constraint БД) |
| `export-not-available`, `export-head-only` | 403 | — |
| `export-in-progress` | 429 | — |
| `exports-busy`, `export-timeout` | 503 | — |
| `export-too-many-lessons` | 400 | — (`params.count`, `params.max`) |

Новий код — значення в `ErrorCode` тут і на фронті (`src/interfaces/shared/error-code.ts`) + переклад `errors.codes.<code>` в обох мовах фронту.

## Карта ендпоінтів

Усі шляхи з префіксом `/api`. 🔓 — без токена, 🔑 — лише токен, інакше — перелічені дозволи (`admin` проходить завжди). Зміни users і roles додатково перевіряються ієрархією ролей.

**auth** — `POST login` 🔓 · `POST register` 🔓 (feature flag) · `POST refresh` (refresh-токен) · `POST logout` (refresh-токен) · `GET/PUT me` 🔑 · `PUT me/password` 🔑 · `POST reset-password` 🔓 (30 / 15 хв на IP)

**users** — `GET /`, `GET /:id` (read/manage_users) · `POST /`, `PUT /:id`, `PUT /:id/password`, `POST /:id/password-reset-token`, `POST|PUT|DELETE /:id/teacher`, `POST|PUT|DELETE /:id/student` (manage_users). `PUT` профілю = upsert. Фільтри списку: `search`, `roleIds[]`, `profiles[]` (`teacher` | `student` | `none`).

**roles** — CRUD `/roles` (manage_roles)

**departments** — `GET /`, `GET /:id` (read/manage_departments) · `POST`, `PUT /:id`, `PUT /:id/head`, `PUT /:id/teachers`, `DELETE /:id` (manage_departments; є дисципліни — 409 `department-has-disciplines`)

**lesson-types** — `GET /` (`page`, `pageSize` ≤ 100, `search`; рядок з `lessonsCount`; за `name, id`), `GET /:id` (read/manage_lesson_types) · `POST /`, `PUT /:id` (→ `boolean`), `DELETE /:id` (→ видалений; зайнятий — 409 `lesson-type-in-use`) (manage_lesson_types)

**disciplines** (домен викладачів, 🔑 + [правила](#дисципліни)) — `GET /` (дисципліни моєї кафедри; `page`, `pageSize` ≤ 100, дефолт 20, `search`; за `name, id`), `GET usable` (`{ id, name, departmentId, departmentName }[]`), `GET my` (мої дисципліни з `materialsCount`, без вимоги завідування), `GET /:id/materials` (пов'язані матеріали, див. [Навчальні матеріали](#навчальні-матеріали)), `GET /:id`, `POST /` (`{ name, teacherIds? }`, кафедра — моя), `PUT /:id` (перейменувати → item), `PUT /:id/teachers` (повний склад → item), `DELETE /:id` (→ видалена)

**admin/disciplines** — `GET /`, `GET /:id` (read/manage_disciplines) · `POST /`, `PUT /:id`, `PUT /:id/teachers`, `DELETE /:id` (manage_disciplines). Ті самі відповіді, `canEdit = true`. `GET /` + фільтр `departmentIds[]` (≤ 100), за `name, departmentName, id`; `POST /` body `{ name, departmentId, teacherIds? }` (`departmentId` обов'язковий); `PUT /:id` — лише `{ name }`

**materials** (домен викладачів, 🔑 + [правила](#навчальні-матеріали)) — `GET /` (`scope`, `search`, `disciplineIds[]`, `unlinked`, `notLinkedToType` + `notLinkedToId`, `page`, `pageSize` → `{ items, meta }`), `GET /:id`, `POST /` (`{ title, url, description?, link? }` → 201 item), `PUT /:id` (повна заміна → item), `DELETE /:id` (→ видалений), `POST /:id/links` (`{ type, targetId }` → item), `DELETE /:id/links/:type/:targetId` (→ item)

**admin/materials** — `GET /` (+ `authorIds[]`, `departmentIds[]`, `withoutAuthor`), `GET /:id` (read/manage_materials) · `POST /`, `PUT /:id`, `DELETE /:id`, `POST /:id/links`, `DELETE /:id/links/:type/:targetId` (manage_materials). Ті самі body й відповіді; автор `null`, без ліміту на автора

**meetings** (домен викладачів, 🔑 + [правила](#засідання)) — `GET my` (`from`, `to` ≤ 62 дні → `MeetingListItem[]`), `GET created` (`page`, `pageSize` ≤ 100, дефолт 20, `search`, `dateFrom`, `dateTo` → `{ items, meta }`), `GET /:id`, `GET /:id/materials` (пов'язані матеріали), `POST /` (лише завідувач → 201 item), `PUT /:id` (повна заміна → item), `DELETE /:id` (→ видалене)

**admin/meetings** — `GET /` (+ `departmentIds[]`), `GET /:id` (read/manage_meetings) · `POST /`, `PUT /:id`, `DELETE /:id` (manage_meetings). Ті самі body й відповіді; автор `null`

**student-groups** — `GET` (read/manage_groups) · `POST/PUT/DELETE` (manage_groups)

**group-tags** — `GET /`, `GET /:id` (read/manage_groups) · `POST`, `PUT /:id`, `DELETE /:id`, `GET|PUT|POST /:id/groups`, `DELETE /:id/groups/:groupId` (manage_groups)

**semesters** — `GET /`, `GET current`, `GET /:id` 🔑 · `POST preview`, `POST /`, `PUT periods`, `PUT /:id`, `DELETE /:id` (admin). `POST` / `PUT /:id` → `{ semester, attachedCount }`, `DELETE` → `{ semester, detachedCount }`. Див. [Семестри](#семестри)

**lessons** (домен викладачів) — `GET list`, `GET list/:id` 🔓/🔑 (з урахуванням видимості; фільтри й пагінація — див. [Фільтри списків занять](#фільтри-списків-занять)) · `GET my` 🔑 (`scope`, ті самі фільтри) · `POST /`, `PATCH /:id`, `DELETE /:id` 🔑 (вирішують правила `LessonAccessService`) · `GET /:lessonId/materials` 🔑 (пов'язані й видимі мені матеріали, див. [Навчальні матеріали](#навчальні-матеріали))

**lessons/exports** — `POST /` 🔑 лише завідувач кафедри → файл xlsx (потік) занять його кафедри. Див. [Експорт занять в Excel](#експорт-занять-в-excel)

**lessons-groups** (домен викладачів) — усе 🔑: `GET list`, `GET my`, `GET usable`, `GET usable/list`, `GET list/:id`, `POST /:groupId/lessons`, `POST /`, `POST with-lessons`, `POST generate-series`, `PUT /:id`, `DELETE /:id`, `PUT /:groupId/lessons/:lessonId`, `PUT /:groupId/lessons`, `POST /:groupId/lessons/remove`

**admin/lessons** — `GET /`, `GET /:id` (read/manage_lessons) · `POST /`, `PATCH /:id`, `DELETE /:id`, `POST delete` (manage_lessons)

**admin/lessons/exports** — `POST /` (read/manage_lessons) → файл xlsx (потік) усіх занять. Див. [Експорт занять в Excel](#експорт-занять-в-excel)

**admin/lessons-groups** — `GET /`, `GET /:id` (read/manage_lessons) · `POST /`, `POST with-lessons`, `POST /:groupId/lessons`, `POST generate-series`, `PUT /:id`, `DELETE /:id` (`?withLessons`), `PUT /:groupId/lessons/:lessonId`, `PUT /:groupId/lessons`, `POST /:groupId/lessons/remove` (manage_lessons)

**stats** — `GET overview` 🔑 (`tz`) → лічильники карток Overview, профіль ролей, проведені заняття за місяць / рік, найближче засідання. Див. [Статистика Overview](#статистика-overview)

**health** 🔓 — `GET /` (процес живий) · `GET ready` (є з'єднання з БД; інакше 500). Для Docker HEALTHCHECK і deploy-скрипта

**dictionaries** (`{ id, name }[]`) — `permissions`, `roles` (read/manage_roles) · `group-tags`, `group`, `semesters` (`{ id, name, dateFrom, dateTo }` за `dateFrom`), `lesson-groups`, `teachers` (`{ id, name, departmentId }`), `departments`, `lesson-types`, `disciplines` (`{ id, name, departmentId, departmentName }`, за назвою, потім кафедрою) 🔑 (фільтри занять для всіх)
