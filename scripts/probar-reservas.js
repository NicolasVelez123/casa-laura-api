// Prueba la capa de datos de MongoDB, incluida la protección contra dobles reservas.
// Usa fechas del año 2030 y borra todo lo que crea al terminar.
const { ObjectId } = require('mongodb')
const { conectar, cerrar } = require('../src/mongo')
const repo = require('../src/repositorioMongo')

const HABITACION = '303'
const creadas = []
let fallos = 0

function verificar(descripcion, condicion) {
  console.log(`${condicion ? 'OK    ' : 'FALLÓ '} ${descripcion}`)
  if (!condicion) fallos += 1
}

async function crear(entrada, salida) {
  const resultado = await repo.crearReserva({
    habitacion: HABITACION,
    huesped: 'PRUEBA automática',
    fecha_entrada: entrada,
    fecha_salida: salida,
  })
  if (resultado.ok) creadas.push(resultado.reserva.id)
  return resultado
}

async function main() {
  try {
    await repo.prepararIndices()

    const a = await crear('2030-01-10', '2030-01-13')
    verificar('Crear una reserva con fechas libres', a.ok)

    const b = await crear('2030-01-12', '2030-01-15')
    verificar('Rechazar fechas que se cruzan, indicando con cuál choca', !b.ok && b.conflictoCon === a.reserva?.id)

    const c = await crear('2030-01-13', '2030-01-15')
    verificar('Aceptar entrar el mismo día en que otro huésped sale', c.ok)

    const intentos = await Promise.all([1, 2, 3, 4, 5].map(() => crear('2030-02-01', '2030-02-04')))
    const ganadores = intentos.filter((r) => r.ok).length
    verificar(`Cinco intentos al mismo tiempo: solo uno gana (ganaron ${ganadores})`, ganadores === 1)

    const cancelada = await repo.cancelarReserva(a.reserva.id)
    verificar('Cancelar una reserva activa', cancelada?.estado === 'cancelada')

    const otraVez = await repo.cancelarReserva(a.reserva.id)
    verificar('No se puede cancelar dos veces la misma reserva', otraVez === null)

    const d = await crear('2030-01-10', '2030-01-13')
    verificar('Tras cancelar, esas fechas vuelven a estar libres', d.ok)
  } catch (error) {
    console.error('Error inesperado:', error.message)
    fallos += 1
  } finally {
    try {
      const db = await conectar()
      const ids = creadas.map((id) => new ObjectId(id))
      await db.collection('reservas').deleteMany({ _id: { $in: ids } })
      await db.collection('noches').deleteMany({ reservaId: { $in: ids } })
    } catch (error) {
      console.error('No se pudo limpiar:', error.message)
    }
    await cerrar()
  }

  console.log(fallos === 0 ? '\nTodas las pruebas pasaron' : `\n${fallos} prueba(s) fallaron`)
  process.exitCode = fallos === 0 ? 0 : 1
}

main()