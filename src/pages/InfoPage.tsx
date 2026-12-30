import type { ReactNode } from 'react'
import { useTitle } from '../lib/hooks'
import { locale, t } from '../lib/i18n'

const updated = new Date(2026, 11, 30)

export const Page = ({ title, dated, children }: { title: string; dated?: boolean; children: ReactNode }) => {
  useTitle(title)
  return <main className="wrap page info"><h1>{title}</h1>{dated && <p className="muted">{t('Last updated {0}', updated.toLocaleDateString(locale(), { dateStyle: 'long' }))}</p>}{children}</main>
}
export const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
