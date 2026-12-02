const router = require('express').Router();
const { asyncHandler: h } = require('../utils/errors');
const { requireRole } = require('../middlewares/auth');
const c = require('../controllers/maestros.controller');

router.get('/', h(c.listar));
router.get('/:id/completo', requireRole('admin'), h(c.obtenerCompleto)); // expone la contraseña guardada: solo admin
router.get('/:id', h(c.obtener));
router.post('/', h(c.crear));
router.put('/:id', h(c.actualizar));
router.delete('/:id', h(c.eliminar));

module.exports = router;
