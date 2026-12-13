'use strict';
const { route } = require('../utils/router');
const complaintController = require('../controllers/complaintController');

route('POST', '/api/complaints', complaintController.createComplaint);
route('GET', '/api/complaints/lookup', complaintController.lookupComplaint);
route('GET', '/api/admin/complaints', complaintController.getComplaints, true);
route('PATCH', '/api/admin/complaints/:id', complaintController.updateComplaint, true);
route('DELETE', '/api/admin/complaints/:id', complaintController.deleteComplaint, true);
