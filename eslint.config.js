import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import solid from 'eslint-plugin-solid'
import glbPlugin from './eslint/glb-plugin.cjs'

const noThreeOutsideViewer = {
  name: 'glb/boundary/no-three-outside-viewer',
  files: ['src/**/*.{ts,tsx}'],
  ignores: ['src/viewer/**', 'src/**/*.test.{ts,tsx}'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: 'three',
            message: 'three must only be imported inside src/viewer/ (plan decision D6).',
          },
          {
            name: 'three/examples',
            message: 'three addons must only be imported inside src/viewer/ (plan decision D6).',
          },
        ],
        patterns: [
          {
            group: ['three/*', 'three/examples/*'],
            message: 'three imports are restricted to src/viewer/ (plan decision D6).',
          },
        ],
      },
    ],
  },
}

const noSolidInsideViewer = {
  name: 'glb/boundary/no-solid-inside-viewer',
  files: ['src/viewer/**/*.{ts,tsx}'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: 'solid-js',
            message:
              'src/viewer/** must stay framework-free; it may not import solid-js (plan decisions D2 and D7).',
          },
        ],
        patterns: [
          {
            group: ['solid-js/*'],
            message:
              'src/viewer/** must stay framework-free; it may not import solid-js (plan decisions D2 and D7).',
          },
        ],
      },
    ],
  },
}

export default tseslint.config(
  {
    ignores: [
      'dist',
      'node_modules',
      'public/draco',
      'public/basis',
      'public-release',
      'vendor/basis/*.js',
      'design_handoff_glb_viewer',
      'src-tauri',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  solid.configs['flat/recommended'],
  {
    name: 'glb/node-scripts',
    files: ['eslint/**/*.cjs', 'scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        URL: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        AbortSignal: 'readonly',
        WebSocket: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        structuredClone: 'readonly',
        module: 'readonly',
        process: 'readonly',
        require: 'readonly',
      },
    },
  },
  {
    name: 'glb/local-plugin',
    files: ['src/ui/**/*.{ts,tsx}'],
    ignores: ['src/ui/**/*.test.{ts,tsx}'],
    plugins: {
      glb: glbPlugin,
    },
    rules: {
      'glb/no-literal-color': 'error',
    },
  },
  noThreeOutsideViewer,
  noSolidInsideViewer,
  {
    name: 'glb/tests',
    files: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'solid/reactivity': 'off',
    },
  },
)
