'use strict';
const { route } = require('../utils/router');
const reviewController = require('../controllers/reviewController');

route('GET', '/api/reviews', reviewController.getPublicReviews);
route('POST', '/api/reviews', reviewController.createReview);

route('GET', '/api/admin/reviews', reviewController.getReviews, true);
route('PATCH', '/api/admin/reviews/:id', reviewController.updateReview, true);
route('DELETE', '/api/admin/reviews/:id', reviewController.deleteReview, true);
