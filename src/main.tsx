import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/onest/index.css'
import './styles.css'
import App from './App'
import { config } from './config'
import { setPrivy } from './lib/wallet'

// Left by the reload in index.html.
if (location.search.includes('retry=')) history.replaceState(null, '', location.pathname + location.hash)

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>,
)

// In its own root, so a problem in it cannot take the site down.
if (!config.demo) import('./privy').catch(() => setPrivy(null))
