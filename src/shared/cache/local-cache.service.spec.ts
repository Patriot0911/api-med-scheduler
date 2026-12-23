import { LocalCacheService } from './local-cache.service';

describe('LocalCacheService', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns a copy, not the stored reference', async () => {
    const cache = new LocalCacheService({ maxEntries: 10, });
    const value = { items: [1,], };
    await cache.set('k', value);
    value.items.push(2);

    expect(await cache.get('k')).toEqual({ items: [1,], });
  });

  it('expires entries after ttl', async () => {
    jest.useFakeTimers();
    const cache = new LocalCacheService({ maxEntries: 10, });
    await cache.set('k', 1, 1000);

    jest.advanceTimersByTime(999);
    expect(await cache.get('k')).toBe(1);
    jest.advanceTimersByTime(1);
    expect(await cache.get('k')).toBeUndefined();
  });

  it('evicts the least recently used entry on overflow', async () => {
    const cache = new LocalCacheService({ maxEntries: 2, });
    await cache.set('a', 1);
    await cache.set('b', 2);
    await cache.get('a');
    await cache.set('c', 3);

    expect(await cache.get('a')).toBe(1);
    expect(await cache.get('b')).toBeUndefined();
    expect(await cache.get('c')).toBe(3);
  });

  it('deletes by prefix', async () => {
    const cache = new LocalCacheService({ maxEntries: 10, });
    await cache.set('stats:1', 1);
    await cache.set('stats:2', 2);
    await cache.set('lessons:1', 3);
    await cache.deleteByPrefix('stats:');

    expect(await cache.get('stats:1')).toBeUndefined();
    expect(await cache.get('stats:2')).toBeUndefined();
    expect(await cache.get('lessons:1')).toBe(3);
  });

  it('deletes several keys at once', async () => {
    const cache = new LocalCacheService({ maxEntries: 10, });
    await cache.set('a', 1);
    await cache.set('b', 2);
    await cache.set('c', 3);
    await cache.delete('a', 'b');

    expect(await cache.get('a')).toBeUndefined();
    expect(await cache.get('b')).toBeUndefined();
    expect(await cache.get('c')).toBe(3);
  });

  it('getOrSet calls the factory only on a miss', async () => {
    const cache = new LocalCacheService({ maxEntries: 10, });
    const factory = jest.fn().mockResolvedValue('v');

    expect(await cache.getOrSet('k', factory)).toBe('v');
    expect(await cache.getOrSet('k', factory)).toBe('v');
    expect(factory).toHaveBeenCalledTimes(1);
  });
});
