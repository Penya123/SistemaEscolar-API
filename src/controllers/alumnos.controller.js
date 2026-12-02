const service = require('../services/alumnos.service');
const { send, success, created } = require('../utils/response');
const { badRequest } = require('../utils/errors');
const { toId, optId, reqInt, reqString, optString, optBool, ensureBody } = require('../utils/validate');

const MAX_IMPORTACION = 2000;
const FOTO = /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/;

function foto(valor) {
  if (valor === undefined) return undefined;
  if (valor === null || valor === '') return null;
  if (typeof valor !== 'string' || !FOTO.test(valor)) {
    throw badRequest('foto_base64 debe ser una imagen en formato "data:image/jpeg;base64,..." (png, jpeg, gif o webp)');
  }
  return valor;
}

/** POST: campos obligatorios completos. */
function datosCrear(req) {
  const b = ensureBody(req);
  return {
    matricula: reqString(b, 'matricula', 20),
    nombre_alumno: reqString(b, 'nombre_alumno', 100),
    apellido_paterno: reqString(b, 'apellido_paterno', 50),
    apellido_materno: optString(b, 'apellido_materno', 50),
    id_carrera: optId(b.id_carrera, 'id_carrera'),
    id_semestre: optId(b.id_semestre, 'id_semestre'),
    id_grupo: reqInt(b, 'id_grupo'),
    foto_base64: foto(b.foto_base64) ?? null,
    activo: optBool(b.activo, true),
  };
}

/** PUT: solo se incluyen los campos que vienen en el body. */
function datosActualizar(req) {
  const b = ensureBody(req);
  const d = {};
  if (b.matricula !== undefined) d.matricula = reqString(b, 'matricula', 20);
  if (b.nombre_alumno !== undefined) d.nombre_alumno = reqString(b, 'nombre_alumno', 100);
  if (b.apellido_paterno !== undefined) d.apellido_paterno = reqString(b, 'apellido_paterno', 50);
  if (b.apellido_materno !== undefined) d.apellido_materno = optString(b, 'apellido_materno', 50);
  if (b.id_carrera !== undefined) d.id_carrera = reqInt(b, 'id_carrera');
  if (b.id_semestre !== undefined) d.id_semestre = reqInt(b, 'id_semestre');
  if (b.id_grupo !== undefined) d.id_grupo = reqInt(b, 'id_grupo');
  if (b.foto_base64 !== undefined) d.foto_base64 = foto(b.foto_base64);
  if (b.activo !== undefined) d.activo = optBool(b.activo);
  if (Object.keys(d).length === 0) throw badRequest('No se recibió ningún campo para actualizar');
  return d;
}

exports.listar = async (req, res) => send(res, await service.listar());

exports.porGrupo = async (req, res) => send(res, await service.porGrupo(toId(req.params.idGrupo, 'idGrupo')));

exports.porMatricula = async (req, res) => send(res, await service.porMatricula(req.params.matricula));

exports.obtener = async (req, res) => send(res, await service.obtener(toId(req.params.id)));

exports.crear = async (req, res) => {
  const id = await service.crear(datosCrear(req));
  created(res, 'Alumno registrado correctamente', { id });
};

exports.actualizar = async (req, res) => {
  await service.actualizar(toId(req.params.id), datosActualizar(req));
  success(res, 'Alumno actualizado correctamente');
};

exports.eliminar = async (req, res) => {
  await service.eliminar(toId(req.params.id), req.query.forzar === 'true');
  success(res, 'Alumno eliminado correctamente');
};

exports.importarCsv = async (req, res) => {
  const { alumnos } = ensureBody(req);
  if (!Array.isArray(alumnos) || alumnos.length === 0) throw badRequest('El campo alumnos debe ser un arreglo con al menos un alumno');
  if (alumnos.length > MAX_IMPORTACION) throw badRequest(`Máximo ${MAX_IMPORTACION} alumnos por importación`);

  const data = await service.importar(alumnos);
  created(res, `Importación completada. ${data.importados} alumnos importados correctamente, ${data.omitidos} omitidos`, data);
};
