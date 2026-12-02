// Guarda las 12 habitaciones de Casa Laura en Atlas.
// Se puede ejecutar varias veces: no duplica nada.
const { conectar, cerrar } = require('../src/mongo')

const HABITACIONES = [
  { numero: '101', tipo: 'Doble' },
  { numero: '102', tipo: 'Simple' },
  { numero: '103', tipo: 'Simple' },
  { numero: '104', tipo: 'Familiar' },
  { numero: '105', tipo: 'Matrimonial' },
  { numero: '201', tipo: 'Simple' },
  { numero: '202', tipo: 'Simple' },
  { numero: '203', tipo: 'Familiar' },
  { numero: '204', tipo: 'Matrimonial' },
  { numero: '301', tipo: 'Matrimonial' },
  { numero: '302', tipo: 'Matrimonial' },
  { numero: '303', tipo: 'Familiar' },
]

async function main() {
  try {
    const db = await conectar()
    const coleccion = db.collection('habitaciones')

    // Índice único: MongoDB rechazará dos habitaciones con el mismo número
    await coleccion.createIndex({ numero: 1 }, { unique: true })

    // upsert: si la habitación existe la actualiza; si no, la crea
    for (const habitacion of HABITACIONES) {
      await coleccion.updateOne({ numero: habitacion.numero }, { $set: habitacion }, { upsert: true })
    }

    console.log(`Habitaciones guardadas en Atlas: ${await coleccion.countDocuments()}`)
  } catch (error) {
    console.error('No se pudo sembrar las habitaciones:', error.message)
    process.exitCode = 1
  } finally {
    await cerrar()
  }
}

main()