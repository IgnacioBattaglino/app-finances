// Redondeo a `decimals` decimales, sin arrastrar ruido de punto flotante.
// Default 2 (centavos), el redondeo de dinero más común en la app; se usa 8
// para cantidades de activos (ej. cripto). Único helper de redondeo — antes
// estaba duplicado como round/round2 en varios módulos.
export function round(value, decimals = 2) {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

// Lee un monto tal como lo escribe una persona en Argentina: "1.500" son mil
// quinientos (punto de miles), "1.500,50" y "1500,5" llevan coma decimal, y
// "1500.5" (punto decimal, por costumbre del teclado) también se entiende.
// Antes la app solo cambiaba la coma por punto, así que "1.500" se guardaba
// como 1,5 sin avisar. Devuelve NaN si no es un número, igual que Number().
//
// Solo para MONTOS. Una cantidad de un activo ("0.001 BTC") no pasa por acá:
// un punto con tres decimales es decimal, no miles.
export function parseAmount(raw) {
  const s = String(raw ?? '').trim().replace(/\s/g, '')
  if (s === '') return NaN
  if (s.includes(',')) {
    // La coma es el decimal; los puntos que queden son de miles.
    const lastComma = s.lastIndexOf(',')
    const int = s.slice(0, lastComma).replace(/\./g, '')
    return Number(`${int}.${s.slice(lastComma + 1)}`)
  }
  // Sin coma: puntos agrupando de a tres ("1.500", "12.345.678") son miles.
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''))
  return Number(s)
}
