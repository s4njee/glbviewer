import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { TextDecoder } from 'node:util'
import { unzipSync } from 'three/addons/libs/fflate.module.js'

export async function verifyReviewWorkflows({ call, drop, until, waitStatus, files, root }) {
  const path = join(root, 'review-camera.gltf')
  const model = JSON.parse(await readFile(files.model))
  model.nodes.push(
    { name: 'Art Camera', camera: 0, translation: [0, 1, 5] },
    {
      name: 'Art Light',
      translation: [1, 2, 3],
      extensions: { KHR_lights_punctual: { light: 0 } },
    },
  )
  model.scenes[0].nodes.push(1, 2)
  model.cameras = [{ type: 'perspective', perspective: { yfov: 0.6, znear: 0.01, zfar: 60 } }]
  model.extensionsUsed.push('KHR_lights_punctual')
  model.extensions = { KHR_lights_punctual: { lights: [{ type: 'point', intensity: 3 }] } }
  await writeFile(path, JSON.stringify(model))
  const sources = [
    [path, 'review-camera.gltf', 'project/models/review-camera.gltf'],
    [files.geometry, 'panel.bin', 'project/geometry/panel.bin'],
    [files.texture, 'café chip.png', 'project/textures/café chip.png'],
  ]
  await drop(...sources)
  await waitStatus('loaded review-camera.gltf')
  await call(`
    const expand = (name) => {
      const heading = document.querySelector('[data-section=' + name + '] .section-heading');
      if (heading.getAttribute('aria-expanded') === 'false') heading.click();
    };
    for (const name of ['env', 'cam', 'light']) expand(name);
    window.reviewDownloads = {};
    window.clickBeforeReview = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download) return window.clickBeforeReview.call(this);
      window.reviewDownloads[this.download.split('.').at(-1)] = fetch(this.href).then(response => response.arrayBuffer());
    };
    const width = 64, height = 32;
    const header = new TextEncoder().encode('#?RADIANCE\\nFORMAT=32-bit_rle_rgbe\\n\\n-Y 32 +X 64\\n');
    const bytes = new Uint8Array(header.length + height * 12);
    bytes.set(header);
    for (let y = 0; y < height; y++) bytes.set([2,2,0,width,128+width,140,128+width,40+y,128+width,32,128+width,131], header.length + y*12);
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], 'probe.hdr'));
    const picker = document.querySelector('.project-environment input[type=file]');
    picker.files = transfer.files;
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  `)
  try {
    await waitStatus('loaded environment probe.hdr')
    await call(`
      const find = (root, name) => [...root.querySelectorAll('button')].find(button => button.textContent.trim() === name);
      const env = document.querySelector('[data-section=env]');
      find(env, 'Studio cyc').click();
      const handoff = env.querySelector('.project-environment-path input');
      handoff.value = './lighting/probe.hdr'; handoff.dispatchEvent(new Event('change', { bubbles: true }));
      const camera = document.querySelector('[data-section=cam]');
      const bookmark = camera.querySelector('.camera-bookmarks input');
      bookmark.value = 'Orbit proof'; bookmark.dispatchEvent(new Event('input', { bubbles: true }));
      find(camera, 'Save orbit view').click();
      const picker = camera.querySelector('select');
      picker.value = picker.options[1].value; picker.dispatchEvent(new Event('change', { bubbles: true }));
      const lighting = document.querySelector('[data-section=light]');
      find(lighting, 'Viewer rig').click();
      find(lighting, 'Model lights (1)').click();
      const still = document.querySelector('.review-still');
      still.open = true;
      const set = (node, value, type) => { node.value = value; node.dispatchEvent(new Event(type, { bubbles: true })); };
      set(still.querySelector('select'), 'exact', 'change');
      const [width, height] = still.querySelectorAll('input[type=number]');
      set(width, '173', 'input'); set(height, '149', 'input');
      const clip = [...still.querySelectorAll('select')].at(-1);
      set(clip, '1', 'change'); set([...still.querySelectorAll('input[type=number]')].at(-1), '0.25', 'input');
      find(still, 'Save review PNG').click();
    `)
    await waitStatus('exported review PNG at 173×149')
    const sample = () =>
      call(`return (async () => {
      const blob = new Blob([await window.reviewDownloads.png], { type: 'image/png' });
      const image = await createImageBitmap(blob);
      const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
      const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0); image.close();
      return [canvas.width, canvas.height, ...ctx.getImageData(0, 0, 1, 1).data];
    })()`)
    const rendered = await sample()
    assert.deepEqual(rendered.slice(0, 2), [173, 149])
    assert.equal(rendered[5], 255, 'studio cyc fills the image corners')
    await call(`
      const still = document.querySelector('.review-still');
      const bg = still.querySelectorAll('select')[1]; bg.value = 'transparent'; bg.dispatchEvent(new Event('change',{bubbles:true}));
      [...still.querySelectorAll('button')].find(button => button.textContent === 'Save review PNG').click();`)
    await until(async () => (await sample())[5] === 0, 'transparent review corner')
    await call(`
      const still = document.querySelector('.review-still');
      [...still.querySelectorAll('button')].find(button => button.textContent.trim() === 'Bundle image and look/view JSON').click();
      [...still.querySelectorAll('button')].find(button => button.textContent === 'Save review PNG').click();`)
    await waitStatus('exported review PNG at 173×149 with JSON')
    const zipped = Buffer.from(
      await call(
        `return (async () => btoa(String.fromCharCode(...new Uint8Array(await window.reviewDownloads.zip))))()`,
      ),
      'base64',
    )
    const exported = unzipSync(zipped)
    assert(Object.keys(exported).some((name) => name.endsWith('.png')))
    assert.deepEqual(JSON.parse(new TextDecoder().decode(exported['review.json'])).capture, {
      kind: 'still',
      width: 173,
      height: 149,
      presentation: { background: 'transparent', overlays: false },
      sample: { clip: 'Lift', time: 0.25 },
    })

    await call(`
      const session = document.querySelector('.review-sessions'); session.open = true;
      [...session.querySelectorAll('button')].find(button => button.textContent === 'Save review session').click();`)
    await waitStatus('saved portable review session').catch(async (error) => {
      const details =
        await call(`return { status: document.querySelector('.footer-msg')?.textContent,
        reference: document.querySelector('.review-sessions input[type=text]')?.value }`)
      throw new Error(`${error.message}. ${JSON.stringify(details)}`)
    })
    const session = await call(
      `return (async () => JSON.parse(new TextDecoder().decode(await window.reviewDownloads.json)))()`,
    )
    assert.equal(session.bookmarks[0].name, 'Orbit proof')
    assert.deepEqual(session.lights, { studio: false, authored: true })
    assert.equal(session.environment, './lighting/probe.hdr')
    assert.match(session.authoredCamera, /^scene\.children\[1\]/)
    assert.equal(session.model, 'review-camera.gltf')
    await call(
      `
      const transfer = new DataTransfer();
      transfer.items.add(new File([JSON.stringify(arguments[0])], 'art-review.session.json'));
      const picker = document.querySelector('.review-sessions input[aria-label="Session JSON file"]');
      picker.files = transfer.files; picker.dispatchEvent(new Event('change', { bubbles: true }));`,
      [session],
    )
    await waitStatus('session loaded — locate the model')
    const data = await Promise.all(
      sources.map(async ([path, name, relative]) => [
        (await readFile(path)).toString('base64'),
        name,
        relative,
      ]),
    )
    await call(
      `
      const transfer = new DataTransfer();
      for (const [bytes, name, path] of arguments[0]) {
        const file = new File([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))], name);
        Object.defineProperty(file, 'webkitRelativePath', { value: path }); transfer.items.add(file);
      }
      const picker = document.querySelector('.review-sessions input[aria-label="Relink project files"]');
      picker.files = transfer.files; picker.dispatchEvent(new Event('change',{bubbles:true}));`,
      [data],
    )
    await waitStatus('session restored — relink the HDR')
    assert.equal(
      await call(
        `return [...document.querySelectorAll('.camera-bookmark button')].some(button => button.textContent === 'Orbit proof')`,
      ),
      true,
    )
    assert.equal(
      await call(
        `return Boolean([...document.querySelectorAll('.review-sessions button')].find(button => button.textContent === 'Relink HDR environment'))`,
      ),
      true,
    )
    const exr = await readFile(
      new URL('../tests/fixtures/lighting/test-gradient.exr', import.meta.url),
    )
    await call(
      `
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(atob(arguments[0]), c => c.charCodeAt(0))], 'test-gradient.exr'));
      const picker = document.querySelector('.review-sessions input[aria-label="Relink HDR environment file"]');
      picker.files = transfer.files; picker.dispatchEvent(new Event('change',{bubbles:true}));`,
      [exr.toString('base64')],
    )
    await waitStatus('session environment restored')
    assert.equal(
      await call(
        `return document.querySelector('[data-section=env] .project-environment-path input')?.value`,
      ),
      './test-gradient.exr',
    )
    console.log(
      'Review workflows passed (HDR, authored cameras and lights, exact alpha/opaque PNGs, session bookmark and relink).',
    )
  } finally {
    await call(
      'HTMLAnchorElement.prototype.click = window.clickBeforeReview; delete window.reviewDownloads',
    )
  }
}
