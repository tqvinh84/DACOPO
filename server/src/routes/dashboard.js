'use strict';
const { route } = require('../utils/router');
const dashboardController = require('../controllers/dashboardController');

route('GET', '/api/admin/stats', dashboardController.getStats, true);
