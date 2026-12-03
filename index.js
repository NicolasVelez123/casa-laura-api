const http = require('http');
const { Server } = require('socket.io');
const config = require('./src/config');
const app = require('./src/app');
const eventos = require('./src/eventos');
const { conectar, cerrar } = require('./src/mongo');
const repo = require('./src/repositorioMongo');

async function iniciar() {
  // Primero se comprueba la base de datos: si no responde, el servidor no arranca
  await conectar();
  await repo.prepararIndices();

  const servidor = http.createServer(app);
  const io = new Server(servidor, {
    cors: { origin: config.frontendUrls.length > 0 ? config.frontendUrls : true },
  });

  io.on('connection', (socket) => {
    console.log(`Cliente conectado: ${socket.id}`);
    socket.on('disconnect', () => console.log(`Cliente desconectado: ${socket.id}`));
  });

  // Cada evento interno del servicio se reenvía a todos los clientes conectados
  ['reserva:creada', 'reserva:modificada', 'reserva:cancelada'].forEach((nombre) => {
    eventos.on(nombre, (reserva) => io.emit(nombre, reserva));
  });

  servidor.listen(config.puerto, () => {
    console.log(`Servidor de Casa Laura corriendo en el puerto ${config.puerto} (${config.entorno})`);
    console.log('Base de datos: MongoDB Atlas conectada');
    console.log('Rutas disponibles:');
    console.log('  GET    /health');
    console.log('  GET    /api/habitaciones');
    console.log('  POST   /api/reservas');
    console.log('  GET    /api/reservas   (filtros: ?habitacion=101&estado=activa)');
    console.log('  GET    /api/reservas/exportar  (CSV; acepta los mismos filtros)');
    console.log('  GET    /api/reservas/:id');
    console.log('  PUT    /api/reservas/:id');
    console.log('  DELETE /api/reservas/:id  (cancela)');
    console.log(`Panel en tiempo real: http://localhost:${config.puerto}/panel/`);
  });

  // Cierre ordenado cuando la plataforma apaga o reinicia el servicio
  const apagar = () => {
    console.log('Apagando el servidor...');
    io.close(async () => {
      await cerrar();
      process.exit(0);
    });
  };
  process.on('SIGTERM', apagar);
  process.on('SIGINT', apagar);
}

iniciar().catch((error) => {
  console.error('No se pudo iniciar el servidor:', error.message);
  process.exit(1);
});
