'use strict';

const routes = [];
const route = (method, pattern, handler, auth = false) =>
  routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), handler, auth });

module.exports = { routes, route };
