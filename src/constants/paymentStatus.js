'use strict';

const PAYMENT_STATUS = Object.freeze({
  PENDING: 'PENDING',
  SUCCESS: 'SUCCESS',
  FAILED: 'FAILED',
  REFUNDED: 'REFUNDED',
});

const PAYMENT_METHOD = Object.freeze({
  CASH: 'CASH',
  CARD: 'CARD',
  WALLET: 'WALLET',
  UPI: 'UPI',
});

module.exports = { PAYMENT_STATUS, PAYMENT_METHOD };
