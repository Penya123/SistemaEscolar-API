const router = require('express').Router();
const { asyncHandler: h } = require('../utils/errors');
const c = require('../controllers/estadisticas.controller');

router.get('/grupo', h(c.grupo));

module.exports = router;
