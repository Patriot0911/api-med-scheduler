import { OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { CacheService } from './cache.service';

export interface IRedisCacheOptions {
  keyPrefix: string;
  defaultTtlMs?: number;
}

const SCAN_BATCH_SIZE = 500;

export class RedisCacheService extends CacheService implements OnModuleDestroy {
  constructor(
    private readonly client: Redis,
    private readonly options: IRedisCacheOptions,
  ) {
    super();
  }

  async get<T>(key: string): Promise<T | undefined> {
    const raw = await this.client.get(this.fullKey(key));
    return raw === null ? undefined : this.deserialize<T>(raw);
  }

  async set<T>(key: string, value: T, ttlMs = this.options.defaultTtlMs): Promise<void> {
    const raw = this.serialize(value);
    if (ttlMs) {
      await this.client.set(this.fullKey(key), raw, 'PX', ttlMs);
    } else {
      await this.client.set(this.fullKey(key), raw);
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.unlink(this.fullKey(key));
  }

  /** SCAN instead of KEYS: KEYS blocks Redis for the whole keyspace walk */
  async deleteByPrefix(prefix: string): Promise<void> {
    const stream = this.client.scanStream({
      match: `${this.escapePattern(this.fullKey(prefix))}*`,
      count: SCAN_BATCH_SIZE,
    });
    for await (const keys of stream as AsyncIterable<string[]>) {
      if (keys.length) {
        await this.client.unlink(...keys);
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }

  private fullKey(key: string): string {
    return `${this.options.keyPrefix}${key}`;
  }

  private escapePattern(value: string): string {
    return value.replace(/[*?[\]\\]/g, '\\$&');
  }
}
