'use strict';
const { route } = require('../utils/router');
const leadController = require('../controllers/leadController');

route('POST', '/api/leads', leadController.createLead);

route('GET', '/api/admin/leads', leadController.getLeads, true);
route('PATCH', '/api/admin/leads/:id', leadController.updateLead, true);
route('DELETE', '/api/admin/leads/:id', leadController.deleteLead, true);

route('GET', '/api/admin/export-leads.csv', leadController.exportLeadsCsv, true);
