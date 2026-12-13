'use strict';
const { route } = require('../utils/router');
const { changeOwnPassword } = require('../models/user');
const authController = require('../controllers/authController');

route('POST', '/api/auth/login', authController.login);
route('POST', '/api/auth/otp', authController.verifyOtp);
route('POST', '/api/auth/logout', authController.logout);
route('GET', '/api/auth/me', authController.getMe);

route('POST', '/api/auth/handoff-token', authController.createHandoffToken, true);
route('POST', '/api/auth/handoff', authController.handoff);

route('POST', '/api/auth/password', changeOwnPassword, true);
route('POST', '/api/auth/ping', authController.ping, true);

route('POST', '/api/admin/password', changeOwnPassword, true);

route('POST', '/api/sale/password', changeOwnPassword, true);
