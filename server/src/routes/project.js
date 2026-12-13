'use strict';
const { route } = require('../utils/router');
const projectController = require('../controllers/projectController');

route('POST', '/api/admin/projects/rename', projectController.renameProject, true);
route('GET', '/api/admin/projects', projectController.getProjects, true);
route('POST', '/api/admin/projects/save', projectController.saveProject, true);
route('POST', '/api/admin/projects/copy-images', projectController.copyProjectImages, true);
route('POST', '/api/admin/projects/delete', projectController.deleteProject, true);
route('POST', '/api/admin/projects/rooms', projectController.addProjectRooms, true);
route('POST', '/api/admin/projects/tier', projectController.setProjectTier, true);
