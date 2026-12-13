'use strict';
const { route } = require('../utils/router');
const uploadController = require('../controllers/uploadController');

route('POST', '/api/admin/upload', uploadController.uploadImage, true);
