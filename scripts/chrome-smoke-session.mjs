import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export async function startChrome({ binary, root, url, until }) {
  const profile = join(root, 'chrome')
  const hardware = process.env.GLB_SMOKE_HARDWARE === '1'
  const chrome = spawn(binary, [
    '--headless',
    '--use-gl=angle',
    ...(hardware
      ? ['--enable-gpu', '--use-angle=gl']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    '--remote-debugging-port=0',
    '--no-first-run',
    '--window-size=1440,960',
    `--user-data-dir=${profile}`,
    'about:blank',
  ])
  let launchError
  chrome.on('error', (error) => {
    launchError = error
  })
  chrome.on('exit', (code) => {
    launchError ??= new Error('Chrome exited: ' + code)
  })
  let socket
  try {
    let port
    await until(async () => {
      if (launchError) throw launchError
      const state = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')
      port = Number(state.split('\n')[0])
      return port > 0
    }, 'Chrome DevTools')
    const discovery = await fetch('http://127.0.0.1:' + port + '/json/list', {
      signal: AbortSignal.timeout(5000),
    })
    const [page] = await discovery.json()
    socket = new WebSocket(page.webSocketDebuggerUrl)
    await until(() => socket.readyState === WebSocket.OPEN, 'Chrome DevTools socket')
    let id = 0
    const cdp = (method, params) =>
      new Promise((resolve, reject) => {
        const messageId = ++id
        const receive = (event) => {
          const message = JSON.parse(event.data)
          if (message.id !== messageId) return
          cleanup()
          if (message.error) reject(new Error(message.error.message))
          else resolve(message.result)
        }
        const cleanup = () => {
          clearTimeout(timeout)
          socket.removeEventListener('message', receive)
        }
        const timeout = setTimeout(() => {
          cleanup()
          reject(new Error('Chrome did not answer ' + method))
        }, 15_000)
        socket.addEventListener('message', receive)
        socket.send(JSON.stringify({ id: messageId, method, params }))
      })
    const nav = await cdp('Page.navigate', { url })
    if (nav.errorText) throw new Error(nav.errorText)
    return {
      clickAt: async (x, y) => {
        await cdp('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x,
          y,
          button: 'left',
          clickCount: 1,
        })
        await cdp('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x,
          y,
          button: 'left',
          clickCount: 1,
        })
      },
      call: async (script, args = []) => {
        const response = await cdp('Runtime.evaluate', {
          expression: '(function(){' + script + '\n}).apply(null,' + JSON.stringify(args) + ')',
          returnByValue: true,
          awaitPromise: true,
        })
        if (response.exceptionDetails) {
          throw new Error(
            response.exceptionDetails.exception?.description ?? response.exceptionDetails.text,
          )
        }
        return response.result.value
      },
      close: () => {
        socket.close()
        chrome.kill()
      },
    }
  } catch (error) {
    socket?.close()
    chrome.kill()
    throw error
  }
}
