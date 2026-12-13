'use strict';
const { route } = require('../utils/router');
const saleController = require('../controllers/saleController');

route('GET', '/api/sale/bootstrap', saleController.getBootstrap, true);
route('POST', '/api/sale/specs', saleController.getSpecs, true);
route('GET', '/api/sale/posts', saleController.getPosts, true);
route('POST', '/api/sale/posts', saleController.createPost, true);
route('PUT', '/api/sale/posts/:id', saleController.updatePost, true);
route('DELETE', '/api/sale/posts/:id', saleController.deletePost, true);
route('POST', '/api/sale/posts/:id/share', saleController.sharePost, true);
route('PATCH', '/api/sale/shares/:id', saleController.updateShare, true);

route('POST', '/api/sale/compose', saleController.composePost, true);
