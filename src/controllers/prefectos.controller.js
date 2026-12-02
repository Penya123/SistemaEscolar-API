const dashboardSvc = require('../services/prefectos/dashboard');
const gruposSvc = require('../services/prefectos/grupos');
const alumnosSvc = require('../services/prefectos/alumnos');
const maestrosSvc = require('../services/prefectos/maestros');
const { send, success, created } = require('../utils/response');
const { badRequest } = require('../utils/errors');
const { toId, optId, reqInt, optString, optDate, toInt, ensureBody } = require('../utils/validate');

const periodo = (valor, def) => toInt(valor, def, { min: 1, max: 365, nombre: 'periodo' });

// ---------- Dashboard y grupos ----------

exports.dashboard = async (req, res) => {
  send(res, await dashboardSvc.dashboard({
    fecha: optDate(req.query.fecha, 'fecha') || undefined,
    id_carrera: optId(req.query.id_carrera, 'id_carrera'),
  }));
};

exports.tendencia = async (req, res) => {
  send(res, await gruposSvc.tendencia({ dias: toInt(req.query.dias, 7, { min: 1, max: 365, nombre: 'dias' }) }));
};

exports.rankingGrupos = async (req, res) => {
  send(res, await gruposSvc.ranking({
    limite: toInt(req.query.limite, 5, { min: 1, max: 100, nombre: 'limite' }),
    periodo: periodo(req.query.periodo, 30),
  }));
};

exports.alertas = async (req, res) => send(res, await gruposSvc.alertas({}));

exports.gruposExcelentes = async (req, res) => send(res, await gruposSvc.excelentes(periodo(req.query.periodo, 30)));

exports.gruposCriticos = async (req, res) => send(res, await gruposSvc.criticos(periodo(req.query.periodo, 30)));

// ---------- Alumnos ----------

exports.alumnosProblematicos = async (req, res) => {
  const q = req.query;
  send(res, await alumnosSvc.problematicos({
    id_carrera: optId(q.id_carrera, 'id_carrera'),
    id_semestre: optId(q.id_semestre, 'id_semestre'),
    id_grupo: optId(q.id_grupo, 'id_grupo'),
    periodo: periodo(q.periodo, 7),
    minimo_faltas: toInt(q.minimo_faltas, 1, { min: 0, max: 1000, nombre: 'minimo_faltas' }),
  }));
};

exports.alumnoDetalle = async (req, res) => {
  send(res, await alumnosSvc.detalle(toId(req.params.id), periodo(req.query.periodo, 30)));
};

exports.registrarAtencion = async (req, res) => {
  const b = ensureBody(req);
  await alumnosSvc.registrarAtencion({
    id_alumno: reqInt(b, 'id_alumno'),
    notas: optString(b, 'notas', 5000),
    id_prefecto: req.session.user.id, // sale de la sesión, no del body
  });
  created(res, 'Atención registrada correctamente');
};

exports.verificarAtencion = async (req, res) => send(res, await alumnosSvc.verificarAtencion(toId(req.params.id)));

exports.alumnosAtendidos = async (req, res) => {
  send(res, await alumnosSvc.alumnosAtendidos(toInt(req.query.dias, 30, { min: 1, max: 365, nombre: 'dias' })));
};

exports.eliminarAtencion = async (req, res) => {
  await alumnosSvc.eliminarAtencion(toId(req.params.id));
  success(res, 'Atención eliminada correctamente');
};

// ---------- Maestros ----------

exports.maestrosControl = async (req, res) => {
  send(res, await maestrosSvc.control({
    fecha: optDate(req.query.fecha, 'fecha') || undefined,
    id_carrera: optId(req.query.id_carrera, 'id_carrera'),
  }));
};

exports.maestroDetalle = async (req, res) => {
  send(res, await maestrosSvc.detalle(toId(req.params.id), periodo(req.query.periodo, 30)));
};

exports.maestrosProblematicos = async (req, res) => {
  const umbral = toInt(req.query.umbral, 80, { min: 0, max: 100, nombre: 'umbral' });
  send(res, await maestrosSvc.problematicos({
    periodo: periodo(req.query.periodo, 30),
    umbral,
    id_carrera: optId(req.query.id_carrera, 'id_carrera'),
  }));
};

exports.maestrosHistorico = async (req, res) => {
  const q = req.query;
  const fechaDesde = optDate(q.fechaDesde, 'fechaDesde');
  const fechaHasta = optDate(q.fechaHasta, 'fechaHasta');
  if (fechaDesde && fechaHasta && fechaDesde > fechaHasta) throw badRequest('fechaDesde no puede ser posterior a fechaHasta');
  send(res, await maestrosSvc.historico({
    fechaDesde,
    fechaHasta,
    idMaestro: optId(q.idMaestro, 'idMaestro'),
    idCarrera: optId(q.idCarrera, 'idCarrera'),
    idSemestre: optId(q.idSemestre, 'idSemestre'),
    idGrupo: optId(q.idGrupo, 'idGrupo'),
  }));
};
