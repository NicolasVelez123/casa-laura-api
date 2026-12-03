const path = require('path');
const express = require('express');
const rutas = require('./rutas');
const { conectar } = require('./mongo');
const { rutaNoEncontrada, manejadorErrores } = require('./errores');

const app = express();
app.use(express.json());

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

app.use('/api', rutas);

// Siempre al final: primero "ruta no encontrada", luego el manejador de errores
app.use(rutaNoEncontrada);
app.use(manejadorErrores);

module.exports = app;