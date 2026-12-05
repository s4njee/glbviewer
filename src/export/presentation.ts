const cycStops = [
  [0, '#2a2f38'],
  [0.46, '#171a1f'],
  [1, '#0c0e11'],
] as const

export const STUDIO_CYC_CSS = `radial-gradient(120% 100% at 50% 8%, ${cycStops.map(([p, color]) => `${color} ${p * 100}%`).join(', ')})`

export interface ReviewPresentation {
  background: 'rendered' | 'transparent'
  overlays: boolean
}

export function paintStudioCyc(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save()
  ctx.translate(width * 0.5, height * 0.08)
  ctx.scale(width * 1.2, height)
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  for (const [position, color] of cycStops) gradient.addColorStop(position, color)
  ctx.fillStyle = gradient
  ctx.fillRect(-0.5 / 1.2, -0.08, 1 / 1.2, 1)
  ctx.restore()
}

export function reviewSize(width: number, height: number, maximum = 4096) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 2 ||
    height < 2 ||
    width > maximum ||
    height > maximum ||
    width * height > 12 * 1024 * 1024
  ) {
    throw new Error(
      `Choose integer dimensions between 2 and ${maximum}px and no more than 12 megapixels`,
    )
  }
  return { width, height }
}
