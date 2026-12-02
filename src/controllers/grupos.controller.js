const service = require('../services/grupos.service');
const { send, success, created } = require('../utils/response');
const { badRequest } = require('../utils/errors');
const { toId, optId, reqInt, reqString, optBool, oneOf, ensureBody } = require('../utils/validate');

// Valores permitidos por la BD (el PDF muestra "2026-A" y "Vespertino", que la BD no acepta).
const PERIODOS = ['Enero-Junio', 'Agosto-Enero'];
const TURNOS = ['Matutino'];

const datos = (req) => {
  const b = ensureBody(req);
  return {
    id_carrera: reqInt(b, 'id_carrera'),
    id_semestre: reqInt(b, 'id_semestre'),
    nombre_grupo: reqString(b, 'nombre_grupo', 10),
    turno: b.turno === undefined ? 'Matutino' : oneOf(b.turno, TURNOS, 'turno'),
    periodo: oneOf(b.periodo, PERIODOS, 'periodo'),
    anio: reqInt(b, 'anio', 1901, 2155),
    activo: optBool(b.activo, true),
  };
};

exports.listar = async (req, res) => {
  const id_carrera = optId(req.query.id_carrera, 'id_carrera');
  const id_semestre = optId(req.query.id_semestre, 'id_semestre');
  if (id_semestre && !id_carrera) throw badRequest('El filtro id_semestre requiere id_carrera');
  send(res, await service.listar({ id_carrera, id_semestre }));
};

exports.obtener = async (req, res) => send(res, await service.obtener(toId(req.params.id)));

exports.crear = async (req, res) => {
  const id = await service.crear(datos(req));
  created(res, 'Grupo creado correctamente', { id });
};

exports.actualizar = async (req, res) => {
  await service.actualizar(toId(req.params.id), datos(req));
  success(res, 'Grupo actualizado correctamente');
};

exports.eliminar = async (req, res) => {
  await service.eliminar(toId(req.params.id));
  success(res, 'Grupo eliminado correctamente');
};
