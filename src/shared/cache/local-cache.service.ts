import { CacheService } from './cache.service';

interface ILocalCacheEntry {
  raw: string;
  expiresAt: number | null;
}

export interface ILocalCacheOptions {
  maxEntries: number;
  defaultTtlMs?: number;
}

/**
 * Values are stored serialized, so callers get the same copy semantics as with Redis
 * (no shared references, Date → string). Map insertion order serves as LRU order:
 * a read moves the key to the end, overflow evicts from the start.
 */
export class LocalCacheService extends CacheService {
  private readonly entries = new Map<string, ILocalCacheEntry>();

  constructor(private readonly options: ILocalCacheOptions) {
    super();
  }

  get<T>(key: string): Promise<T | undefined> {
    const entry = this.entries.get(key);
    if (!entry) {
      return Promise.resolve(undefined);
    }
    this.entries.delete(key);
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      return Promise.resolve(undefined);
    }
    this.entries.set(key, entry);
    return Promise.resolve(this.deserialize<T>(entry.raw));
  }

  set<T>(key: string, value: T, ttlMs = this.options.defaultTtlMs): Promise<void> {
    this.entries.delete(key);
    this.entries.set(key, {
      raw: this.serialize(value),
      expiresAt: ttlMs ? Date.now() + ttlMs : null,
    });
    while (this.entries.size > this.options.maxEntries) {
      const oldest = this.entries.keys().next().value as string;
      this.entries.delete(oldest);
    }
    return Promise.resolve();
  }

  delete(...keys: string[]): Promise<void> {
    for (const key of keys) {
      this.entries.delete(key);
    }
    return Promise.resolve();
  }

  deleteByPrefix(prefix: string): Promise<void> {
    for (const key of this.entries.keys()) {
      if (key.startsWith(prefix)) {
        this.entries.delete(key);
      }
    }
    return Promise.resolve();
  }
}
