// Funciones puras para trabajar con las noches de una reserva.
// Una reserva del 10 al 13 ocupa las noches del 10, 11 y 12 (la noche del 13 ya no).

const DIA_MS = 24 * 60 * 60 * 1000

// Devuelve las noches ('AAAA-MM-DD') desde la entrada hasta el día anterior a la salida
function nochesEntre(entrada, salida) {
  const noches = []
  const fin = Date.parse(`${salida}T00:00:00Z`)
  for (let t = Date.parse(`${entrada}T00:00:00Z`); t < fin; t += DIA_MS) {
    noches.push(new Date(t).toISOString().slice(0, 10))
  }
  return noches
}

module.exports = { nochesEntre }