// Capa HTTP: lee la petición, llama al servicio y responde. Sin reglas de negocio.
const express = require('express');
const servicio = require('./servicio');

const router = express.Router();

// Envuelve cada ruta para que cualquier error, también en código asíncrono,
// llegue al manejador de errores en lugar de dejar la petición colgada
const asincrono = (funcion) => (req, res, next) => {
  Promise.resolve(funcion(req, res, next)).catch(next);
};

router.get('/habitaciones', asincrono(async (req, res) => {
  res.json(await servicio.listarHabitaciones());
}));

router.post('/reservas', asincrono(async (req, res) => {
  const creada = await servicio.crearReserva(req.body);
  res.status(201).location(`/api/reservas/${creada.id}`).json(creada);
}));

router.get('/reservas', asincrono(async (req, res) => {
  res.json(await servicio.listarReservas(req.query));
}));

// IMPORTANTE: va antes de /reservas/:id para que "exportar" no se tome como un id
router.get('/reservas/exportar', asincrono(async (req, res) => {
  const csv = await servicio.exportarReservasCsv(req.query);
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="reservas-casa-laura.csv"',
  });
  res.send(csv);
}));

router.get('/reservas/:id', asincrono(async (req, res) => {
  res.json(await servicio.obtenerReserva(req.params.id));
}));

router.put('/reservas/:id', asincrono(async (req, res) => {
  res.json(await servicio.reemplazarReserva(req.params.id, req.body));
}));

router.delete('/reservas/:id', asincrono(async (req, res) => {
  res.json(await servicio.cancelarReserva(req.params.id));
}));

module.exports = router;