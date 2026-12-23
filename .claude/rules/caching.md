---
paths:
  - "src/modules/**/services/**"
  - "src/shared/cache/**"
---

# Caching

- Inject `CacheService` (global `CacheModule`, `src/shared/cache/`); never a concrete Local / Redis class. The driver is `CACHE_DRIVER`, see `config.md`.
- Keys only from `CACHE_KEYS` in `src/shared/cache/cache-keys.ts`, never inline strings. Changing the shape of a cached model → bump `CACHE_VERSION` there: Redis survives deploys.
- Cache only data that is the same for every caller (dictionaries). Never cache access decisions (`LessonAccessService.resolveActor`, authority, permissions) or per-user / filtered lists.
- Read through `cache.getOrSet(key, factory, ttl)`; dictionaries use `DICTIONARY_CACHE_TTL_MS`.
- **Every write** to data behind a cached key calls `cache.delete(...keys)` right after it succeeds; inside a transaction — after it commits (after `transaction()` returns), not inside the callback. Include keys reached through joins and FK actions: a department rename changes the disciplines dictionary (`departmentName`), deleting a department nulls `teachers.departmentId` (teachers dictionary), a user's `fullName` is the teacher dictionary's `name`.
- What is cached and what invalidates it:

| Key (`CACHE_KEYS.dictionaries.*`) | Endpoint | Invalidated by |
|---|---|---|
| `roles` | `GET /dictionaries/roles` | `RolesService` create / edit / delete |
| `groupTags` | `GET /dictionaries/group-tags` | `GroupTagsService` create / edit / delete |
| `studentGroups` | `GET /dictionaries/group` | `StudentGroupsService` create / edit / delete |
| `semesters` | `GET /dictionaries/semesters` | `SemestersService` create / edit / editPeriods / delete |
| `lessonGroups` | `GET /dictionaries/lesson-groups` | `LessonsGroupsService` create / createWithLessons / edit / delete |
| `teachers` | `GET /dictionaries/teachers` | teacher profile create / edit / delete, `UsersService.editUser` (name), `AuthService.editMe`, `DepartmentsService` setTeachers / delete |
| `departments` | `GET /dictionaries/departments` | `DepartmentsService` create / edit / delete |
| `lessonTypes` | `GET /dictionaries/lesson-types` | `LessonTypesService` create / edit / delete |
| `disciplines` | `GET /dictionaries/disciplines` (unrestricted only) | `DisciplinesService` create / rename / delete, `DepartmentsService.editDepartment` |

- Writes outside the API (`seed:run`, manual SQL) do not invalidate: the entry lives until its TTL, or clear it by hand (`redis-cli --scan --pattern 'med-scheduler:*' | xargs redis-cli unlink`).
