// Prueba de rendimiento: mide la latencia de la API (local o en Railway).
// Uso:  node scripts/medir-rendimiento.js https://tu-api.up.railway.app [peticiones]
const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '')
const total = Number(process.argv[3]) || 50
const rutas = ['/health', '/api/habitaciones', '/api/reservas']

const percentil = (ordenados, p) => ordenados[Math.min(ordenados.length - 1, Math.ceil((p / 100) * ordenados.length) - 1)]

async function medir(ruta) {
  const tiempos = []
  let errores = 0
  for (let i = 0; i < total; i++) {
    const inicio = performance.now()
    try {
      const res = await fetch(base + ruta)
      await res.arrayBuffer()
      if (!res.ok) errores++
    } catch {
      errores++
    }
    tiempos.push(performance.now() - inicio)
  }
  tiempos.sort((a, b) => a - b)
  const media = tiempos.reduce((a, b) => a + b, 0) / tiempos.length
  return { ruta, peticiones: total, 'media ms': Math.round(media), 'p50 ms': Math.round(percentil(tiempos, 50)), 'p95 ms': Math.round(percentil(tiempos, 95)), 'max ms': Math.round(tiempos.at(-1)), errores }
}

async function main() {
  console.log(`Midiendo ${base} (${total} peticiones por ruta)...`)
  await fetch(base + '/health').catch(() => {}) // calentamiento: despierta el servicio si dormía
  const filas = []
  for (const ruta of rutas) filas.push(await medir(ruta))
  console.table(filas)

  // Prueba de carga ligera: 20 peticiones simultáneas
  const inicio = performance.now()
  const resultados = await Promise.all(Array.from({ length: 20 }, () => fetch(base + '/api/reservas').then((r) => r.status).catch(() => 0)))
  console.log(`20 peticiones simultáneas a /api/reservas: ${Math.round(performance.now() - inicio)} ms en total, estados: ${[...new Set(resultados)].join(', ')}`)
}
main()
