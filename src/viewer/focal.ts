/**
 * Camera utilities (Story 7.7). Converts a vertical field of view in degrees to
 * a focal length in millimetres using the reference's `36 / (2 * tan(fov / 2))`
 * formula. Rounded to the nearest millimetre.
 */
export function fovToFocalLength(fov: number): number {
  return Math.round(36 / (2 * Math.tan((fov * Math.PI) / 360)))
}

/** Formats a focal length with the `mm` suffix. */
export function fmtFocal(fov: number): string {
  return `${fovToFocalLength(fov)}mm`
}
