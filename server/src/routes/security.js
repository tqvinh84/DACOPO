'use strict';
const { route } = require('../utils/router');
const securityController = require('../controllers/securityController');

route('GET', '/api/admin/security', securityController.getOverview, true);
route('PUT', '/api/admin/security/settings', securityController.updateSecuritySettings, true);
route('POST', '/api/admin/security/2fa/setup', securityController.setupTwoFactor, true);
route('POST', '/api/admin/security/2fa/enable', securityController.enableTwoFactor, true);
route('POST', '/api/admin/security/2fa/disable', securityController.disableTwoFactor, true);
route('POST', '/api/admin/security/2fa/backup', securityController.regenerateBackupCodes, true);
route('POST', '/api/admin/security/2fa/reset/:id', securityController.resetTwoFactor, true);
route('DELETE', '/api/admin/security/sessions/:sid', securityController.revokeSession, true);
route('POST', '/api/admin/security/sessions/revoke-all', securityController.revokeAllSessions, true);
route('POST', '/api/admin/security/bans', securityController.banAddress, true);
route('DELETE', '/api/admin/security/bans/:ip', securityController.unbanAddress, true);
