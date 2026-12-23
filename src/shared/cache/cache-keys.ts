/**
 * Redis outlives deploys: bump the version when the shape of any cached model changes,
 * otherwise a new release reads entries written by the old one.
 */
const CACHE_VERSION = 'v1';

const dictionaryKey = (name: string): string => `${CACHE_VERSION}:dictionaries:${name}`;

export const CACHE_KEYS = {
  dictionaries: {
    roles: dictionaryKey('roles'),
    groupTags: dictionaryKey('group-tags'),
    studentGroups: dictionaryKey('student-groups'),
    semesters: dictionaryKey('semesters'),
    lessonGroups: dictionaryKey('lesson-groups'),
    teachers: dictionaryKey('teachers'),
    departments: dictionaryKey('departments'),
    lessonTypes: dictionaryKey('lesson-types'),
    disciplines: dictionaryKey('disciplines'),
  },
} as const;

/** Upper bound of staleness when a write races a read that refills the cache with the old value */
export const DICTIONARY_CACHE_TTL_MS = 10 * 60 * 1000;
