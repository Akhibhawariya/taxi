'use strict';

const { ratioToMultiplier } = require('../../src/services/surgeService');

describe('ratioToMultiplier', () => {
  it('returns 1.0 when supply greatly exceeds demand (ratio < 0.5)', () => {
    expect(ratioToMultiplier(0)).toBe(1.0);
    expect(ratioToMultiplier(0.1)).toBe(1.0);
    expect(ratioToMultiplier(0.49)).toBe(1.0);
  });

  it('returns 1.2 at moderate demand (0.5 ≤ ratio < 1.0)', () => {
    expect(ratioToMultiplier(0.5)).toBe(1.2);
    expect(ratioToMultiplier(0.75)).toBe(1.2);
    expect(ratioToMultiplier(0.99)).toBe(1.2);
  });

  it('returns 1.5 at high demand (1.0 ≤ ratio < 2.0)', () => {
    expect(ratioToMultiplier(1.0)).toBe(1.5);
    expect(ratioToMultiplier(1.5)).toBe(1.5);
    expect(ratioToMultiplier(1.99)).toBe(1.5);
  });

  it('returns 2.0 at very high demand (2.0 ≤ ratio < 3.0)', () => {
    expect(ratioToMultiplier(2.0)).toBe(2.0);
    expect(ratioToMultiplier(2.5)).toBe(2.0);
    expect(ratioToMultiplier(2.99)).toBe(2.0);
  });

  it('returns 2.5 (surge cap) when demand severely outstrips supply (ratio ≥ 3.0)', () => {
    expect(ratioToMultiplier(3.0)).toBe(2.5);
    expect(ratioToMultiplier(10)).toBe(2.5);
    expect(ratioToMultiplier(100)).toBe(2.5);
  });

  it('always returns a value ≥ 1.0', () => {
    [0, 0.3, 1, 2, 5, 100].forEach((r) => {
      expect(ratioToMultiplier(r)).toBeGreaterThanOrEqual(1.0);
    });
  });

  it('returns the cap when demand is Infinity', () => {
    expect(ratioToMultiplier(Infinity)).toBe(2.5);
  });
});
