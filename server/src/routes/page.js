'use strict';
const { route } = require('../utils/router');
const pageController = require('../controllers/pageController');

route('GET', '/api/admin/pages', pageController.getPages, true);
route('PUT', '/api/admin/pages', pageController.updatePages, true);
