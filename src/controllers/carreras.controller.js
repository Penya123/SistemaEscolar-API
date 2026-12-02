const service = require('../services/carreras.service');
const { send, success, created } = require('../utils/response');
const { toId, reqString, ensureBody } = require('../utils/validate');

const datos = (req) => {
  const b = ensureBody(req);
  return { nombre_carrera: reqString(b, 'nombre_carrera', 100), codigo_carrera: reqString(b, 'codigo_carrera', 10).toUpperCase() };
};

exports.listar = async (req, res) => send(res, await service.listar());

exports.obtener = async (req, res) => send(res, await service.obtener(toId(req.params.id)));

exports.crear = async (req, res) => {
  const id = await service.crear(datos(req));
  created(res, 'Carrera creada correctamente', { id });
};

exports.actualizar = async (req, res) => {
  await service.actualizar(toId(req.params.id), datos(req));
  success(res, 'Carrera actualizada correctamente');
};

exports.eliminar = async (req, res) => {
  await service.eliminar(toId(req.params.id));
  success(res, 'Carrera eliminada correctamente');
};
