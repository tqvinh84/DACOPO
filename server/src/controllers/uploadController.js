'use strict';
const crypto = require('node:crypto');
const { readBody } = require('../utils/http');
const { saveImage } = require('../services/storageService');

const uploadImage = async ({ req }) => {
  const b = await readBody(req, 18e6);
  const base = Date.now().toString(36) + '-' + crypto.randomBytes(5).toString('hex');
  const f = saveImage(b.data, base);
  const t = b.thumb ? saveImage(b.thumb, base + '_t') : f;
  return { f, t, url: '/uploads/' + f, thumb: '/uploads/' + t };
};

module.exports = { uploadImage };
