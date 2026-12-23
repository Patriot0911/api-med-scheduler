import { EventEmitter } from 'events';
import { Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { RedisCacheService } from './redis-cache.service';

class FakeRedis extends EventEmitter {
  get = jest.fn<Promise<string | null>, [string]>();
  set = jest.fn<Promise<'OK'>, unknown[]>().mockResolvedValue('OK');
  unlink = jest.fn<Promise<number>, string[]>().mockResolvedValue(1);
  quit = jest.fn<Promise<'OK'>, []>().mockResolvedValue('OK');
  disconnect = jest.fn();
}

const setup = () => {
  const client = new FakeRedis();
  const cache = new RedisCacheService(client as unknown as Redis, { keyPrefix: 'p:', });
  const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
  return { client, cache, warn, log, };
};

describe('RedisCacheService graceful degradation', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('treats a failed read as a miss and getOrSet falls back to the factory', async () => {
    const { client, cache, } = setup();
    client.get.mockRejectedValue(new Error('ECONNREFUSED'));
    client.set.mockRejectedValue(new Error('ECONNREFUSED'));

    expect(await cache.get('k')).toBeUndefined();
    expect(await cache.getOrSet('k', () => Promise.resolve('fresh'))).toBe('fresh');
  });

  it('swallows failed writes and deletes', async () => {
    const { client, cache, } = setup();
    client.set.mockRejectedValue(new Error('down'));
    client.unlink.mockRejectedValue(new Error('down'));

    await expect(cache.set('k', 1)).resolves.toBeUndefined();
    await expect(cache.delete('k')).resolves.toBeUndefined();
  });

  it('propagates factory errors', async () => {
    const { client, cache, } = setup();
    client.get.mockResolvedValue(null);

    await expect(cache.getOrSet('k', () => Promise.reject(new Error('db')))).rejects.toThrow('db');
  });

  it('logs only the transitions, not every failure', async () => {
    const { client, cache, warn, log, } = setup();
    client.get.mockRejectedValue(new Error('down'));
    client.emit('error', new Error('down'));
    await cache.get('a');
    await cache.get('b');
    client.emit('error', new Error('down'));

    expect(warn).toHaveBeenCalledTimes(1);

    client.get.mockResolvedValue(null);
    await cache.get('c');
    client.emit('ready');

    expect(log).toHaveBeenCalledTimes(1);
  });

  it('treats a corrupt value as a miss without marking Redis unavailable', async () => {
    const { client, cache, warn, } = setup();
    client.get.mockResolvedValue('{not json');

    expect(await cache.get('k')).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });

  it('still disconnects when quit fails', async () => {
    const { client, cache, } = setup();
    client.quit.mockRejectedValue(new Error('closed'));
    await cache.onModuleDestroy();

    expect(client.disconnect).toHaveBeenCalled();
  });
});
