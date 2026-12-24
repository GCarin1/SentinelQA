import { createRoot } from 'react-dom/client'
import { App } from './App'
import { startTheme } from './theme'
import './styles/base.css'
import './styles/componentes.css'
import './styles/telas.css'

// O que quebra na tela só aparecia no console, que ninguém vê.
const log = (error: unknown) => void window.sentinel.logError(error instanceof Error ? error.message : String(error), error instanceof Error ? (error.stack ?? '') : '').catch(() => {})
window.addEventListener('error', ({ error, message }) => log(error ?? message))
window.addEventListener('unhandledrejection', ({ reason }) => log(reason))

startTheme()
createRoot(document.getElementById('root')!).render(<App />)
