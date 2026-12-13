'use strict';
const { route } = require('../utils/router');
const listingController = require('../controllers/listingController');

route('GET', '/api/admin/listings', listingController.getListings, true);
route('GET', '/api/admin/listings/:id', listingController.getListingById, true);
route('POST', '/api/admin/listings', listingController.createListing, true);
route('PUT', '/api/admin/listings/:id', listingController.updateListing, true);
route('PATCH', '/api/admin/listings/:id', listingController.patchListing, true);
route('POST', '/api/admin/listings/:id/duplicate', listingController.duplicateListing, true);
route('DELETE', '/api/admin/listings/:id', listingController.deleteListing, true);

route('POST', '/api/admin/import', listingController.importListings, true);
