const router = require('express').Router();
const { asyncHandler: h } = require('../utils/errors');
const c = require('../controllers/asignaciones.controller');

router.get('/', h(c.listar));
router.get('/:id', h(c.obtener));
router.post('/', h(c.crear));
router.put('/:id', h(c.actualizar));
router.delete('/:id', h(c.eliminar));

module.exports = router;
