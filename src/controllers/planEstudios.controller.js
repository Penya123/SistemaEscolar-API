const service = require('../services/planEstudios.service');
const { send, success, created } = require('../utils/response');
const { toId, optId, reqInt, ensureBody } = require('../utils/validate');

exports.listar = async (req, res) => send(res, await service.listar(optId(req.query.id_carrera, 'id_carrera')));

exports.porCarrera = async (req, res) => send(res, await service.listar(toId(req.params.idCarrera, 'idCarrera')));

exports.materiasDeSemestre = async (req, res) => {
  send(res, await service.materiasDeSemestre(toId(req.params.idCarrera, 'idCarrera'), toId(req.params.idSemestre, 'idSemestre')));
};

exports.obtener = async (req, res) => send(res, await service.obtener(toId(req.params.id)));

exports.agregar = async (req, res) => {
  const b = ensureBody(req);
  const id = await service.agregar({
    id_carrera: reqInt(b, 'id_carrera'),
    id_semestre: reqInt(b, 'id_semestre'),
    id_materia: reqInt(b, 'id_materia'),
  });
  created(res, 'Materia agregada al plan de estudios correctamente', { id });
};

exports.eliminar = async (req, res) => {
  await service.eliminar(toId(req.params.id));
  success(res, 'Materia removida del plan de estudios correctamente');
};
