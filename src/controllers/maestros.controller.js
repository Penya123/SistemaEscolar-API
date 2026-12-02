const service = require('../services/maestros.service');
const { send, success, created } = require('../utils/response');
const { toId, reqString, optString, optBool, ensureBody } = require('../utils/validate');
const { badRequest } = require('../utils/errors');

function contrasena(b, requerida) {
  const c = b.contrasena;
  if (c === undefined || c === null || c === '') {
    if (requerida) throw badRequest('El campo contrasena es requerido');
    return null;
  }
  if (typeof c !== 'string' || c.length < 6 || c.length > 72) throw badRequest('La contrasena debe tener entre 6 y 72 caracteres');
  return c;
}

const datos = (req, { requerirContrasena }) => {
  const b = ensureBody(req);
  return {
    nombre_completo: reqString(b, 'nombre_completo', 150),
    apellido_paterno: optString(b, 'apellido_paterno', 50),
    apellido_materno: optString(b, 'apellido_materno', 50),
    nombre_usuario: reqString(b, 'nombre_usuario', 50),
    contrasena: contrasena(b, requerirContrasena),
    activo: b.activo === undefined ? undefined : optBool(b.activo),
  };
};

exports.listar = async (req, res) => send(res, await service.listar());

exports.obtener = async (req, res) => send(res, await service.obtener(toId(req.params.id)));

exports.obtenerCompleto = async (req, res) => send(res, await service.obtenerCompleto(toId(req.params.id)));

exports.crear = async (req, res) => {
  const id = await service.crear(datos(req, { requerirContrasena: true }));
  created(res, 'Maestro registrado correctamente', { id });
};

exports.actualizar = async (req, res) => {
  await service.actualizar(toId(req.params.id), datos(req, { requerirContrasena: false }));
  success(res, 'Maestro actualizado correctamente');
};

exports.eliminar = async (req, res) => {
  await service.eliminar(toId(req.params.id));
  success(res, 'Maestro eliminado correctamente');
};
