const router = require('express').Router();
const { requireAuth } = require('../middlewares/auth');

// Rutas públicas de autenticación: /api/login, /api/logout, /api/session
router.use('/', require('./auth.routes'));

// Opcional: AUTH_GLOBAL=true exige sesión en TODAS las rutas de abajo.
// (Por defecto solo se protege lo que indica el PDF + lo sensible; ver README.)
if (process.env.AUTH_GLOBAL === 'true') router.use(requireAuth);

router.use('/carreras', require('./carreras.routes'));
router.use('/semestres', require('./semestres.routes'));
router.use('/materias', require('./materias.routes'));
router.use('/plan-estudios', require('./planEstudios.routes'));
router.use('/grupos', require('./grupos.routes'));
router.use('/alumnos', require('./alumnos.routes'));
router.use('/maestros', require('./maestros.routes'));
router.use('/horarios', require('./horarios.routes'));
router.use('/asignaciones', require('./asignaciones.routes'));
router.use('/asistencias', require('./asistencias.routes'));
router.use('/estadisticas', require('./estadisticas.routes'));
router.use('/usuarios', require('./usuarios.routes'));
router.use('/prefectos', require('./prefectos.routes'));

module.exports = router;
