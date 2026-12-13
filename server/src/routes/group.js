'use strict';
const { route } = require('../utils/router');
const groupController = require('../controllers/groupController');

route('GET', '/api/admin/groups', groupController.getGroups, true);
route('POST', '/api/admin/groups', groupController.createGroup, true);
route('PUT', '/api/admin/groups/:id', groupController.updateGroup, true);
route('DELETE', '/api/admin/groups/:id', groupController.deleteGroup, true);
route('GET', '/api/admin/sale-activity', groupController.getSaleActivity, true);
