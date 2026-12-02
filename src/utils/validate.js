const { badRequest } = require('./errors');

/** Convierte un parámetro de ruta a entero positivo o lanza 400. */
function toId(value, nombre = 'id') {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw badRequest(`El parámetro ${nombre} debe ser un número entero positivo`);
  return n;
}

/** Como toId pero para valores del body/query: devuelve null si no vino. */
function optId(value, nombre) {
  if (value === undefined || value === null || value === '') return null;
  return toId(value, nombre);
}

/** Entero con rango para query params con valor por defecto (ej. periodo=30). */
function toInt(value, def, { min = 0, max = 100000, nombre = 'parámetro' } = {}) {
  if (value === undefined || value === null || value === '') return def;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw badRequest(`El parámetro ${nombre} debe ser un entero entre ${min} y ${max}`);
  }
  return n;
}

/** Texto obligatorio, recortado. */
function reqString(body, campo, max) {
  const v = body[campo];
  if (typeof v !== 'string' || v.trim() === '') throw badRequest(`El campo ${campo} es requerido`);
  const t = v.trim();
  if (max && t.length > max) throw badRequest(`El campo ${campo} no puede pasar de ${max} caracteres`);
  return t;
}

/** Texto opcional: devuelve null si no vino o vino vacío. */
function optString(body, campo, max) {
  const v = body[campo];
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string') throw badRequest(`El campo ${campo} debe ser texto`);
  const t = v.trim();
  if (max && t.length > max) throw badRequest(`El campo ${campo} no puede pasar de ${max} caracteres`);
  return t === '' ? null : t;
}

/** Entero obligatorio dentro de un rango. */
function reqInt(body, campo, min = 1, max = 2147483647) {
  const n = Number(body[campo]);
  if (body[campo] === undefined || body[campo] === null || body[campo] === '' || !Number.isInteger(n) || n < min || n > max) {
    throw badRequest(`El campo ${campo} es requerido y debe ser un entero entre ${min} y ${max}`);
  }
  return n;
}

/** Booleano opcional (acepta true/false, 1/0, "true"/"false"). */
function optBool(value, def) {
  if (value === undefined || value === null) return def;
  if (value === true || value === 1 || value === '1' || value === 'true') return true;
  if (value === false || value === 0 || value === '0' || value === 'false') return false;
  throw badRequest('El campo activo debe ser true o false');
}

/** Valor que debe estar dentro de una lista (ENUM). */
function oneOf(value, lista, campo) {
  if (!lista.includes(value)) throw badRequest(`El campo ${campo} debe ser uno de: ${lista.join(', ')}`);
  return value;
}

/** Fecha YYYY-MM-DD real (rechaza 2026-02-31). */
function toDate(value, campo = 'fecha') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw badRequest(`El campo ${campo} debe tener formato YYYY-MM-DD`);
  }
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
    throw badRequest(`El campo ${campo} no es una fecha válida`);
  }
  return value;
}

function optDate(value, campo) {
  return value === undefined || value === null || value === '' ? null : toDate(value, campo);
}

/** El body debe ser un objeto JSON. */
function ensureBody(req) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw badRequest('El cuerpo de la petición debe ser un objeto JSON');
  }
  return req.body;
}

module.exports = {
  toId, optId, toInt, reqString, optString, reqInt, optBool, oneOf, toDate, optDate, ensureBody,
};
