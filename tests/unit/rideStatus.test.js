'use strict';

const { canTransition, RIDE_STATUS, RIDE_TRANSITIONS } = require('../../src/constants/rideStatus');

describe('canTransition', () => {
  it('allows REQUESTED → MATCHED', () => {
    expect(canTransition(RIDE_STATUS.REQUESTED, RIDE_STATUS.MATCHED)).toBe(true);
  });

  it('allows REQUESTED → CANCELLED', () => {
    expect(canTransition(RIDE_STATUS.REQUESTED, RIDE_STATUS.CANCELLED)).toBe(true);
  });

  it('allows MATCHED → ACCEPTED', () => {
    expect(canTransition(RIDE_STATUS.MATCHED, RIDE_STATUS.ACCEPTED)).toBe(true);
  });

  it('allows MATCHED → CANCELLED', () => {
    expect(canTransition(RIDE_STATUS.MATCHED, RIDE_STATUS.CANCELLED)).toBe(true);
  });

  it('allows ACCEPTED → STARTED', () => {
    expect(canTransition(RIDE_STATUS.ACCEPTED, RIDE_STATUS.STARTED)).toBe(true);
  });

  it('allows STARTED → COMPLETED', () => {
    expect(canTransition(RIDE_STATUS.STARTED, RIDE_STATUS.COMPLETED)).toBe(true);
  });

  it('allows STARTED → CANCELLED', () => {
    expect(canTransition(RIDE_STATUS.STARTED, RIDE_STATUS.CANCELLED)).toBe(true);
  });

  it('blocks COMPLETED → CANCELLED (terminal state)', () => {
    expect(canTransition(RIDE_STATUS.COMPLETED, RIDE_STATUS.CANCELLED)).toBe(false);
  });

  it('blocks CANCELLED → any (terminal state)', () => {
    Object.values(RIDE_STATUS).forEach((target) => {
      expect(canTransition(RIDE_STATUS.CANCELLED, target)).toBe(false);
    });
  });

  it('blocks REQUESTED → COMPLETED (skipping states)', () => {
    expect(canTransition(RIDE_STATUS.REQUESTED, RIDE_STATUS.COMPLETED)).toBe(false);
  });

  it('blocks COMPLETED → STARTED (backwards transition)', () => {
    expect(canTransition(RIDE_STATUS.COMPLETED, RIDE_STATUS.STARTED)).toBe(false);
  });

  it('returns false for an unknown from-status', () => {
    expect(canTransition('UNKNOWN_STATUS', RIDE_STATUS.MATCHED)).toBe(false);
  });

  it('RIDE_TRANSITIONS covers all RIDE_STATUS keys', () => {
    Object.keys(RIDE_STATUS).forEach((status) => {
      expect(RIDE_TRANSITIONS).toHaveProperty(status);
    });
  });
});
