import assert from 'node:assert/strict'

export async function verifyExports({ call, until, waitStatus }) {
  const viewportWidth = await call(`
    window.probeExports = {};
    window.originalLinkClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download) return window.originalLinkClick.call(this);
      const kind = this.download.split('.').at(-1);
      window.probeExports[kind] = fetch(this.href).then(response => response.arrayBuffer());
    };
    const section = document.querySelector('[data-section=loop]');
    if (section.querySelector('.section-heading').getAttribute('aria-expanded') !== 'true') {
      section.querySelector('.section-heading').click();
    }
    const controls = section.querySelectorAll('input[type=range]');
    for (const [input, setting] of [[controls[0], '4'], [controls[2], '160']]) {
      input.value = setting;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return document.querySelector('.viewport-host').clientWidth;
  `)
  assert(viewportWidth >= 160)
  try {
    for (const [type, label, frames] of [
      ['png', 'Export PNG', 1],
      ['gif', 'GIF', 4],
      ['webp', 'WebP', 4],
    ]) {
      const dimensions = await call(
        `
        const [type, label] = arguments;
        const host = document.querySelector('.viewport-host');
        if (type === 'png') {
          [...document.querySelectorAll('.shell-header button')].find(button => button.textContent.trim() === label).click();
          const scale = Math.min(3, Math.min(devicePixelRatio, 2) * 2);
          return [Math.floor(host.clientWidth * scale), Math.floor(host.clientHeight * scale)];
        }
        const section = document.querySelector('[data-section=loop]');
        [...section.querySelectorAll('button')].find(button => button.textContent.trim() === label).click();
        section.querySelector('.loop-export-btn').click();
        return [160, Math.max(2, Math.round(160 / (host.clientWidth / host.clientHeight)))];
      `,
        [type, label],
      )
      await waitStatus(type === 'png' ? 'exported PNG' : `exported 4-frame ${label}`)
      await until(
        () => call('return Boolean(window.probeExports[arguments[0]])', [type]),
        'encoded ' + type,
      )
      const info = await call(
        `return (async type => {
        const data = await window.probeExports[type];
        const decoder = new ImageDecoder({ data, type: 'image/' + type });
        try {
          await decoder.tracks.ready;
          const frames = decoder.tracks.selectedTrack.frameCount;
          const { image } = await decoder.decode({ frameIndex: frames - 1 });
          const result = [image.codedWidth, image.codedHeight, frames];
          image.close();
          return result;
        } finally { decoder.close(); }
      })(arguments[0]);`,
        [type],
      )
      assert.deepEqual(info, [...dimensions, frames], type + ' dimensions and frame count')
    }
    console.log(
      'Browser image export passed (decoded PNG, GIF, and WebP with expected dimensions and frame counts).',
    )
  } finally {
    await call(
      'HTMLAnchorElement.prototype.click = window.originalLinkClick; delete window.originalLinkClick; delete window.probeExports;',
    )
  }
}
