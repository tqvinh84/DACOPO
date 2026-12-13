'use strict';
const { route } = require('../utils/router');
const boardController = require('../controllers/boardController');

route('GET', '/api/admin/hero-board', boardController.getHeroBoard, true);
route('PUT', '/api/admin/hero-board', boardController.updateHeroBoard, true);
