'use strict';

const { calculateFare, FARE } = require('../../src/services/tripService');

describe('calculateFare', () => {
  it('applies the base fare for a short trip with no surge', () => {
    const fare = calculateFare({ distanceKm: 0, durationSec: 0, tier: 'STANDARD', surgeMultiplier: 1.0 });
    expect(fare).toBe(FARE.base);
  });

  it('adds per-km and per-minute charges', () => {
    const fare = calculateFare({ distanceKm: 10, durationSec: 600, tier: 'STANDARD', surgeMultiplier: 1.0 });
    const expected = Math.round((FARE.base + 10 * FARE.perKm + 10 * FARE.perMin) * 100) / 100;
    expect(fare).toBe(expected);
  });

  it('applies the PREMIUM tier multiplier', () => {
    const standard = calculateFare({ distanceKm: 5, durationSec: 300, tier: 'STANDARD', surgeMultiplier: 1.0 });
    const premium  = calculateFare({ distanceKm: 5, durationSec: 300, tier: 'PREMIUM',  surgeMultiplier: 1.0 });
    expect(premium).toBeCloseTo(standard * FARE.tierMultiplier.PREMIUM, 1);
  });

  it('applies the XL tier multiplier', () => {
    const standard = calculateFare({ distanceKm: 5, durationSec: 300, tier: 'STANDARD', surgeMultiplier: 1.0 });
    const xl       = calculateFare({ distanceKm: 5, durationSec: 300, tier: 'XL',       surgeMultiplier: 1.0 });
    expect(xl).toBeCloseTo(standard * FARE.tierMultiplier.XL, 1);
  });

  it('stacks surge multiplier on top of tier multiplier', () => {
    const base     = calculateFare({ distanceKm: 5, durationSec: 300, tier: 'STANDARD', surgeMultiplier: 1.0 });
    const surged   = calculateFare({ distanceKm: 5, durationSec: 300, tier: 'STANDARD', surgeMultiplier: 2.0 });
    expect(surged).toBeCloseTo(base * 2, 1);
  });

  it('uses surge 1.0 by default when surgeMultiplier is omitted', () => {
    const explicit = calculateFare({ distanceKm: 5, durationSec: 300, tier: 'STANDARD', surgeMultiplier: 1.0 });
    const implicit = calculateFare({ distanceKm: 5, durationSec: 300, tier: 'STANDARD' });
    expect(implicit).toBe(explicit);
  });

  it('falls back to 1.0 tier multiplier for an unknown tier', () => {
    const standard = calculateFare({ distanceKm: 5, durationSec: 300, tier: 'STANDARD', surgeMultiplier: 1.0 });
    const unknown  = calculateFare({ distanceKm: 5, durationSec: 300, tier: 'UNKNOWN',  surgeMultiplier: 1.0 });
    expect(unknown).toBe(standard);
  });

  it('returns a non-negative value', () => {
    const fare = calculateFare({ distanceKm: 0, durationSec: 0, tier: 'STANDARD', surgeMultiplier: 1.0 });
    expect(fare).toBeGreaterThanOrEqual(0);
  });

  it('rounds to 2 decimal places', () => {
    const fare = calculateFare({ distanceKm: 3.333, durationSec: 127, tier: 'STANDARD', surgeMultiplier: 1.0 });
    expect(fare.toString()).toMatch(/^\d+(\.\d{1,2})?$/);
  });
});
