# База даних

PostgreSQL 16, схема керується міграціями TypeORM (`src/database/migrations/`, raw SQL). Усі первинні ключі — `uuid`. Бізнес-правила поверх схеми — у [domain.md](domain.md).

Імена колонок у діаграмі — як у БД: частина старих таблиць має camelCase (`fullName`, `rolePriority`, `dateFrom`), нові — snake_case.

## ER-діаграма

```mermaid
erDiagram
    users {
        uuid id PK
        varchar email
        varchar fullName
        varchar password "argon2"
        text refreshToken "argon2, nullable"
        timestamptz createdAt
        timestamptz lastLoginAt "nullable"
    }
    roles {
        uuid id PK
        varchar name UK
        int rolePriority "0-256, Admin = 100"
        enum_array permissions "Permission[]"
    }
    user_roles {
        uuid userId PK, FK
        uuid roleId PK, FK
    }
    password_reset_tokens {
        uuid id PK
        uuid user_id FK
        varchar selector UK
        text validatorHash
        timestamptz expiresAt
        timestamptz usedAt "nullable"
        timestamptz createdAt
    }
    teachers {
        uuid id PK
        uuid user_id FK, UK
        uuid department_id FK "nullable"
    }
    students {
        uuid id PK
        uuid user_id FK, UK
        uuid student_group_id FK "nullable"
        boolean is_group_monitor
    }
    departments {
        uuid id PK
        text name UK
        uuid head_teacher_id FK, UK "nullable"
    }
    student_groups {
        uuid id PK
        varchar name
        varchar studyYear
    }
    group_tags {
        uuid id PK
        varchar name
    }
    student_group_tags {
        uuid student_group_id PK, FK
        uuid group_tag_id PK, FK
    }
    semesters {
        uuid id PK
        varchar name
        date dateFrom
        date dateTo
    }
    lesson_types {
        uuid id PK
        text name UK
    }
    disciplines {
        uuid id PK
        text name "UNIQUE (department_id, name)"
        uuid department_id FK
        uuid created_by_teacher_id FK "nullable"
        timestamptz createdAt
    }
    discipline_teachers {
        uuid discipline_id PK, FK
        uuid teacher_id PK, FK
    }
    lessons_group {
        uuid id PK
        varchar name
        text note "nullable"
        uuid created_by_teacher_id FK "nullable"
        uuid department_id FK "nullable"
    }
    lessons {
        uuid id PK
        varchar name
        timestamptz date "nullable"
        int duration "хв, >= 5"
        text note "nullable"
        enum visibility "all | involved"
        uuid lesson_type_id FK
        uuid discipline_id FK "nullable"
        uuid semester_id FK "nullable"
        uuid lesson_group_id FK "nullable"
    }
    teacher_lesson {
        uuid id PK
        uuid lesson_id FK
        uuid teacher_id FK
    }
    student_group_lesson {
        uuid id PK
        uuid lesson_id FK
        uuid student_group_id FK
    }
    lesson_departments {
        uuid id PK
        uuid lesson_id FK
        uuid department_id FK
    }
    meetings {
        uuid id PK
        text title
        timestamptz date
        int duration "хв, 5-1440"
        text meeting_url "nullable"
        text notes "nullable"
        uuid created_by_teacher_id FK "nullable"
        timestamptz createdAt
        timestamptz updatedAt
    }
    meeting_departments {
        uuid meeting_id PK, FK
        uuid department_id PK, FK
    }
    meeting_teachers {
        uuid meeting_id PK, FK
        uuid teacher_id PK, FK
    }
    materials {
        uuid id PK
        text title
        text url "https"
        text description "nullable"
        uuid created_by_teacher_id FK "nullable"
        timestamptz createdAt
        timestamptz updatedAt
    }
    material_disciplines {
        uuid material_id PK, FK
        uuid discipline_id PK, FK
        timestamptz createdAt
    }
    material_lessons {
        uuid material_id PK, FK
        uuid lesson_id PK, FK
        timestamptz createdAt
    }
    meeting_materials {
        uuid meeting_id PK, FK
        uuid material_id PK, FK
        timestamptz createdAt
    }

    users ||--o{ user_roles : ""
    roles ||--o{ user_roles : ""
    users ||--o{ password_reset_tokens : ""
    users ||--o| teachers : "профіль викладача"
    users ||--o| students : "профіль студента"

    departments |o--o{ teachers : "склад кафедри"
    teachers |o--o| departments : "завідувач"
    student_groups |o--o{ students : ""
    student_groups ||--o{ student_group_tags : ""
    group_tags ||--o{ student_group_tags : ""

    departments ||--o{ disciplines : "власник"
    teachers |o--o{ disciplines : "автор"
    disciplines ||--o{ discipline_teachers : ""
    teachers ||--o{ discipline_teachers : ""

    lesson_types ||--o{ lessons : ""
    disciplines |o--o{ lessons : ""
    semesters |o--o{ lessons : ""
    lessons_group |o--o{ lessons : "серія"
    teachers |o--o{ lessons_group : "автор"
    departments |o--o{ lessons_group : ""

    lessons ||--o{ teacher_lesson : ""
    teachers ||--o{ teacher_lesson : ""
    lessons ||--o{ student_group_lesson : ""
    student_groups ||--o{ student_group_lesson : ""
    lessons ||--o{ lesson_departments : ""
    departments ||--o{ lesson_departments : ""

    teachers |o--o{ meetings : "автор"
    meetings ||--o{ meeting_departments : ""
    departments ||--o{ meeting_departments : ""
    meetings ||--o{ meeting_teachers : ""
    teachers ||--o{ meeting_teachers : ""

    teachers |o--o{ materials : "автор"
    materials ||--o{ material_disciplines : ""
    disciplines ||--o{ material_disciplines : ""
    materials ||--o{ material_lessons : ""
    lessons ||--o{ material_lessons : ""
    materials ||--o{ meeting_materials : ""
    meetings ||--o{ meeting_materials : ""
```

## Групи таблиць

| Група | Таблиці | Суть |
|---|---|---|
| Акаунти | `users`, `roles`, `user_roles`, `password_reset_tokens` | логін, ролі з дозволами й пріоритетом, токени скидання пароля |
| Профілі | `teachers`, `students` | 1:1 до `users`, обидва необов'язкові й можуть бути одночасно. Заняття, дисципліни, засідання посилаються на `teachers.id`, не на `users.id` |
| Організація | `departments`, `student_groups`, `group_tags`, `student_group_tags`, `semesters` | кафедри із завідувачем, академічні групи з тегами, навчальні періоди |
| Довідники занять | `lesson_types`, `disciplines`, `discipline_teachers` | тип заняття (обов'язковий), дисципліна кафедри і її склад викладачів |
| Розклад | `lessons`, `lessons_group`, `teacher_lesson`, `student_group_lesson`, `lesson_departments` | заняття, серії, учасники й кафедри заняття |
| Засідання | `meetings`, `meeting_departments`, `meeting_teachers` | засідання викладачів і їх учасники |
| Матеріали | `materials`, `material_disciplines`, `material_lessons`, `meeting_materials` | бібліотека викладача і зв'язки багато-до-багатьох |

## Зовнішні ключі й видалення

Правило `ON DELETE` вирішує, що відбувається з рядками, які посилаються на видалений.

| Колонка | Посилається на | `ON DELETE` | Наслідок |
|---|---|---|---|
| `user_roles.userId`, `user_roles.roleId` | `users`, `roles` | CASCADE | видалення користувача чи ролі прибирає призначення |
| `password_reset_tokens.user_id` | `users` | CASCADE | |
| `teachers.user_id`, `students.user_id` | `users` | CASCADE | профілі видаляються разом з користувачем |
| `teachers.department_id` | `departments` | SET NULL | викладач лишається без кафедри |
| `departments.head_teacher_id` | `teachers` | SET NULL | кафедра лишається без завідувача |
| `students.student_group_id` | `student_groups` | NO ACTION | |
| `student_group_tags.*` | `student_groups`, `group_tags` | CASCADE | |
| `disciplines.department_id` | `departments` | RESTRICT | кафедру з дисциплінами видалити не можна (409 `department-has-disciplines`) |
| `disciplines.created_by_teacher_id` | `teachers` | SET NULL | автор лише для показу |
| `discipline_teachers.*` | `disciplines`, `teachers` | CASCADE | |
| `lessons.lesson_type_id` | `lesson_types` | RESTRICT | тип, що використовується, видалити не можна (409 `lesson-type-in-use`) |
| `lessons.discipline_id` | `disciplines` | SET NULL | заняття лишається без дисципліни |
| `lessons.semester_id` | `semesters` | SET NULL | заняття лишається в розкладі без семестру |
| `lessons.lesson_group_id` | `lessons_group` | SET NULL | видалення групи не видаляє її заняття |
| `lessons_group.created_by_teacher_id`, `lessons_group.department_id` | `teachers`, `departments` | SET NULL | |
| `teacher_lesson.*`, `student_group_lesson.*`, `lesson_departments.*` | `lessons` і `teachers` / `student_groups` / `departments` | CASCADE | |
| `meetings.created_by_teacher_id`, `materials.created_by_teacher_id` | `teachers` | SET NULL | |
| `meeting_departments.*`, `meeting_teachers.*` | `meetings` і `departments` / `teachers` | CASCADE | |
| `material_disciplines.*`, `material_lessons.*`, `meeting_materials.*` | `materials` і ціль | CASCADE | видалення цілі прибирає лише зв'язок, матеріал лишається в бібліотеці |

## Обмеження поза FK

| Таблиця | Обмеження | Навіщо |
|---|---|---|
| `semesters` | `CHECK ("dateFrom" <= "dateTo")` | коректний період |
| `semesters` | `EXCLUDE USING gist (daterange("dateFrom", "dateTo", '[]') WITH &&)` — `semesters_no_overlap`, `DEFERRABLE INITIALLY IMMEDIATE` | періоди не перетинаються навіть за паралельних запитів; пакетна зміна меж відкладає перевірку до кінця транзакції |
| `disciplines` | `UNIQUE (department_id, name)` | назва унікальна в межах кафедри |
| `departments` | `UNIQUE (name)`, `UNIQUE (head_teacher_id)` | один викладач очолює щонайбільше одну кафедру |
| `teachers`, `students` | `UNIQUE (user_id)` | щонайбільше один профіль кожного типу на користувача |
| `roles` | `UNIQUE (name)` | |
| `lesson_types` | `UNIQUE (name)` | |
| `password_reset_tokens` | `UNIQUE (selector)` | пошук токена за selector, validator зберігається як хеш |

Ліміти кількості (матеріалів на автора, на дисципліну, на заняття, на засідання) перевіряє сервіс, а не БД. Перелік — у [domain.md](domain.md).

## Що сервіс робить поверх схеми

- `departments.head_teacher_id` має вказувати на викладача цієї ж кафедри. Перехід викладача на іншу кафедру знімає з нього завідування.
- Порушення unique / FK, що проскочило перевірки сервісу, фільтр помилок перетворює на `409 conflict`, а не 500.
- Записи в таблиці, що стоять за кешованими довідниками, скидають відповідний ключ кешу після коміту транзакції.

## Міграції

- Пишуться вручну в raw SQL з явними іменами обмежень (`PK_*`, `FK_<table>_<column>`) і повним `down()`.
- Зміна Postgres-enum — перестворенням типу, а не `ADD VALUE`.
- У dev міграції застосовуються на старті застосунку (`DB_MIGRATIONS_RUN=TRUE`), у production — окремим контейнером `migrate` перед стартом нового `api`. Схема має лишатися сумісною з попереднім образом (expand / contract), бо відкат образу не відкочує міграції.
