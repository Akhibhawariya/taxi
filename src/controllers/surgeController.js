'use strict';

const surgeService = require('../services/surgeService');
const { ok } = require('../utils/response');

async function getSurge(req, res) {
  const context = await surgeService.getSurgeContext(req.params.region);
  return ok(res, context);
}

module.exports = { getSurge };
