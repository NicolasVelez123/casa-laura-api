// Copia de seguridad: exporta las colecciones a archivos JSON (EJSON conserva ids y fechas).
// Uso:  npm run respaldar            -> crea la carpeta respaldos/AAAA-MM-DD_HHMM/
// Restaurar:  npm run restaurar -- respaldos/AAAA-MM-DD_HHMM
const fs = require('fs')
const path = require('path')
const { EJSON } = require('mongodb').BSON
const { conectar, cerrar } = require('../src/mongo')

const COLECCIONES = ['habitaciones', 'reservas', 'noches']

async function respaldar() {
  const db = await conectar()
  const marca = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '')
  const carpeta = path.join(__dirname, '..', 'respaldos', marca)
  fs.mkdirSync(carpeta, { recursive: true })
  for (const nombre of COLECCIONES) {
    const docs = await db.collection(nombre).find({}).toArray()
    fs.writeFileSync(path.join(carpeta, `${nombre}.json`), EJSON.stringify(docs, { relaxed: false }, 2))
    console.log(`${nombre}: ${docs.length} documentos`)
  }
  console.log(`Respaldo guardado en ${carpeta}`)
}

async function restaurar(carpeta) {
  const db = await conectar()
  for (const nombre of COLECCIONES) {
    const archivo = path.join(carpeta, `${nombre}.json`)
    if (!fs.existsSync(archivo)) continue
    const docs = EJSON.parse(fs.readFileSync(archivo, 'utf8'), { relaxed: false })
    await db.collection(nombre).deleteMany({})
    if (docs.length > 0) await db.collection(nombre).insertMany(docs)
    console.log(`${nombre}: ${docs.length} documentos restaurados`)
  }
}

const [modo, carpeta] = process.argv.slice(2)
const tarea = modo === 'restaurar' ? () => restaurar(carpeta) : respaldar
if (modo === 'restaurar' && !carpeta) {
  console.error('Indica la carpeta: npm run restaurar -- respaldos/AAAA-MM-DD_HHMM')
  process.exit(1)
}
tarea()
  .catch((error) => { console.error('Error:', error.message); process.exitCode = 1 })
  .finally(cerrar)
