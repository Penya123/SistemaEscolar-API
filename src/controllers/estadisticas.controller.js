const service = require('../services/estadisticas.service');
const { send } = require('../utils/response');
const { badRequest } = require('../utils/errors');
const { toId, optDate } = require('../utils/validate');

exports.grupo = async (req, res) => {
  if (!req.query.id_grupo) throw badRequest('El parámetro id_grupo es requerido');
  const inicio = optDate(req.query.fecha_inicio, 'fecha_inicio');
  const fin = optDate(req.query.fecha_fin, 'fecha_fin');
  if (inicio && fin && inicio > fin) throw badRequest('fecha_inicio no puede ser posterior a fecha_fin');
  send(res, await service.porGrupo(toId(req.query.id_grupo, 'id_grupo'), inicio, fin));
};
