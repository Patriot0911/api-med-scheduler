import { registerAs } from '@nestjs/config';

const readCorsOrigins = (): string[] | true => {
  const origins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (origins.length) {
    return origins;
  }
  if (process.env.APP_ENV === 'production') {
    throw new Error('CORS_ORIGINS must be set in production');
  }
  return true;
};

const readTrustProxy = (): number => {
  const raw = process.env.TRUST_PROXY?.trim();
  if (!raw) {
    return process.env.APP_ENV === 'production' ? 1 : 0;
  }
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
    throw new Error(`TRUST_PROXY="${raw}" is not valid: use the number of reverse proxy hops, an integer >= 0`);
  }
  return Number(raw);
};

export default registerAs('app', () => ({
  env: process.env.APP_ENV || 'development',
  port: Number(process.env.APP_PORT) || 3000,
  corsOrigins: readCorsOrigins(),
  trustProxy: readTrustProxy(),
}));
