// Reglas de negocio. No sabe de HTTP (req/res) ni de cómo se guardan los datos.
const { ErrorApi } = require('./errores');
const { validarReserva, interpretarId } = require('./validacion');
const repo = require('./repositorioMongo');
const eventos = require('./eventos');
const { generarCsv } = require('./csv');

const ESTADOS = ['activa', 'cancelada'];

function exigirId(texto) {
  const id = interpretarId(texto);
  if (id === null) {
    throw new ErrorApi(400, 'ID_INVALIDO', 'El id de la reserva no tiene un formato válido');
  }
  return id;
}

async function exigirReserva(id) {
  const reserva = await repo.buscarReserva(id);
  if (!reserva) {
    throw new ErrorApi(404, 'RESERVA_NO_ENCONTRADA', `No existe la reserva ${id}`);
  }
  return reserva;
}

function exigirDatosValidos(datos) {
  const { errores, reserva } = validarReserva(datos);
  if (errores.length > 0) {
    throw new ErrorApi(400, 'VALIDACION', 'Los datos enviados no son válidos', errores);
  }
  return reserva;
}

async function exigirHabitacion(reserva) {
  if (!(await repo.habitacionExiste(reserva.habitacion))) {
    throw new ErrorApi(404, 'HABITACION_NO_ENCONTRADA', `La habitación ${reserva.habitacion} no existe`);
  }
}

// La comprobación de fechas ocupadas la hace el repositorio de forma atómica;
// aquí solo se convierte su respuesta en el error 409
function errorDeConflicto(resultado, habitacion) {
  return new ErrorApi(
    409,
    'CONFLICTO_RESERVA',
    `La habitación ${habitacion} ya está reservada en esas fechas`,
    resultado.conflictoCon ? [`Reserva en conflicto: id ${resultado.conflictoCon}`] : undefined,
  );
}

function listarHabitaciones() {
  return repo.listarHabitaciones();
}

async function listarReservas({ habitacion, estado }) {
  const detalles = [];
  if (habitacion !== undefined && typeof habitacion !== 'string') {
    detalles.push('habitacion debe ser un solo valor');
  }
  if (estado !== undefined && !ESTADOS.includes(estado)) {
    detalles.push('estado debe ser "activa" o "cancelada"');
  }
  if (detalles.length > 0) {
    throw new ErrorApi(400, 'VALIDACION', 'Parámetros inválidos', detalles);
  }
  return repo.listarReservas({ habitacion, estado });
}

// Reutiliza listarReservas, así acepta los mismos filtros y validaciones
async function exportarReservasCsv(filtros) {
  return generarCsv(await listarReservas(filtros));
}

async function obtenerReserva(idTexto) {
  return exigirReserva(exigirId(idTexto));
}

async function crearReserva(datos) {
  const reserva = exigirDatosValidos(datos);
  await exigirHabitacion(reserva);
  const resultado = await repo.crearReserva(reserva);
  if (!resultado.ok) throw errorDeConflicto(resultado, reserva.habitacion);
  eventos.emit('reserva:creada', resultado.reserva);
  return resultado.reserva;
}

async function reemplazarReserva(idTexto, datos) {
  const id = exigirId(idTexto);
  const existente = await exigirReserva(id);
  if (existente.estado === 'cancelada') {
    throw new ErrorApi(409, 'RESERVA_CANCELADA', 'No se puede modificar una reserva cancelada');
  }
  const reserva = exigirDatosValidos(datos);
  await exigirHabitacion(reserva);
  const resultado = await repo.reemplazarReserva(id, reserva);
  if (!resultado.ok) throw errorDeConflicto(resultado, reserva.habitacion);
  eventos.emit('reserva:modificada', resultado.reserva);
  return resultado.reserva;
}

async function cancelarReserva(idTexto) {
  const id = exigirId(idTexto);
  await exigirReserva(id); // si no existe, responde 404
  const cancelada = await repo.cancelarReserva(id);
  if (!cancelada) {
    throw new ErrorApi(409, 'RESERVA_CANCELADA', 'La reserva ya estaba cancelada');
  }
  eventos.emit('reserva:cancelada', cancelada);
  return cancelada;
}

module.exports = {
  listarHabitaciones, listarReservas, exportarReservasCsv, obtenerReserva,
  crearReserva, reemplazarReserva, cancelarReserva,
};