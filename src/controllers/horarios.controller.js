const service = require('../services/horarios.service');
const { send } = require('../utils/response');
const { badRequest } = require('../utils/errors');
const { toId } = require('../utils/validate');

exports.listar = async (req, res) => send(res, await service.listar());

exports.disponibles = async (req, res) => {
  const { id_grupo, id_maestro } = req.query;
  if (!id_grupo || !id_maestro) throw badRequest('Los parámetros id_grupo e id_maestro son requeridos');
  send(res, await service.disponibles(toId(id_grupo, 'id_grupo'), toId(id_maestro, 'id_maestro')));
};

exports.obtener = async (req, res) => send(res, await service.obtener(toId(req.params.id)));
