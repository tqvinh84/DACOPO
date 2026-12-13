'use strict';
const { route } = require('../utils/router');
const postSampleController = require('../controllers/postSampleController');

route('GET', '/api/admin/post-samples', postSampleController.getSamples, true);
route('POST', '/api/admin/post-samples', postSampleController.createSample, true);
route('PUT', '/api/admin/post-samples/:id', postSampleController.updateSample, true);
route('DELETE', '/api/admin/post-samples/:id', postSampleController.deleteSample, true);
