import { registerAs } from '@nestjs/config';
import { CacheDriver } from '../shared/cache/cache-driver.enum';
import { parseDurationSeconds } from './duration';
import { readPositiveInt } from './positive-int';

const readDriver = (): CacheDriver => {
  const raw = process.env.CACHE_DRIVER?.trim().toLowerCase();
  if (!raw) {
    return CacheDriver.Local;
  }
  const drivers = Object.values(CacheDriver) as string[];
  if (!drivers.includes(raw)) {
    throw new Error(`CACHE_DRIVER="${raw}" is not valid: use ${drivers.join(' or ')}`);
  }
  return raw as CacheDriver;
};

const readRedisUrl = (driver: CacheDriver): string | null => {
  const url = process.env.REDIS_URL?.trim();
  if (driver !== CacheDriver.Redis) {
    return null;
  }
  if (!url) {
    throw new Error('REDIS_URL must be set when CACHE_DRIVER=redis');
  }
  if (!/^rediss?:\/\//.test(url)) {
    throw new Error('REDIS_URL is not valid: use redis://[:password@]host:port[/db] or rediss://');
  }
  return url;
};

export default registerAs('cache', () => {
  const driver = readDriver();
  return {
    driver,
    keyPrefix: process.env.CACHE_KEY_PREFIX?.trim() || 'med-scheduler:',
    defaultTtlMs: parseDurationSeconds('CACHE_DEFAULT_TTL', 300) * 1000,
    localMaxEntries: readPositiveInt('CACHE_LOCAL_MAX_ENTRIES', 10000),
    redisUrl: readRedisUrl(driver),
    redisPassword: process.env.REDIS_PASSWORD || undefined,
  };
});
