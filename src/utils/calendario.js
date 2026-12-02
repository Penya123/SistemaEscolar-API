// Utilidades de fechas. Todo se maneja como texto "YYYY-MM-DD" y se calcula en UTC
// para que la zona horaria del servidor no cambie el día de la semana.

const { badRequest } = require('./errors');

const TZ = process.env.APP_TZ || 'America/Mazatlan';
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/** Fecha de hoy (YYYY-MM-DD) en la zona horaria de la escuela. */
function hoy() {
  return new Date().toLocaleDateString('en-CA', { timeZone: TZ });
}

/** Hora actual (HH:MM:SS) en la zona horaria de la escuela. */
function ahora() {
  return new Date().toLocaleTimeString('en-GB', { timeZone: TZ, hour12: false });
}

function addDays(fecha, n) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function diaSemana(fecha) {
  return DIAS[new Date(`${fecha}T00:00:00Z`).getUTCDay()];
}

/** Lunes de la semana de `fecha`. */
function inicioSemana(fecha) {
  const dow = new Date(`${fecha}T00:00:00Z`).getUTCDay(); // 0=domingo
  return addDays(fecha, -((dow + 6) % 7));
}

/** Lista de fechas entre desde y hasta (inclusive). Máximo 366 días. */
function fechasEnRango(desde, hasta) {
  if (desde > hasta) throw badRequest('La fecha inicial no puede ser posterior a la final');
  const out = [];
  for (let f = desde; f <= hasta; f = addDays(f, 1)) {
    out.push(f);
    if (out.length > 366) throw badRequest('El rango de fechas no puede pasar de 366 días');
  }
  return out;
}

/** "07:15:30" -> segundos desde medianoche. */
function segundos(hora) {
  const [h, m, s] = hora.split(':').map(Number);
  return h * 3600 + m * 60 + (s || 0);
}

/** Porcentaje con `dec` decimales como número (0 si no hay base). */
function pct(parte, total, dec = 1) {
  if (!total) return 0;
  const f = 10 ** dec;
  return Math.round((parte * 100 / total) * f) / f;
}

module.exports = { TZ, hoy, ahora, addDays, diaSemana, inicioSemana, fechasEnRango, segundos, pct };
