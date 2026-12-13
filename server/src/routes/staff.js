'use strict';
const { route } = require('../utils/router');
const staffController = require('../controllers/staffController');

route('GET', '/api/admin/staff', staffController.getStaff, true);

route('POST', '/api/admin/staff', staffController.createStaff, true);
route('PUT', '/api/admin/staff/:id', staffController.updateStaff, true);
route('POST', '/api/admin/staff/:id/revoke', staffController.revokeSessions, true);
route('GET', '/api/admin/staff/:id/history', staffController.getHistory, true);
route('DELETE', '/api/admin/staff/:id', staffController.deleteStaff, true);
