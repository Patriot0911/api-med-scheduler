import { registerAs } from '@nestjs/config';

export const DEFAULT_SCHEDULE_TZ = 'Europe/Kyiv';

const readTimeZone = (): string => {
  const raw = process.env.SCHEDULE_TZ?.trim();
  if (!raw) {
    return DEFAULT_SCHEDULE_TZ;
  }
  // Shared by dayjs/Intl and PostgreSQL AT TIME ZONE: only names both read the same way (POSIX offsets like UTC+3 flip sign in Postgres)
  if (raw !== 'UTC' && !Intl.supportedValuesOf('timeZone').includes(raw)) {
    throw new Error(`SCHEDULE_TZ="${raw}" is not valid: use UTC or an IANA time zone name, e.g. Europe/Kyiv`);
  }
  return raw;
};

export default registerAs('schedule', () => ({
  tz: readTimeZone(),
}));
