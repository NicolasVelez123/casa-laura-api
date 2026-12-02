// Prueba de conexión con Atlas. No lee ni cambia ningún dato.
require('dns').setServers(['8.8.8.8', '1.1.1.1'])
require('dotenv').config()
const { MongoClient } = require('mongodb')

async function main() {
  const uri = process.env.MONGODB_URI
  if (!uri) {
    console.log('Falta MONGODB_URI. Revisa que exista el archivo .env')
    return
  }

  const cliente = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 })
  try {
    await cliente.connect()
    await cliente.db('casalaura').command({ ping: 1 })
    console.log('Conexión correcta con Atlas')
  } catch (error) {
    console.log('No se pudo conectar:', error.message)
  } finally {
    await cliente.close()
  }
}

main()