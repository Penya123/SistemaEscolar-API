const router = require('express').Router();
const { asyncHandler: h } = require('../utils/errors');
const c = require('../controllers/semestres.controller');

// Las rutas fijas (/carrera/:id, /generar) van antes que /:id
router.get('/', h(c.listar));
router.get('/carrera/:idCarrera', h(c.porCarrera));
router.post('/generar', h(c.generar));
router.get('/:id', h(c.obtener));
router.post('/', h(c.crear));
router.put('/:id', h(c.actualizar));
router.delete('/:id', h(c.eliminar));

module.exports = router;
