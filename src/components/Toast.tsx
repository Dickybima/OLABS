import { t } from '../lib/i18n'
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

const Context = createContext<(message: string) => void>(() => {})
export const useToast = () => useContext(Context)
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : t('Something went wrong'))

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('')
  const timer = useRef(0)
  const show = useCallback((text: string) => {
    setMessage(text)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(''), 4000)
  }, [])
  return (
    <Context.Provider value={show}>
      {children}
      <div className="toast-region" role="status">{message && <div className="toast">{message}</div>}</div>
    </Context.Provider>
  )
}
