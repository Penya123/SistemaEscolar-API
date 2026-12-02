const router = require('express').Router();
const { asyncHandler: h } = require('../utils/errors');
const c = require('../controllers/horarios.controller');

router.get('/', h(c.listar));
router.get('/disponibles', h(c.disponibles)); // antes de /:id
router.get('/:id', h(c.obtener));

module.exports = router;
