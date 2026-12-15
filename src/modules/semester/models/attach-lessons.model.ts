export const ATTACH_LESSONS_MODES = ['all', 'selected',] as const;

export type TAttachLessonsMode = typeof ATTACH_LESSONS_MODES[number];

/** Lessons without a semester whose day is in the period; `selected` — only those of `lessonIds` */
export interface IAttachLessonsModel {
  mode: TAttachLessonsMode;
  lessonIds?: string[];
};
