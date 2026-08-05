import './controls-dev.css'

// Visual reference page for the restyled native controls (Story 0.7). Renders
// every control state for manual comparison against the design screenshots.
// Reached via /src/dev/controls.html in the dev server.

export function ControlsDevPage() {
  return (
    <main class="controls-dev">
      <h1>Control reference</h1>

      <section>
        <h2>Range inputs</h2>
        <label>
          default
          <input type="range" min="0" max="100" value="38" />
        </label>
        <label>
          hover (thumb turns accent)
          <input type="range" min="0" max="100" value="62" class="hover-demo" />
        </label>
        <label>
          focused
          <input type="range" min="0" max="100" value="15" class="focus-demo" />
        </label>
      </section>

      <section>
        <h2>Color inputs</h2>
        <label>
          swatch
          <input type="color" value="#ffffff" />
        </label>
        <label>
          swatch 2
          <input type="color" value="#eef3fa" />
        </label>
        <label>
          focused
          <input type="color" value="#5b8ff9" class="focus-demo" />
        </label>
      </section>

      <section class="scroll-demo">
        <h2>Scrollbar</h2>
        <div class="scroll-box">
          <p>thin scrollbar</p>
          <p>scrolling content</p>
          <p>scrolling content</p>
          <p>scrolling content</p>
          <p>scrolling content</p>
          <p>scrolling content</p>
          <p>scrolling content</p>
          <p>scrolling content</p>
          <p>scrolling content</p>
          <p>scrolling content</p>
          <p>scrolling content</p>
        </div>
      </section>
    </main>
  )
}

export default ControlsDevPage
