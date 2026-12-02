const service = require('../services/materias.service');
const { send, success, created } = require('../utils/response');
const { toId, optId, reqInt, reqString, oneOf, ensureBody } = require('../utils/validate');

// Valores permitidos por la columna tipo_materia de la BD (el PDF muestra "Obligatoria", que la BD no acepta).
const TIPOS = ['disciplinaria', 'profesional', 'tecnica'];

const datos = (req, { semestreRequerido }) => {
  const b = ensureBody(req);
  return {
    id_carrera: reqInt(b, 'id_carrera'),
    id_semestre: semestreRequerido ? reqInt(b, 'id_semestre') : optId(b.id_semestre, 'id_semestre'),
    nombre_materia: reqString(b, 'nombre_materia', 100),
    codigo_materia: reqString(b, 'codigo_materia', 10).toUpperCase(),
    tipo_materia: b.tipo_materia === undefined ? 'disciplinaria' : oneOf(b.tipo_materia, TIPOS, 'tipo_materia'),
  };
};

exports.listar = async (req, res) => send(res, await service.listar(optId(req.query.id_carrera, 'id_carrera')));

exports.obtener = async (req, res) => send(res, await service.obtener(toId(req.params.id)));

exports.crear = async (req, res) => {
  const id = await service.crear(datos(req, { semestreRequerido: true }));
  created(res, 'Materia registrada correctamente en el plan de estudios', { id });
};

exports.actualizar = async (req, res) => {
  await service.actualizar(toId(req.params.id), datos(req, { semestreRequerido: false }));
  success(res, 'Materia actualizada correctamente');
};

exports.eliminar = async (req, res) => {
  await service.eliminar(toId(req.params.id));
  success(res, 'Materia eliminada correctamente');
};
