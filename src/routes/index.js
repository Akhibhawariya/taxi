'use strict';

const express = require('express');

const rideRoutes = require('./rideRoutes');
const driverRoutes = require('./driverRoutes');
const tripRoutes = require('./tripRoutes');
const paymentRoutes = require('./paymentRoutes');

const router = express.Router();

router.use('/rides', rideRoutes);
router.use('/drivers', driverRoutes);
router.use('/trips', tripRoutes);
router.use('/payments', paymentRoutes);

module.exports = router;
