const service = require('../services/usuarios.service');
const { send, success, created } = require('../utils/response');
const { toId, reqString, oneOf, ensureBody } = require('../utils/validate');
const { badRequest } = require('../utils/errors');

const TIPOS = ['admin', 'prefecto'];

function datos(req, { requerirContrasena }) {
  const b = ensureBody(req);
  let contrasena = null;
  if (b.contrasena !== undefined && b.contrasena !== null && b.contrasena !== '') {
    if (typeof b.contrasena !== 'string' || b.contrasena.length < 6 || b.contrasena.length > 72) {
      throw badRequest('La contrasena debe tener entre 6 y 72 caracteres');
    }
    contrasena = b.contrasena;
  } else if (requerirContrasena) {
    throw badRequest('El campo contrasena es requerido');
  }
  return {
    nombreCompleto: reqString(b, 'nombreCompleto', 150),
    nombreUsuario: reqString(b, 'nombreUsuario', 50),
    contrasena,
    tipoUsuario: oneOf(b.tipoUsuario, TIPOS, 'tipoUsuario'),
  };
}

exports.listar = async (req, res) => send(res, await service.listar());

exports.obtener = async (req, res) => send(res, await service.obtener(toId(req.params.id)));

exports.crear = async (req, res) => {
  const id = await service.crear(datos(req, { requerirContrasena: true }));
  created(res, 'Usuario creado correctamente', { id });
};

exports.actualizar = async (req, res) => {
  await service.actualizar(toId(req.params.id), datos(req, { requerirContrasena: false }), req.session.user.id);
  success(res, 'Usuario actualizado correctamente');
};

exports.eliminar = async (req, res) => {
  const data = await service.eliminar(toId(req.params.id), req.session.user.id);
  success(res, `Usuario ${data.usuario_eliminado.nombre} eliminado correctamente`, data);
};
