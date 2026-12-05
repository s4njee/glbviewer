import assert from 'node:assert/strict'
import { copyFile, mkdir, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, preview } from 'vite'
import { startChrome } from './chrome-smoke-session.mjs'

const readPixels = `function pixels(source) {
  const sample = document.createElement('canvas');
  sample.width = sample.height = 96;
  const context = sample.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0, 96, 96);
  return Array.from(context.getImageData(0, 0, 96, 96).data);
}`

const scenarios = ['preview-perspective', 'authored-orthographic']

// Replay the exact code produced by the clipboard button in an isolated project.
// Neither the generated module nor the test page imports anything from the viewer.
export async function verifyHandoff({ call, until, fixture, root, binary }) {
  await call(`
    const expand = key => {
      const heading = document.querySelector('[data-section=' + key + '] .section-heading');
      if (heading.getAttribute('aria-expanded') !== 'true') heading.click();
    };
    expand('shadow');
    expand('cam');
    expand('pre');
    for (const button of document.querySelectorAll('.toggle[aria-pressed=true]')) {
      if (['Contact shadow', 'Ground grid', 'Axis gizmo'].includes(button.textContent.trim())) button.click();
    }
  `)
  const snapshots = []
  let previous = ''
  for (const scenario of scenarios) {
    if (scenario === 'authored-orthographic') {
      await call(`const buttons = [...document.querySelectorAll('[data-section=cam] button')];
        for (const label of ['Original coordinates', 'Orthographic']) {
          buttons.find(button => button.textContent.trim() === label).click();
        }`)
    }
    await call(
      'return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))',
    )
    await call(`
      [...document.querySelectorAll('[data-section=pre] button')]
        .find(button => button.textContent.trim() === 'Copy three.js setup').click();
    `)
    const currentSnippet = () => call('return document.querySelector(".look-snippet")?.value ?? ""')
    await until(async () => (await currentSnippet()) !== previous, `${scenario} generated JS setup`)
    const snippet = await currentSnippet()
    const expectedFrame = await call(
      readPixels + 'return pixels(document.querySelector(".viewport-host canvas"));',
    )
    assert(
      expectedFrame.some((channel, i) => i % 4 === 3 && channel === 255),
      'viewer rendered the fixture',
    )
    snapshots.push({ scenario, snippet, expectedFrame })
    previous = snippet
  }

  const clean = join(root, 'three-reference')
  await mkdir(join(clean, 'public'), { recursive: true })
  await Promise.all([
    symlink(
      fileURLToPath(new URL('../node_modules', import.meta.url)),
      join(clean, 'node_modules'),
    ),
    writeFile(join(clean, 'package.json'), JSON.stringify({ private: true, type: 'module' })),
    writeFile(
      join(clean, 'index.html'),
      '<!doctype html><div id="preview"></div><script type="module" src="/main.js"></script>',
    ),
    ...snapshots.map(({ scenario, snippet }) => writeFile(join(clean, scenario + '.js'), snippet)),
    copyFile(fixture, join(clean, 'public', 'handoff.glb')),
    writeFile(
      join(clean, 'main.js'),
      `
      import { mountPreview as previewSpace } from './preview-perspective.js';
      import { mountPreview as authoredSpace } from './authored-orthographic.js';
      import { Vector3, AgXToneMapping, SRGBColorSpace } from 'three';
      ${readPixels}
      window.renderReference = async scenario => {
        const authored = scenario === 'authored-orthographic';
        const mountPreview = authored ? authoredSpace : previewSpace;
        const preview = await mountPreview(document.querySelector('#preview'), '/handoff.glb');
        const { renderer, model, scene, camera, animations } = preview;
        try {
        const mesh = model.getObjectByName('Fixture_panel');
        const key = scene.children.find(object => object.isDirectionalLight);
        const projection = authored
          ? camera.isOrthographicCamera && camera.left < 0 && camera.right > 0 && camera.top > camera.bottom
          : camera.isPerspectiveCamera && camera.fov === 38;
        const correct = projection &&
          renderer.toneMapping === AgXToneMapping && renderer.toneMappingExposure === 1.1 &&
          renderer.outputColorSpace === SRGBColorSpace && !!scene.environment &&
          renderer.shadowMap.enabled && key.intensity === 3.2 && !!key.shadow.map &&
          mesh.castShadow === !authored && mesh.receiveShadow === !authored && !animations.length &&
          mesh.position.toArray().join() === '3,2,-1' &&
          mesh.getWorldPosition(new Vector3()).distanceTo(new Vector3(...(authored ? [3, 2, -1] : [0, 0, 0]))) < 0.00001;
        if (!correct) throw new Error('Exported camera, renderer, shadows, or authored transform did not match');
        preview.render();
        return pixels(renderer.domElement);
        } finally {
          renderer.dispose();
          renderer.forceContextLoss();
          renderer.domElement.remove();
        }
      };
    `,
    ),
  ])
  const config = { root: clean, configFile: false, logLevel: 'error' }
  await build(config)
  const server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } })
  let reference
  try {
    const { port } = server.httpServer.address()
    reference = await startChrome({ binary, root: clean, url: `http://127.0.0.1:${port}`, until })
    await until(
      () => reference.call('return Boolean(window.renderReference)'),
      'standalone three.js page',
    )
    for (const { scenario, expectedFrame } of snapshots) {
      const actualFrame = await reference.call('return window.renderReference(arguments[0])', [
        scenario,
      ])
      assert.equal(actualFrame.length, expectedFrame.length)
      const meanDiff =
        actualFrame.reduce((sum, channel, i) => sum + Math.abs(channel - expectedFrame[i]), 0) /
        actualFrame.length
      assert(
        meanDiff <= 2,
        `${scenario} rendered handoff differs from the viewer (mean RGBA error ${meanDiff.toFixed(3)}/255)`,
      )
      console.log(
        `Independent three.js ${scenario} handoff passed (${meanDiff.toFixed(3)}/255 mean RGBA error).`,
      )
    }
  } finally {
    reference?.close()
    await server.close()
  }
}
