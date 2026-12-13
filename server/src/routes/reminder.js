'use strict';
const { route } = require('../utils/router');
const reminderController = require('../controllers/reminderController');

route('GET', '/api/admin/reminders', reminderController.getReminders, true);
route('PATCH', '/api/admin/reminders/:id', reminderController.updateReminder, true);
