import { getLang, t } from './i18n'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { config } from '../config'
import { adapter } from './adapter'

export const useAccount = () => useSyncExternalStore(adapter.subscribe, adapter.account)

interface Result<T> { data?: T; error?: string; reload: () => void }

/** Loads from the adapter, and again whenever the adapter reports a change. */
export function useLoad<T>(load: () => Promise<T>, key: string): Result<T> {
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key })
  const [version, setVersion] = useState(0)
  const latest = useRef(load)
  latest.current = load
  useEffect(() => adapter.subscribe(() => setVersion((v) => v + 1)), [])
  useEffect(() => {
    let active = true
    latest.current().then(
      (data) => active && setState({ key, data }),
      (e: unknown) => active && setState({ key, error: e instanceof Error ? e.message : t('Something went wrong') }),
    )
    return () => { active = false }
  }, [key, version])
  const reload = () => setVersion((v) => v + 1)
  return state.key === key ? { data: state.data, error: state.error, reload } : { reload }
}

export function useTitle(title?: string) {
  const lang = getLang()
  useEffect(() => { document.title = title ? `${title} – ${config.brand}` : `${config.brand} – ${t('Launch, trade, earn')}` }, [title, lang])
}
