const router = require('express').Router();
const { asyncHandler: h } = require('../utils/errors');
const { requireRole } = require('../middlewares/auth');
const c = require('../controllers/prefectos.controller');

// Portal de prefectos: todos los endpoints exigen sesión de prefecto o admin.
router.use(requireRole('prefecto', 'admin'));

router.get('/dashboard', h(c.dashboard));
router.get('/tendencia', h(c.tendencia));
router.get('/ranking-grupos', h(c.rankingGrupos));
router.get('/alertas', h(c.alertas));
router.get('/grupos-excelentes', h(c.gruposExcelentes));
router.get('/grupos-criticos', h(c.gruposCriticos));

router.get('/alumnos-problematicos', h(c.alumnosProblematicos));
router.get('/alumno/:id', h(c.alumnoDetalle));
router.get('/alumnos-atendidos', h(c.alumnosAtendidos));
router.post('/atencion-alumno', h(c.registrarAtencion));
router.get('/atencion-alumno/:id', h(c.verificarAtencion));
router.delete('/atencion-alumno/:id', h(c.eliminarAtencion));

router.get('/maestros-control', h(c.maestrosControl));
router.get('/maestros-problematicos', h(c.maestrosProblematicos));
router.get('/maestros-historico', h(c.maestrosHistorico));
router.get('/maestro/:id', h(c.maestroDetalle));

module.exports = router;
