export const EXPORT_LOCALES = ['uk', 'en',] as const;

export type TExportLocale = typeof EXPORT_LOCALES[number];
