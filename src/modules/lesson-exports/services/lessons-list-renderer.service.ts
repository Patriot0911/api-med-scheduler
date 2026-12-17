import { Injectable } from '@nestjs/common';
import dayjs, { Dayjs } from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { stream } from 'exceljs';
import type { CellValue, Row } from 'exceljs';
import { once } from 'events';
import { Writable } from 'stream';
import { LessonVisibility } from 'src/modules/lesson/models/lesson-visibility.enum';
import { LessonExportColumn } from '../models/lesson-export-column.enum';
import { ILessonExportRowModel } from '../models/lesson-export-row.model';
import { TNormalizedLessonExportParams } from '../models/lesson-export-params.model';
import { TExportLocale } from '../models/export-locale.model';

dayjs.extend(utc);
dayjs.extend(timezone);

interface ILocaleTexts {
  sheet: string;
  total: (count: number) => string;
  columns: Record<LessonExportColumn, string>;
  visibility: Record<LessonVisibility, string>;
}

const TEXTS: Record<TExportLocale, ILocaleTexts> = {
  uk: {
    sheet: 'Заняття',
    total: (count) => `Разом: ${count}`,
    columns: {
      [LessonExportColumn.DATE]: 'Дата',
      [LessonExportColumn.START_TIME]: 'Початок',
      [LessonExportColumn.END_TIME]: 'Кінець',
      [LessonExportColumn.DURATION]: 'Тривалість',
      [LessonExportColumn.NAME]: 'Назва',
      [LessonExportColumn.LESSON_TYPE]: 'Тип',
      [LessonExportColumn.DISCIPLINE]: 'Дисципліна',
      [LessonExportColumn.LESSON_GROUP]: 'Група занять',
      [LessonExportColumn.TEACHERS]: 'Викладачі',
      [LessonExportColumn.STUDENT_GROUPS]: 'Студентські групи',
      [LessonExportColumn.DEPARTMENTS]: 'Кафедри',
      [LessonExportColumn.VISIBILITY]: 'Видимість',
      [LessonExportColumn.NOTE]: 'Нотатка',
    },
    visibility: {
      [LessonVisibility.ALL]: 'Усі',
      [LessonVisibility.INVOLVED]: 'Учасники',
    },
  },
  en: {
    sheet: 'Lessons',
    total: (count) => `Total: ${count}`,
    columns: {
      [LessonExportColumn.DATE]: 'Date',
      [LessonExportColumn.START_TIME]: 'Start',
      [LessonExportColumn.END_TIME]: 'End',
      [LessonExportColumn.DURATION]: 'Duration',
      [LessonExportColumn.NAME]: 'Name',
      [LessonExportColumn.LESSON_TYPE]: 'Type',
      [LessonExportColumn.DISCIPLINE]: 'Discipline',
      [LessonExportColumn.LESSON_GROUP]: 'Lesson group',
      [LessonExportColumn.TEACHERS]: 'Teachers',
      [LessonExportColumn.STUDENT_GROUPS]: 'Student groups',
      [LessonExportColumn.DEPARTMENTS]: 'Departments',
      [LessonExportColumn.VISIBILITY]: 'Visibility',
      [LessonExportColumn.NOTE]: 'Note',
    },
    visibility: {
      [LessonVisibility.ALL]: 'All',
      [LessonVisibility.INVOLVED]: 'Participants',
    },
  },
};

const COLUMN_WIDTHS: Record<LessonExportColumn, number> = {
  [LessonExportColumn.DATE]: 12,
  [LessonExportColumn.START_TIME]: 9,
  [LessonExportColumn.END_TIME]: 9,
  [LessonExportColumn.DURATION]: 11,
  [LessonExportColumn.NAME]: 40,
  [LessonExportColumn.LESSON_TYPE]: 20,
  [LessonExportColumn.DISCIPLINE]: 30,
  [LessonExportColumn.LESSON_GROUP]: 30,
  [LessonExportColumn.TEACHERS]: 40,
  [LessonExportColumn.STUDENT_GROUPS]: 30,
  [LessonExportColumn.DEPARTMENTS]: 30,
  [LessonExportColumn.VISIBILITY]: 12,
  [LessonExportColumn.NOTE]: 50,
};

const DATE_FORMAT = 'dd.mm.yyyy';
const TIME_FORMAT = 'hh:mm';
const DURATION_FORMAT = '[h]:mm';
const MINUTES_PER_DAY = 24 * 60;
// Excel's limit for one cell
const MAX_TEXT_LENGTH = 32767;
// characters XML 1.0 does not allow (tab, line feed and carriage return stay) and unpaired surrogates
// eslint-disable-next-line no-control-regex
const XML_INVALID_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

interface IRenderOptions {
  maxLessons: number;
  // aborted when the client goes away or the deadline passes
  signal: AbortSignal;
}

// exceljs does not type it: the archiver the workbook pipes into its output
interface IWorkbookZip {
  abort(): void;
  finalize(): Promise<void>;
  on(event: 'error', listener: () => void): void;
}
type TWorkbookWithZip = stream.xlsx.WorkbookWriter & { zip?: IWorkbookZip };

interface ICellContent {
  value: CellValue;
  numFmt?: string;
}

/**
 * The "list" file: a header, a row per lesson and a total. Rows are committed at once and the next batch
 * waits until the output drains, so memory does not grow with the number of lessons.
 * Text from the data is only ever written as a string cell.
 */
@Injectable()
export class LessonsListRendererService {
  /** Writes the file into `output` and returns how many lessons it holds; on failure the output is left to the caller */
  async render(
    output: Writable,
    batches: AsyncIterable<ILessonExportRowModel[]>,
    { columns, tz, locale, }: TNormalizedLessonExportParams,
    { maxLessons, signal, }: IRenderOptions,
  ): Promise<number> {
    const texts = TEXTS[locale];
    const workbook: TWorkbookWithZip = new stream.xlsx.WorkbookWriter({ stream: output, useStyles: true, useSharedStrings: false, });
    try {
      const worksheet = workbook.addWorksheet(texts.sheet, { views: [{ state: 'frozen', ySplit: 1, },], });
      worksheet.columns = columns.map((column) => ({ key: column, width: COLUMN_WIDTHS[column], }));
      worksheet.autoFilter = { from: { row: 1, column: 1, }, to: { row: 1, column: columns.length, }, };

      const header = worksheet.addRow(columns.map((column) => texts.columns[column]));
      header.font = { bold: true, };
      header.commit();

      let count = 0;
      let totalMinutes = 0;
      for await (const lessons of batches) {
        signal.throwIfAborted();
        count += lessons.length;
        if (count > maxLessons) {
          throw new Error(`More than ${maxLessons} lessons to export`);
        }
        for (const lesson of lessons) {
          totalMinutes += lesson.duration;
          const row = worksheet.addRow([]);
          columns.forEach((column, index) => this.setCell(row, index + 1, this.cellContent(column, lesson, tz, texts)));
          row.commit();
        }
        while (output.writableNeedDrain) {
          await once(output, 'drain', { signal, });
        }
      }

      this.writeTotal(worksheet.addRow([]), columns, texts.total(count), totalMinutes);
      worksheet.commit();
      // commit waits for the output to finish, which never happens if the client is gone
      await this.untilAborted(workbook.commit(), signal);
      return count;
    } catch (error) {
      if (workbook.zip) {
        this.abortZip(workbook.zip);
      }
      throw error;
    }
  }

  /**
   * An unfinished workbook commit keeps appending to and finalizing the aborted archive: its 'error' events
   * and the rejected finalize() promise, which exceljs ignores, would otherwise crash the process
   */
  private abortZip(zip: IWorkbookZip): void {
    zip.on('error', () => undefined);
    const finalize = zip.finalize.bind(zip) as () => Promise<void>;
    zip.finalize = () => {
      const finalized = finalize();
      finalized.catch(() => undefined);
      return finalized;
    };
    zip.abort();
  }

  private untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => reject(signal.reason instanceof Error ? signal.reason : new Error('Export aborted'));
      promise
        .then(resolve, reject)
        .finally(() => signal.removeEventListener('abort', onAbort));
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true, });
    });
  }

  private writeTotal(row: Row, columns: LessonExportColumn[], label: string, totalMinutes: number): void {
    const durationIndex = columns.indexOf(LessonExportColumn.DURATION);
    const labelIndex = durationIndex === 0 ? 1 : 0;
    this.setCell(row, labelIndex + 1, { value: label, });
    if (durationIndex >= 0) {
      this.setCell(row, durationIndex + 1, { value: totalMinutes / MINUTES_PER_DAY, numFmt: DURATION_FORMAT, });
    }
    row.font = { bold: true, };
    row.commit();
  }

  private setCell(row: Row, columnNumber: number, { value, numFmt, }: ICellContent): void {
    const cell = row.getCell(columnNumber);
    cell.value = value;
    if (numFmt) {
      cell.numFmt = numFmt;
    }
  }

  private cellContent(column: LessonExportColumn, lesson: ILessonExportRowModel, tz: string, texts: ILocaleTexts): ICellContent {
    switch (column) {
      case LessonExportColumn.DATE: {
        const start = this.localStart(lesson, tz);
        return { value: new Date(Date.UTC(start.year(), start.month(), start.date())), numFmt: DATE_FORMAT, };
      }
      case LessonExportColumn.START_TIME:
        return { value: this.timeOfDay(this.localStart(lesson, tz)), numFmt: TIME_FORMAT, };
      case LessonExportColumn.END_TIME:
        return { value: this.timeOfDay(this.localStart(lesson, tz).add(lesson.duration, 'minute')), numFmt: TIME_FORMAT, };
      case LessonExportColumn.DURATION:
        return { value: lesson.duration / MINUTES_PER_DAY, numFmt: DURATION_FORMAT, };
      case LessonExportColumn.NAME:
        return this.text(lesson.name);
      case LessonExportColumn.LESSON_TYPE:
        return this.text(lesson.lessonTypeName);
      case LessonExportColumn.DISCIPLINE:
        return this.text(lesson.disciplineName);
      case LessonExportColumn.LESSON_GROUP:
        return this.text(lesson.lessonGroupName);
      case LessonExportColumn.TEACHERS:
        return this.text(lesson.teacherNames.join(', '));
      case LessonExportColumn.STUDENT_GROUPS:
        return this.text(lesson.studentGroupNames.join(', '));
      case LessonExportColumn.DEPARTMENTS:
        return this.text(lesson.departmentNames.join(', '));
      case LessonExportColumn.VISIBILITY:
        return this.text(texts.visibility[lesson.visibility]);
      case LessonExportColumn.NOTE:
        return this.text(lesson.note);
    }
  }

  private localStart(lesson: ILessonExportRowModel, tz: string): Dayjs {
    return dayjs(lesson.date).tz(tz);
  }

  /** Fraction of a day, as Excel stores a time */
  private timeOfDay(moment: Dayjs): number {
    return (moment.hour() * 60 + moment.minute()) / MINUTES_PER_DAY;
  }

  /** A plain string cell: exceljs makes formulas only from { formula } objects, never from strings */
  private text(value: string | null): ICellContent {
    if (!value) {
      return { value: null, };
    }
    const clean = value.replace(XML_INVALID_CHARS, '');
    if (clean.length <= MAX_TEXT_LENGTH) {
      return { value: clean, };
    }
    const lastCode = clean.charCodeAt(MAX_TEXT_LENGTH - 1);
    const cutsPair = lastCode >= 0xD800 && lastCode <= 0xDBFF;
    return { value: clean.slice(0, cutsPair ? MAX_TEXT_LENGTH - 1 : MAX_TEXT_LENGTH), };
  }
}
