import { fireEvent, render, screen } from '@solidjs/testing-library'
import { describe, expect, it, vi } from 'vitest'
import { createGlbStore } from '../state/store'
import { StatusBar } from './StatusBar'

describe('import diagnostics', () => {
  it('keeps exact local details visible while excluding paths and model names from the opt-in summary', () => {
    const store = createGlbStore()
    store.say('loaded private-model.glb with warnings', 'warning')
    const { container } = render(() => (
      <StatusBar
        store={store}
        diagnostics={[
          {
            code: 'missing-resource',
            subject: '/home/name/private.png',
            message: 'Could not load /home/name/private.png',
          },
          {
            code: 'missing-resource',
            subject: 'private-name.bin',
            message: 'Could not load private-name.bin',
          },
        ]}
      />
    ))
    const details = container.querySelector('details')!
    details.open = true
    expect(screen.getByText('Could not load /home/name/private.png')).toBeVisible()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Shareable summary (no file paths)' }))
    expect(screen.getByRole('textbox', { name: 'Shareable import summary' })).toHaveValue(
      'GLB Viewer import summary\nmissing-resource: 2',
    )
  })
})

describe('status announcements', () => {
  it('defers a browser announcement while a native control owns focus', async () => {
    vi.useFakeTimers()
    const focused = vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    try {
      const store = createGlbStore()
      render(() => <StatusBar store={store} />)
      store.say('exported PNG', 'ok')
      await vi.advanceTimersByTimeAsync(300)
      expect(screen.getByRole('status')).toBeEmptyDOMElement()
      focused.mockReturnValue(true)
      fireEvent(window, new Event('focus'))
      await vi.advanceTimersByTimeAsync(300)
      expect(screen.getByRole('status')).toHaveTextContent('exported PNG')
    } finally {
      focused.mockRestore()
      vi.useRealTimers()
    }
  })
})
