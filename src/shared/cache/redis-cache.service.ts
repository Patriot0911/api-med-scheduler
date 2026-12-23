import { Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { CacheService } from './cache.service';

export interface IRedisCacheOptions {
  keyPrefix: string;
  defaultTtlMs?: number;
}

const SCAN_BATCH_SIZE = 500;

/**
 * Graceful degradation: a Redis failure never reaches the caller — reads become misses,
 * writes and deletes are skipped. Only the transitions (unavailable / recovered) are logged,
 * so an outage does not flood the log with one line per request.
 */
export class RedisCacheService extends CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisCacheService.name);
  private degraded = false;

  constructor(
    private readonly client: Redis,
    private readonly options: IRedisCacheOptions,
  ) {
    super();
    client.on('error', (error: Error) => this.markDegraded(error));
    client.on('ready', () => this.markRecovered());
  }

  async get<T>(key: string): Promise<T | undefined> {
    const raw = await this.safely(() => this.client.get(this.fullKey(key)), null);
    if (raw === null) {
      return undefined;
    }
    try {
      return this.deserialize<T>(raw);
    } catch {
      return undefined;
    }
  }

  async set<T>(key: string, value: T, ttlMs = this.options.defaultTtlMs): Promise<void> {
    const raw = this.serialize(value);
    await this.safely(async () => {
      if (ttlMs) {
        await this.client.set(this.fullKey(key), raw, 'PX', ttlMs);
      } else {
        await this.client.set(this.fullKey(key), raw);
      }
    }, undefined);
  }

  async delete(...keys: string[]): Promise<void> {
    if (!keys.length) {
      return;
    }
    await this.safely(async () => {
      await this.client.unlink(...keys.map((key) => this.fullKey(key)));
    }, undefined);
  }

  /** SCAN instead of KEYS: KEYS blocks Redis for the whole keyspace walk */
  async deleteByPrefix(prefix: string): Promise<void> {
    await this.safely(async () => {
      const stream = this.client.scanStream({
        match: `${this.escapePattern(this.fullKey(prefix))}*`,
        count: SCAN_BATCH_SIZE,
      });
      for await (const keys of stream as AsyncIterable<string[]>) {
        if (keys.length) {
          await this.client.unlink(...keys);
        }
      }
    }, undefined);
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }

  private async safely<R>(operation: () => Promise<R>, fallback: R): Promise<R> {
    try {
      const result = await operation();
      this.markRecovered();
      return result;
    } catch (error) {
      this.markDegraded(error);
      return fallback;
    }
  }

  private markDegraded(error: unknown): void {
    if (this.degraded) {
      return;
    }
    this.degraded = true;
    const message = error instanceof Error ? error.message : String(error);
    this.logger.warn(`Redis cache unavailable, serving without cache: ${message}`);
  }

  private markRecovered(): void {
    if (!this.degraded) {
      return;
    }
    this.degraded = false;
    this.logger.log('Redis cache recovered');
  }

  private fullKey(key: string): string {
    return `${this.options.keyPrefix}${key}`;
  }

  private escapePattern(value: string): string {
    return value.replace(/[*?[\]\\]/g, '\\$&');
  }
}
