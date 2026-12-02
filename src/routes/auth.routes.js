const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { asyncHandler } = require('../utils/errors');
const c = require('../controllers/auth.controller');

// Límite de intentos de login por IP (protege contra fuerza bruta).
const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_MAX_INTENTOS || 30),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Demasiados intentos de inicio de sesión. Intenta de nuevo en unos minutos.' },
});

router.post('/login', limiteLogin, asyncHandler(c.login));
router.post('/logout', asyncHandler(c.logout));
router.get('/session', c.session);

module.exports = router;
