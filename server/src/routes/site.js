'use strict';
const { route } = require('../utils/router');
const siteController = require('../controllers/siteController');

route('GET', '/api/site', siteController.getSite);
route('GET', '/api/listings', siteController.getListings);
route('GET', '/api/listings/:key', siteController.getListing);

route('GET', '/api/map', siteController.getMapPoints);
