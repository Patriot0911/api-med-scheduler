import { Global, Module } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import Redis from 'ioredis';
import cacheConfig from '../../config/cache.config';
import { CacheDriver } from './cache-driver.enum';
import { CacheService } from './cache.service';
import { LocalCacheService } from './local-cache.service';
import { RedisCacheService } from './redis-cache.service';

/** No offline queue: while disconnected a command fails at once and the cache degrades to a miss instead of holding the request */
const createRedisClient = (url: string, password?: string): Redis => new Redis(url, {
  password,
  connectTimeout: 5000,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
});

@Global()
@Module({
  providers: [
    {
      provide: CacheService,
      inject: [cacheConfig.KEY,],
      useFactory: (config: ConfigType<typeof cacheConfig>): CacheService => {
        if (config.driver === CacheDriver.Redis && config.redisUrl) {
          return new RedisCacheService(createRedisClient(config.redisUrl, config.redisPassword), {
            keyPrefix: config.keyPrefix,
            defaultTtlMs: config.defaultTtlMs,
          });
        }
        return new LocalCacheService({
          maxEntries: config.localMaxEntries,
          defaultTtlMs: config.defaultTtlMs,
        });
      },
    },
  ],
  exports: [CacheService,],
})
export class CacheModule {}
