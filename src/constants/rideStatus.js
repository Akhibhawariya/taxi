'use strict';

const RIDE_STATUS = Object.freeze({
  REQUESTED: 'REQUESTED',
  MATCHED: 'MATCHED',
  ACCEPTED: 'ACCEPTED',
  STARTED: 'STARTED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
});

// Allowed forward transitions for the ride state machine.
// Anything not here is rejected by the service layer.
const RIDE_TRANSITIONS = Object.freeze({
  REQUESTED: ['MATCHED', 'CANCELLED'],
  MATCHED: ['ACCEPTED', 'CANCELLED', 'REQUESTED'], // REQUESTED on driver decline
  ACCEPTED: ['STARTED', 'CANCELLED'],
  STARTED: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
});

function canTransition(from, to) {
  return (RIDE_TRANSITIONS[from] || []).includes(to);
}

module.exports = { RIDE_STATUS, RIDE_TRANSITIONS, canTransition };
