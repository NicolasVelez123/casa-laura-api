const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const config = require('./config');
const rutas = require('./rutas');
const { conectar } = require('./mongo');
const { rutaNoEncontrada, manejadorErrores } = require('./errores');

const app = express();

// Railway coloca un proxy delante de la API: así Express ve la IP real del visitante
app.set('trust proxy', 1);

// Cabeceras de seguridad. La política CSP se desactiva porque la API responde JSON
// y el panel de demostración carga su propio script.
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// CORS: solo las direcciones de FRONTEND_URL pueden llamar a la API desde un navegador.
// En desarrollo, si no hay ninguna configurada, se permite todo para no estorbar.
app.use(cors({
  origin(origen, devolver) {
    if (!origen) return devolver(null, true); // Thunder Client, curl, health checks
    if (config.frontendUrls.includes(origen)) return devolver(null, true);
    if (config.frontendUrls.length === 0 && config.entorno !== 'production') return devolver(null, true);
    return devolver(null, false);
  },
  exposedHeaders: ['Content-Disposition', 'Location'],
}));

app.use(compression());
app.use(express.json({ limit: '100kb' }));

// Registro simple de cada petición (aparece en los HTTP/Deploy Logs de Railway)
app.use((req, res, next) => {
  const inicio = Date.now();
  res.on('finish', () => {
    if (req.path === '/health') return;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - inicio}ms`);
  });
  next();
});

app.get('/', (req, res) => {
  res.json({ mensaje: "¡Bienvenido a la API de Hotel Casa Laura (Cuenca)!" });
});

// Health check: la plataforma y las pruebas lo usan para saber si la API y la base de datos responden
app.get('/health', async (req, res) => {
  const inicio = Date.now();
  try {
    const db = await conectar();
    await db.command({ ping: 1 });
    res.json({
      success: true,
      message: 'API de Casa Laura funcionando correctamente',
      baseDeDatos: 'ok',
      tiempoMs: Date.now() - inicio,
      uptimeSegundos: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      message: 'La base de datos no responde',
      baseDeDatos: 'error',
      timestamp: new Date().toISOString(),
    });
  }
});

// Panel de demostración del tiempo real
app.use('/panel', express.static(path.join(__dirname, '..', 'public')));

// Límite de peticiones por visitante: protege contra abusos y ráfagas
const limitador = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({ error: { codigo: 'DEMASIADAS_PETICIONES', mensaje: 'Demasiadas peticiones, intenta más tarde' } });
  },
});
app.use('/api', limitador, rutas);

// Siempre al final: primero "ruta no encontrada", luego el manejador de errores
app.use(rutaNoEncontrada);
app.use(manejadorErrores);

module.exports = app;
