'use strict';

const express = require('express');

const rideRoutes    = require('./rideRoutes');
const driverRoutes  = require('./driverRoutes');
const tripRoutes    = require('./tripRoutes');
const paymentRoutes = require('./paymentRoutes');
const surgeRoutes   = require('./surgeRoutes');

const router = express.Router();

router.use('/rides',    rideRoutes);
router.use('/drivers',  driverRoutes);
router.use('/trips',    tripRoutes);
router.use('/payments', paymentRoutes);
router.use('/surge',    surgeRoutes);

module.exports = router;
