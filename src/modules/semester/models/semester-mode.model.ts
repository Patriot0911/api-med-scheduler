export const SEMESTER_MODES = ['none', 'fixed', 'by-date',] as const;

/** How lessons of a series get their semester: none, the one chosen for the series, or the one covering each date */
export type TSemesterMode = typeof SEMESTER_MODES[number];

export const DEFAULT_SEMESTER_MODE: TSemesterMode = 'fixed';
