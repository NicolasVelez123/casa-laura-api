const dns = require('dns')
const { MongoClient } = require('mongodb')
const config = require('./config')

// Solo si hace falta: se activa con DNS_SERVERS en el archivo .env
if (config.dnsServidores.length > 0) {
  dns.setServers(config.dnsServidores)
}

let cliente = null
let promesa = null

async function abrir() {
  if (!config.mongoUri) {
    throw new Error('Falta MONGODB_URI. Revisa el archivo .env')
  }
  const nuevo = new MongoClient(config.mongoUri, { serverSelectionTimeoutMS: 8000 })
  await nuevo.connect()
  const db = nuevo.db(config.mongoBase)
  await db.command({ ping: 1 }) // comprueba que el usuario puede hablar con la base
  cliente = nuevo
  return db
}

// Si varias partes piden la conexión a la vez, todas reciben la misma
function conectar() {
  if (!promesa) {
    promesa = abrir().catch((error) => {
      promesa = null
      throw error
    })
  }
  return promesa
}

async function cerrar() {
  if (cliente) await cliente.close()
  cliente = null
  promesa = null
}

module.exports = { conectar, cerrar }