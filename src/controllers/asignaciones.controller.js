const service = require('../services/asignaciones.service');
const { send, success, created } = require('../utils/response');
const { badRequest } = require('../utils/errors');
const { toId, optId, reqInt, ensureBody } = require('../utils/validate');

exports.listar = async (req, res) => {
  send(res, await service.listar({
    id_maestro: optId(req.query.id_maestro, 'id_maestro'),
    id_grupo: optId(req.query.id_grupo, 'id_grupo'),
    id_carrera: optId(req.query.id_carrera, 'id_carrera'),
  }));
};

exports.obtener = async (req, res) => send(res, await service.obtener(toId(req.params.id)));

exports.crear = async (req, res) => {
  const b = ensureBody(req);
  const id = await service.crear({
    id_maestro: reqInt(b, 'id_maestro'),
    id_materia: reqInt(b, 'id_materia'),
    id_grupo: reqInt(b, 'id_grupo'),
    id_horario: reqInt(b, 'id_horario'),
  });
  created(res, 'Asignación creada correctamente', { id });
};

exports.actualizar = async (req, res) => {
  const b = ensureBody(req);
  const cambios = {};
  for (const campo of ['id_maestro', 'id_materia', 'id_grupo', 'id_horario']) {
    if (b[campo] !== undefined) cambios[campo] = reqInt(b, campo);
  }
  if (Object.keys(cambios).length === 0) throw badRequest('No se recibió ningún campo para actualizar');
  await service.actualizar(toId(req.params.id), cambios);
  success(res, 'Asignación actualizada correctamente');
};

exports.eliminar = async (req, res) => {
  await service.eliminar(toId(req.params.id), req.query.forzar === 'true');
  success(res, 'Asignación eliminada correctamente');
};
