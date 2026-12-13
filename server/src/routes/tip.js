'use strict';
const { route } = require('../utils/router');
const tipController = require('../controllers/tipController');

route('GET', '/api/admin/tips', tipController.getTips, true);
route('POST', '/api/admin/tips', tipController.createTip, true);
route('PUT', '/api/admin/tips/:id', tipController.updateTip, true);
route('DELETE', '/api/admin/tips/:id', tipController.deleteTip, true);
route('GET', '/api/sale/tips', tipController.getPublishedTips, true);
