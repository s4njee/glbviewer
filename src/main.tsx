import { render } from 'solid-js/web'
import App from './App'
import './styles/fonts.css'
import './styles/tokens.css'
import './styles/globals.css'
import './styles/controls.css'

const root = document.getElementById('root')
if (!root) throw new Error('root element not found')

render(() => <App />, root)
