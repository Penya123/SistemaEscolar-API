const router = require('express').Router();
const { asyncHandler: h } = require('../utils/errors');
const { requireRole } = require('../middlewares/auth');
const c = require('../controllers/usuarios.controller');

// Crear admins/prefectos es una operación de privilegio: solo un admin con sesión.
router.use(requireRole('admin'));

router.get('/', h(c.listar));
router.get('/:id', h(c.obtener));
router.post('/', h(c.crear));
router.put('/:id', h(c.actualizar));
router.delete('/:id', h(c.eliminar));

module.exports = router;
