/**
 * Reads a design token off the document root at runtime.
 *
 * Canvas work needs real colour values, but the tokens live in
 * `src/styles/tokens.css` and must not be duplicated into TypeScript — that
 * duplication is exactly what the `glb/no-literal-color` lint rule exists to
 * prevent. Resolving them from the cascade keeps one source of truth.
 */
export function readToken(name: string, fallback = 'black'): string {
  try {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    return value || fallback
  } catch {
    return fallback
  }
}
