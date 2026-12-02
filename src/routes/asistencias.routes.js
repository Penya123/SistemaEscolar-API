const router = require('express').Router();
const { asyncHandler: h } = require('../utils/errors');
const { requireRole } = require('../middlewares/auth');
const c = require('../controllers/asistencias.controller');

router.get('/', h(c.listar));

// Portal de maestros: solo maestro (sus propias clases) o admin.
router.get('/lista-alumnos', requireRole('maestro', 'admin'), h(c.listaAlumnos));
router.post('/registrar', requireRole('maestro', 'admin'), h(c.registrar));

module.exports = router;
