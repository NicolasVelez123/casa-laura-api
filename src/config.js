// Lee la configuración desde variables de entorno.
// En tu computador vienen del archivo .env; en Railway se escriben en su panel.
require('dotenv').config()

const config = {
  entorno: process.env.NODE_ENV ?? 'development',
  puerto: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGODB_URI,
  mongoBase: process.env.MONGODB_DB ?? 'casalaura',
  // Direcciones del front-end autorizadas por CORS, separadas por coma
  frontendUrls: (process.env.FRONTEND_URL ?? '')
    .split(',')
    .map((url) => url.trim().replace(/\/$/, ''))
    .filter(Boolean),
  // Solo para desarrollo: DNS alternativos si tu red bloquea la consulta SRV
  dnsServidores: (process.env.DNS_SERVERS ?? '')
    .split(',')
    .map((servidor) => servidor.trim())
    .filter(Boolean),
}

module.exports = config
