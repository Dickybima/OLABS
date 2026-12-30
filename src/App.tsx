import { t, useLang } from './lib/i18n'
import { lazy, Suspense, useEffect } from 'react'
import { Link, Route, Routes, useLocation } from 'react-router-dom'
import { Footer, Header, Ticker } from './components/Layout'
import LogoObject from './components/LogoObject'
import { ToastProvider } from './components/Toast'
import { useTitle } from './lib/hooks'
import CoinPage from './pages/CoinPage'
import Create from './pages/Create'
import Home from './pages/Home'
import { Docs, Privacy, Terms } from './pages/Info'
import Profile from './pages/Profile'

const Deploy = lazy(() => import('./pages/Deploy'))

function NotFound() {
  useTitle(t('Page not found'))
  return <main className="wrap empty tall"><h1>{t('Page not found')}</h1><Link className="btn" to="/">{t('Back to coins')}</Link></main>
}

export default function App() {
  const { pathname } = useLocation()
  useLang()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return (
    <ToastProvider>
      <Ticker />
      <div className="stage">
        {!['/', '/docs', '/terms', '/privacy'].includes(pathname) && <LogoObject className="logo-object" />}
        <Header />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/create" element={<Create />} />
          <Route path="/coin/:address" element={<CoinPage />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/docs" element={<Docs />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/deploy" element={<Suspense><Deploy /></Suspense>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </div>
      <Footer />
    </ToastProvider>
  )
}
