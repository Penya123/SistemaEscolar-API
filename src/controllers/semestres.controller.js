const service = require('../services/semestres.service');
const { send, success, created } = require('../utils/response');
const { toId, optId, reqInt, optString, ensureBody } = require('../utils/validate');

const datos = (req) => {
  const b = ensureBody(req);
  return {
    id_carrera: reqInt(b, 'id_carrera'),
    numero_semestre: reqInt(b, 'numero_semestre', 1, 12),
    nombre_semestre: optString(b, 'nombre_semestre', 50),
  };
};

exports.listar = async (req, res) => send(res, await service.listar(optId(req.query.id_carrera, 'id_carrera')));

exports.porCarrera = async (req, res) => send(res, await service.listar(toId(req.params.idCarrera, 'idCarrera')));

exports.obtener = async (req, res) => send(res, await service.obtener(toId(req.params.id)));

exports.crear = async (req, res) => {
  const id = await service.crear(datos(req));
  created(res, 'Semestre creado correctamente', { id });
};

exports.generar = async (req, res) => {
  const b = ensureBody(req);
  const data = await service.generar(reqInt(b, 'id_carrera'), reqInt(b, 'cantidad_semestres', 1, 12));
  created(res, `Se generaron ${data.insertados} semestre(s) correctamente`, data);
};

exports.actualizar = async (req, res) => {
  await service.actualizar(toId(req.params.id), datos(req));
  success(res, 'Semestre actualizado correctamente');
};

exports.eliminar = async (req, res) => {
  await service.eliminar(toId(req.params.id));
  success(res, 'Semestre eliminado correctamente');
};
