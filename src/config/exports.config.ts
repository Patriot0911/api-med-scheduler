import { registerAs } from '@nestjs/config';

const readPositiveInt = (name: string, fallback: number): number => {
  const raw = process.env[name]?.trim();
  if (!raw) {
    return fallback;
  }
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) === 0) {
    throw new Error(`${name}="${raw}" is not valid: use a positive integer`);
  }
  return Number(raw);
};

export default registerAs('exports', () => ({
  maxLessons: readPositiveInt('EXPORTS_MAX_LESSONS', 20000),
  maxConcurrent: readPositiveInt('EXPORTS_MAX_CONCURRENT', 2),
}));
