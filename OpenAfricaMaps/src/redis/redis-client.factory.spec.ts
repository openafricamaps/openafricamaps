import { EventEmitter } from 'events';
import type Redis from 'ioredis';
import { reconnectDelay, watchConnection } from './redis-client.factory';

describe('reconnectDelay', () => {
  it('waits longer each time, up to 5 seconds, and never gives up', () => {
    expect([1, 2, 3, 4, 10, 100_000].map(reconnectDelay)).toEqual([
      500, 1000, 1500, 2000, 5000, 5000,
    ]);
  });
});

describe('watchConnection', () => {
  function watch() {
    const client = new EventEmitter();
    const logger = { log: jest.fn(), warn: jest.fn() };
    const states: boolean[] = [];
    const expectClose = watchConnection(
      client as unknown as Redis,
      logger,
      (up) => states.push(up),
    );
    const fail = (message: string) => {
      client.emit('error', new Error(message));
      client.emit('close');
    };
    return { client, logger, states, fail, expectClose };
  }

  it('is connected once Redis is ready, not before', () => {
    const { client, states } = watch();
    client.emit('connect');
    expect(states).toEqual([]);
    client.emit('ready');
    expect(states).toEqual([true]);
  });

  it('logs an outage once, however many attempts fail', () => {
    const { logger, states, fail } = watch();
    for (let i = 0; i < 50; i++) fail('connect ECONNREFUSED');
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(states.at(-1)).toBe(false);
  });

  it('logs again when the reason changes, and after a recovery', () => {
    const { client, logger, states, fail } = watch();
    fail('connect ECONNREFUSED');
    fail('WRONGPASS');
    expect(logger.warn).toHaveBeenCalledTimes(2);
    client.emit('ready');
    client.emit('close');
    expect(logger.warn).toHaveBeenCalledTimes(3);
    expect(states).toEqual([false, false, true, false]);
  });

  it('does not log a connection closed on purpose', () => {
    const { client, logger, states, expectClose } = watch();
    client.emit('ready');
    expectClose();
    client.emit('close');
    expect(logger.warn).not.toHaveBeenCalled();
    expect(states).toEqual([true, false]);
  });
});
