import { createRoot } from 'react-dom/client'
import { App } from './App'
import { startTheme } from './theme'
import './styles/base.css'
import './styles/componentes.css'
import './styles/telas.css'

startTheme()
createRoot(document.getElementById('root')!).render(<App />)
