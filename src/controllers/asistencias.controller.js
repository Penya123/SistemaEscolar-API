const service = require('../services/asistencias.service');
const { send, created } = require('../utils/response');
const { badRequest } = require('../utils/errors');
const { optId, reqInt, toId, toDate, optDate, oneOf, ensureBody } = require('../utils/validate');

const ESTADOS = ['asistencia', 'falta', 'justificante'];
const MAX_REGISTROS = 500;

exports.listar = async (req, res) => {
  send(res, await service.listar({
    id_grupo: optId(req.query.id_grupo, 'id_grupo'),
    id_asignacion: optId(req.query.id_asignacion, 'id_asignacion'),
    fecha: optDate(req.query.fecha, 'fecha'),
    id_alumno: optId(req.query.id_alumno, 'id_alumno'),
  }));
};

exports.listaAlumnos = async (req, res) => {
  if (!req.query.id_asignacion) throw badRequest('El parámetro id_asignacion es requerido');
  const id = toId(req.query.id_asignacion, 'id_asignacion');
  send(res, await service.listaAlumnos(id, optDate(req.query.fecha, 'fecha'), req.session.user));
};

exports.registrar = async (req, res) => {
  const b = ensureBody(req);
  const id_asignacion = reqInt(b, 'id_asignacion');
  const fecha = toDate(b.fecha, 'fecha');

  if (!Array.isArray(b.asistencias) || b.asistencias.length === 0) {
    throw badRequest('El campo asistencias debe ser un arreglo con al menos un registro');
  }
  if (b.asistencias.length > MAX_REGISTROS) throw badRequest(`Máximo ${MAX_REGISTROS} registros por petición`);

  const vistos = new Set();
  const asistencias = b.asistencias.map((x, i) => {
    if (!x || typeof x !== 'object') throw badRequest(`asistencias[${i}] debe ser un objeto`);
    const id_alumno = reqInt(x, 'id_alumno');
    if (vistos.has(id_alumno)) throw badRequest(`El alumno ${id_alumno} aparece repetido en la lista`);
    vistos.add(id_alumno);
    if (x.observaciones !== undefined && x.observaciones !== null && typeof x.observaciones !== 'string') {
      throw badRequest(`asistencias[${i}].observaciones debe ser texto`);
    }
    return {
      id_alumno,
      estado: oneOf(x.estado, ESTADOS, `asistencias[${i}].estado`),
      observaciones: x.observaciones ? x.observaciones.trim().slice(0, 1000) || null : null,
    };
  });

  const data = await service.registrar({ id_asignacion, fecha, asistencias }, req.session.user);
  created(res, 'Asistencias registradas exitosamente', data);
};
