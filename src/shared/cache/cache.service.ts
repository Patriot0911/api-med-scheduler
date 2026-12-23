export abstract class CacheService {
  abstract get<T>(key: string): Promise<T | undefined>;

  abstract set<T>(key: string, value: T, ttlMs?: number): Promise<void>;

  abstract delete(...keys: string[]): Promise<void>;

  abstract deleteByPrefix(prefix: string): Promise<void>;

  async getOrSet<T>(key: string, factory: () => Promise<T>, ttlMs?: number): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== undefined) {
      return cached;
    }
    const value = await factory();
    if (value !== undefined) {
      await this.set(key, value, ttlMs);
    }
    return value;
  }

  protected serialize<T>(value: T): string {
    return JSON.stringify(value);
  }

  protected deserialize<T>(raw: string): T {
    return JSON.parse(raw) as T;
  }
}
