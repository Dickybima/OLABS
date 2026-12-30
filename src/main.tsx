import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/onest/index.css'
import './styles.css'
import App from './App'

// Left by the reload in index.html.
if (location.search.includes('retry=')) history.replaceState(null, '', location.pathname + location.hash)

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>,
)
