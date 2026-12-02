const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const session = require('express-session');
const routes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');

function crearApp() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('SESSION_SECRET es obligatorio y debe tener al menos 16 caracteres (ver .env.example)');
  }

  const app = express();
  const produccion = process.env.NODE_ENV === 'production';

  // Detrás de NGINX (HTTPS) hay que confiar en el proxy para que la cookie "secure" funcione.
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);

  app.disable('x-powered-by');
  app.use(helmet());

  // CORS con credenciales: el front necesita enviar la cookie de sesión, así que no se puede usar "*".
  const origenes = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:3000')
    .split(',').map((s) => s.trim()).filter(Boolean);
  app.use(cors({
    origin(origin, cb) {
      // Sin Origin (curl, Postman, mismo origen) siempre pasa; con Origin debe estar en la lista.
      if (!origin || origenes.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
  }));

  // Límite de 10 MB porque foto_base64 puede ser grande.
  app.use(express.json({ limit: '10mb' }));

  app.use(session({
    name: 'connect.sid',
    secret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: process.env.COOKIE_SAMESITE || 'lax',
      secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : produccion && !!process.env.TRUST_PROXY,
      maxAge: Number(process.env.SESSION_HORAS || 8) * 60 * 60 * 1000,
    },
  }));

  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api', routes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

module.exports = { crearApp };
