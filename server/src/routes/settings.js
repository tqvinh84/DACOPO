'use strict';
const { route } = require('../utils/router');
const settingsController = require('../controllers/settingsController');

route('GET', '/api/admin/settings', settingsController.getSiteSettings, true);
route('PUT', '/api/admin/settings', settingsController.updateSiteSettings, true);

route('POST', '/api/admin/clear-samples', settingsController.clearSamples, true);
route('GET', '/api/admin/backup', settingsController.downloadBackup, true);
