const router = require('express').Router();
const { asyncHandler: h } = require('../utils/errors');
const c = require('../controllers/alumnos.controller');

// Las rutas fijas (/grupo/:id, /matricula/:m, /importar-csv) van antes que /:id
router.get('/', h(c.listar));
router.get('/grupo/:idGrupo', h(c.porGrupo));
router.get('/matricula/:matricula', h(c.porMatricula));
router.post('/importar-csv', h(c.importarCsv));
router.get('/:id', h(c.obtener));
router.post('/', h(c.crear));
router.put('/:id', h(c.actualizar));
router.delete('/:id', h(c.eliminar));

module.exports = router;
