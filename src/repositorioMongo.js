// Capa de datos con MongoDB Atlas. Es el único archivo que sabe cómo se guardan las reservas.
//
// Para evitar dobles reservas usa una colección auxiliar, "noches": un documento por cada
// noche ocupada de cada habitación. Un índice único sobre (habitacion, noche) hace que la
// propia base de datos rechace guardar dos veces la misma noche, sin importar cuántas
// personas reserven al mismo tiempo.
const { ObjectId } = require('mongodb')
const { conectar } = require('./mongo')
const { nochesEntre } = require('./noches')

async function colecciones() {
  const db = await conectar()
  return {
    habitaciones: db.collection('habitaciones'),
    reservas: db.collection('reservas'),
    noches: db.collection('noches'),
  }
}

// Convierte un documento de MongoDB al formato que ya usa la API (con "id" en texto)
function aApi(documento) {
  if (!documento) return null
  return {
    id: documento._id.toString(),
    habitacion: documento.habitacion,
    huesped: documento.huesped,
    fecha_entrada: documento.fecha_entrada,
    fecha_salida: documento.fecha_salida,
    estado: documento.estado,
    creada_en: documento.creada_en.toISOString(),
  }
}

// El código 11000 es el aviso de MongoDB cuando se intenta guardar algo que ya existe
function esDuplicado(error) {
  return error?.code === 11000 || Boolean(error?.writeErrors?.some((e) => e.code === 11000))
}

async function prepararIndices() {
  const { habitaciones, reservas, noches } = await colecciones()
  await habitaciones.createIndex({ numero: 1 }, { unique: true })
  // Esta es la regla que impide las dobles reservas
  await noches.createIndex({ habitacion: 1, noche: 1 }, { unique: true })
  await noches.createIndex({ reservaId: 1 })
  await reservas.createIndex({ estado: 1, fecha_entrada: 1 })
}

async function listarHabitaciones() {
  const { habitaciones } = await colecciones()
  return habitaciones
    .find({}, { projection: { _id: 0, numero: 1, tipo: 1 } })
    .sort({ numero: 1 })
    .toArray()
}

async function habitacionExiste(numero) {
  const { habitaciones } = await colecciones()
  return (await habitaciones.countDocuments({ numero }, { limit: 1 })) > 0
}

async function buscarReserva(id) {
  const { reservas } = await colecciones()
  return aApi(await reservas.findOne({ _id: new ObjectId(id) }))
}

async function listarReservas({ habitacion, estado }) {
  const { reservas } = await colecciones()
  const filtro = {}
  if (habitacion) filtro.habitacion = habitacion
  if (estado) filtro.estado = estado
  const documentos = await reservas.find(filtro).sort({ fecha_entrada: 1, _id: 1 }).toArray()
  return documentos.map(aApi)
}

// Devuelve { ok: true, reserva } o { ok: false, conflictoCon: id de la reserva que ocupa las fechas }
async function crearReserva(datos) {
  const { reservas, noches } = await colecciones()
  const _id = new ObjectId()
  const lista = nochesEntre(datos.fecha_entrada, datos.fecha_salida)

  // 1) Se reservan las noches, en orden. Si alguna ya está ocupada, MongoDB rechaza el intento
  try {
    await noches.insertMany(
      lista.map((noche) => ({ habitacion: datos.habitacion, noche, reservaId: _id })),
      { ordered: true },
    )
  } catch (error) {
    if (!esDuplicado(error)) throw error
    await noches.deleteMany({ reservaId: _id }) // se deshace lo que alcanzó a guardar
    const ocupante = await noches.findOne({ habitacion: datos.habitacion, noche: { $in: lista } })
    return { ok: false, conflictoCon: ocupante ? ocupante.reservaId.toString() : null }
  }

  // 2) Con las noches aseguradas, se guarda la reserva
  const documento = { _id, ...datos, estado: 'activa', creada_en: new Date() }
  try {
    await reservas.insertOne(documento)
  } catch (error) {
    await noches.deleteMany({ reservaId: _id })
    throw error
  }
  return { ok: true, reserva: aApi(documento) }
}

// Cambia habitación, huésped o fechas de una reserva. Mismo formato de respuesta que crearReserva
async function reemplazarReserva(id, datos) {
  const { reservas, noches } = await colecciones()
  const _id = new ObjectId(id)
  const llave = (habitacion, noche) => `${habitacion}|${noche}`

  const nuevas = nochesEntre(datos.fecha_entrada, datos.fecha_salida)
  const actuales = await noches.find({ reservaId: _id }).toArray()
  const tenidas = new Set(actuales.map((n) => llave(n.habitacion, n.noche)))
  const porReservar = nuevas.filter((noche) => !tenidas.has(llave(datos.habitacion, noche)))

  // 1) Se reservan solo las noches nuevas (las que ya tenía no se tocan)
  if (porReservar.length > 0) {
    try {
      await noches.insertMany(
        porReservar.map((noche) => ({ habitacion: datos.habitacion, noche, reservaId: _id })),
        { ordered: true },
      )
    } catch (error) {
      if (!esDuplicado(error)) throw error
      await noches.deleteMany({ reservaId: _id, habitacion: datos.habitacion, noche: { $in: porReservar } })
      const ocupante = await noches.findOne({
        habitacion: datos.habitacion,
        noche: { $in: porReservar },
        reservaId: { $ne: _id },
      })
      return { ok: false, conflictoCon: ocupante ? ocupante.reservaId.toString() : null }
    }
  }

  // 2) Se liberan las noches que la reserva ya no usa
  const nuevasSet = new Set(nuevas.map((noche) => llave(datos.habitacion, noche)))
  const sobrantes = actuales.filter((n) => !nuevasSet.has(llave(n.habitacion, n.noche))).map((n) => n._id)
  if (sobrantes.length > 0) await noches.deleteMany({ _id: { $in: sobrantes } })

  // 3) Se actualiza la reserva
  const actualizada = await reservas.findOneAndUpdate({ _id }, { $set: datos }, { returnDocument: 'after' })
  return { ok: true, reserva: aApi(actualizada) }
}

// Cancela una reserva activa y libera sus noches. Devuelve null si no estaba activa
async function cancelarReserva(id) {
  const { reservas, noches } = await colecciones()
  const _id = new ObjectId(id)
  // El filtro estado:'activa' hace la operación atómica: dos cancelaciones a la vez no pueden ganar las dos
  const cancelada = await reservas.findOneAndUpdate(
    { _id, estado: 'activa' },
    { $set: { estado: 'cancelada' } },
    { returnDocument: 'after' },
  )
  if (!cancelada) return null
  await noches.deleteMany({ reservaId: _id }) // la habitación queda libre
  return aApi(cancelada)
}

module.exports = {
  prepararIndices,
  listarHabitaciones,
  habitacionExiste,
  buscarReserva,
  listarReservas,
  crearReserva,
  reemplazarReserva,
  cancelarReserva,
}