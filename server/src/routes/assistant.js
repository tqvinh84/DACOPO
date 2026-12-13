'use strict';
const { route } = require('../utils/router');
const assistantController = require('../controllers/assistantController');

route('GET', '/api/admin/assistant/status', assistantController.getStatus, true);
route('POST', '/api/admin/assistant/parse', assistantController.parseRooms, true);
route('POST', '/api/admin/assistant/commit', assistantController.commitRooms, true);
