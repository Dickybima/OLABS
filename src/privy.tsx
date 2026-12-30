import { getEmbeddedConnectedWallet, PrivyProvider, useConnectWallet, useCreateWallet, useExportWallet, useLogin, usePrivy, useWallets, type ConnectedWallet } from '@privy-io/react-auth'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Address, EIP1193Provider } from 'viem'
import { config } from './config'
import { t, useLang } from './lib/i18n'
import { chain, disconnect, getAccount, setPrivy, useFromPrivy, viaPrivy, type SignIn } from './lib/wallet'

const adopt = async (how: SignIn, wallet: ConnectedWallet) => useFromPrivy(how, (await wallet.getEthereumProvider()) as EIP1193Provider, wallet.address as Address)

/** Passes what Privy knows about wallets on to src/lib/wallet.ts, which the rest of the site uses. */
function Bridge() {
  const { ready, authenticated, logout } = usePrivy()
  const { wallets, ready: walletsReady } = useWallets()
  const { exportWallet } = useExportWallet()
  const { createWallet } = useCreateWallet()
  const wanted = useRef(false)
  const { connectWallet } = useConnectWallet({ onSuccess: ({ wallet }) => { if (wallet.type === 'ethereum') adopt('wallet', wallet as ConnectedWallet) } })
  const { login } = useLogin({ onComplete: ({ wasAlreadyAuthenticated }) => { if (!wasAlreadyAuthenticated) wanted.current = true } })
  const own = getEmbeddedConnectedWallet(wallets)

  useEffect(() => {
    if (!ready) return
    setPrivy({
      open(how) {
        if (how === 'wallet') return connectWallet()
        if (!authenticated) return login({ loginMethods: ['email'] })
        if (own) return void adopt('email', own)
        wanted.current = true
        createWallet().catch(() => { wanted.current = false })
      },
      signOut: () => { if (authenticated) logout() },
      exportKey: (address) => exportWallet({ address }),
    })
  })

  // Come back signed in after a reload, and follow the wallet when it switches account or goes away.
  useEffect(() => {
    if (!ready || !walletsReady) return
    if (wanted.current && own) { wanted.current = false; adopt('email', own); return }
    const last = viaPrivy()
    if (!last) return
    const others = wallets.filter((w) => w !== own && !w.walletClientType.startsWith('privy'))
    const next = last.how === 'email' ? (authenticated ? own : null) : others.find((w) => w.address === last.address) ?? others[0]
    if (next) { if (next.address !== getAccount()) adopt(last.how, next) }
    else if (getAccount() && !(last.how === 'email' && authenticated)) disconnect()
  }, [ready, walletsReady, authenticated, wallets, own])

  return null
}

const theme = (): 'dark' | 'light' => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

function Root() {
  useLang()
  const [mode, setMode] = useState(theme)
  useEffect(() => {
    const watch = new MutationObserver(() => setMode(theme))
    watch.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    return () => watch.disconnect()
  }, [])
  return (
    <PrivyProvider appId={config.privyAppId} config={{
      appearance: {
        theme: mode === 'dark' ? '#0b0b0b' : 'light', accentColor: mode === 'dark' ? '#8b45ff' : '#7a2ff2', logo: '/favicon.svg', landingHeader: t('Connect to {0}', config.brand),
        // The last entry shows a QR code for any other phone wallet.
        walletList: ['okx_wallet', 'metamask', 'detected_ethereum_wallets', 'bitget_wallet', 'binance', 'rainbow', 'wallet_connect_qr'], walletChainType: 'ethereum-only',
      },
      supportedChains: [chain], defaultChain: chain,
      embeddedWallets: { ethereum: { createOnLogin: 'all-users' } },
      legal: { termsAndConditionsUrl: `${location.origin}/terms`, privacyPolicyUrl: `${location.origin}/privacy` },
      intl: { defaultCountry: 'US', textLocalization: {
        'connectWallet.connectYourWallet': t('Connect a wallet'), 'connectWallet.connectToAccount': t('Connect to {0}', config.brand), 'connectWallet.selectYourWallet': t('Choose a wallet'), 'connectWallet.waitingForWallet': t('Waiting for {0}…', '{walletName}'), 'connectWallet.retry': t('Try again'),
      } },
    }}><Bridge /></PrivyProvider>
  )
}

const host = document.body.appendChild(document.createElement('div'))
createRoot(host, { onUncaughtError: () => setPrivy(null) }).render(<Root />)
