const router = require('express').Router();
const { asyncHandler: h } = require('../utils/errors');
const c = require('../controllers/planEstudios.controller');

router.get('/', h(c.listar));
router.get('/carrera/:idCarrera', h(c.porCarrera));
router.get('/materias/:idCarrera/:idSemestre', h(c.materiasDeSemestre));
router.get('/:id', h(c.obtener));
router.post('/', h(c.agregar));
router.delete('/:id', h(c.eliminar));

module.exports = router;
