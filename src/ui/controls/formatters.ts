/**
 * Value formatters for slider readouts. Each string carries its own unit so
 * the SliderRow component knows nothing about units.
 */

export const fmtPlain = (v: number): string => String(roundTo(v, 2))

export const fmtDegrees = (v: number): string => `${roundTo(v, 0)}°`

export const fmtMillimetres = (v: number): string => `${roundTo(v, 0)}mm`

export const fmtMultiplier = (v: number): string => `${roundTo(v, 1)}×`

export const fmtSigned = (v: number): string => {
  const r = roundTo(v, 4)
  return r >= 0 ? `+${r}` : String(r)
}

function roundTo(v: number, digits: number): number {
  const f = 10 ** digits
  return Math.round(v * f) / f
}
