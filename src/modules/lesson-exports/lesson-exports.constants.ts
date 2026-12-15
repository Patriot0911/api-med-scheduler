import { LessonExportColumn } from './models/lesson-export-column.enum';
import { TExportLocale } from './models/export-locale.model';

export const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const EXPORT_MAX_PERIOD_DAYS = 366;
export const EXPORT_BATCH_SIZE = 500;
export const EXPORT_GENERATION_DEADLINE_MS = 120 * 1000;

export const EXPORT_THROTTLER_NAME = 'lesson-exports';
export const EXPORT_THROTTLE_LIMIT = 10;
export const EXPORT_THROTTLE_TTL_MS = 60 * 1000;

export const EXPORT_DEFAULT_TZ = 'Europe/Kyiv';
export const EXPORT_DEFAULT_LOCALE: TExportLocale = 'uk';
export const EXPORT_DEFAULT_COLUMNS = Object.values(LessonExportColumn)
  .filter((column) => column !== LessonExportColumn.VISIBILITY);
