'use strict';

// Mock the Redis singleton globally so tests don't attempt a real connection.
jest.mock('../src/config/redis', () => {
  const redisMock = {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue('OK'),
    geoadd: jest.fn().mockResolvedValue(1),
    georadius: jest.fn().mockResolvedValue([]),
    zrem: jest.fn().mockResolvedValue(1),
    on: jest.fn(),
  };
  return redisMock;
});
