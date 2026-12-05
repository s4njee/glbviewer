import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const server = await preview({ root, preview: { host: '127.0.0.1', port: 0 } })
try {
  const { port } = server.httpServer.address()
  const run = spawn(process.execPath, ['scripts/desktop-smoke.mjs'], {
    cwd: root,
    env: { ...process.env, GLB_SMOKE_BROWSER_URL: `http://127.0.0.1:${port}` },
    stdio: 'inherit',
  })
  process.exitCode = await new Promise((resolve, reject) => {
    run.on('error', reject)
    run.on('exit', (code) => resolve(code ?? 1))
  })
} finally {
  await server.close()
}
