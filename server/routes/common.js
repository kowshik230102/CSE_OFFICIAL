'use strict';
const express = require('express');
const { ah, forbidden } = require('../core/errors');
const { requirePerm, can } = require('../core/permissions');
const files = require('../core/files');
const settings = require('../core/settings');

const Router = () => express.Router({ mergeParams: true });

/** Multer single-file upload with the size limit taken from settings (or a fixed one). */
const upload = (maxMB) => (req, res, next) => files.uploader({ maxMB: maxMB || settings.get('uploads').maxSizeMB })(req, res, next);

/** Allow only listed roles. */
const roles = (...list) => (req, _res, next) => (req.user && list.includes(req.user.role) ? next() : next(forbidden()));

const bool = v => v === true || v === 'true' || v === '1' || v === 1 || v === 'on';

module.exports = { Router, ah, requirePerm, can, upload, roles, bool };
