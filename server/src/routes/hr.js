'use strict';
const { route } = require('../utils/router');
const hrController = require('../controllers/hrController');

route('GET', '/api/admin/hr', hrController.getEmployees, true);
route('POST', '/api/admin/hr', hrController.createEmployee, true);
route('PUT', '/api/admin/hr/:id', hrController.updateEmployee, true);
route('DELETE', '/api/admin/hr/:id', hrController.deleteEmployee, true);
route('GET', '/api/admin/hr/:id/detail', hrController.getEmployeeDetail, true);
route('GET', '/api/admin/hr/timesheet.csv', hrController.exportTimesheet, true);
