import { t, type Text } from './i18n'
import { createPublicClient, createWalletClient, custom, defineChain, http, numberToHex, type Address, type EIP1193Provider } from 'viem'
import { config } from '../config'

const { network } = config
export const chain = defineChain({
  id: network.chainId, name: network.name,
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: { default: { http: [network.rpcUrl] } },
  blockExplorers: { default: { name: 'OKLink', url: network.explorer } },
  contracts: { multicall3: { address: '0xca11bde05977b3631167028862be2a173976ca11' } },
})
export const publicClient = createPublicClient({ chain, transport: http(network.rpcUrl, { retryCount: 4 }), pollingInterval: 1000 })

export interface WalletOption { id: string; name: string; icon?: string }
const KEY = 'olabs.wallet'
const found = new Map<string, WalletOption & { provider: EIP1193Provider }>()
const listeners = new Set<() => void>()
let account: Address | null = null
let active: EIP1193Provider | null = null
export const onWalletChange = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const emit = () => listeners.forEach((fn) => fn())
const remember = (id: string | null) => { try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY) } catch { /* not persisted */ } }
const remembered = () => { try { return localStorage.getItem(KEY) } catch { return null } }

const accountsChanged = (list: Address[]) => { account = list[0] ?? null; if (!account) remember(null); emit() }
function use(provider: EIP1193Provider, next: Address | null) {
  active?.removeListener?.('accountsChanged', accountsChanged)
  active = provider
  provider.on?.('accountsChanged', accountsChanged)
  account = next
  emit()
}

// Wallets announce themselves (EIP-6963). Come back signed in if we were before.
window.addEventListener('eip6963:announceProvider', (event) => {
  const { info, provider } = (event as CustomEvent<{ info: { rdns: string; name: string; icon: string }; provider: EIP1193Provider }>).detail
  if (found.has(info.rdns)) return
  found.set(info.rdns, { id: info.rdns, name: info.name, icon: /^data:image\//.test(info.icon) ? info.icon : undefined, provider })
  if (!account && remembered() === info.rdns) restore(info.rdns)
})
window.dispatchEvent(new Event('eip6963:requestProvider'))

const legacy = (): (WalletOption & { provider: EIP1193Provider }) | null => {
  const w = window as unknown as { okxwallet?: EIP1193Provider; ethereum?: EIP1193Provider }
  return w.okxwallet ? { id: 'legacy', name: 'OKX Wallet', provider: w.okxwallet } : w.ethereum ? { id: 'legacy', name: t('Browser wallet'), provider: w.ethereum } : null
}
const options = () => { const old = legacy(); return found.size ? [...found.values()] : old ? [old] : [] }
async function restore(id: string) {
  const option = options().find((o) => o.id === id)
  const list = await option?.provider.request({ method: 'eth_accounts' }).catch(() => [])
  if (option && list?.[0]) use(option.provider, list[0])
}
if (remembered() === 'legacy') restore('legacy')

export const wallets = (): WalletOption[] => options().map(({ id, name, icon }) => ({ id, name, icon }))
export const getAccount = () => account

export async function connect(id?: string) {
  const option = options().find((o) => o.id === id) ?? options()[0]
  if (!option) throw new Error(t('No wallet found. Install OKX Wallet or MetaMask.'))
  const list = await option.provider.request({ method: 'eth_requestAccounts' })
  if (!list[0]) throw new Error(t('The wallet did not share an account'))
  use(option.provider, list[0])
  remember(option.id)
  await toNetwork(option.provider)
  return list[0]
}
export async function disconnect() {
  if (viaPrivy()) privy?.signOut()
  remember(null)
  active?.removeListener?.('accountsChanged', accountsChanged)
  active = account = null
  emit()
}

// Privy adds email sign-in and many more wallets. It lives in src/privy.tsx, loads after the page, and
// everything above keeps working if it cannot be reached.
export type SignIn = 'wallet' | 'email'
export interface Privy { open(how: SignIn): void; signOut(): void; exportKey(address: string): Promise<void> }
let privy: Privy | null = null
let settle: (ok: boolean) => void
const loaded = new Promise<boolean>((done) => { settle = done })
/** Called by Privy whenever it is ready, or with nothing when it will not be. */
export function setPrivy(next: Privy | null) { privy = next; settle(Boolean(next)) }
/** How the person signed in through Privy, and with which address. */
export const viaPrivy = () => { const [, how, address] = remembered()?.match(/^privy:(wallet|email):(.*)$/) ?? []; return how ? { how: how as SignIn, address } : null }
export function useFromPrivy(how: SignIn, provider: EIP1193Provider, address: Address) {
  remember(`privy:${how}:${address}`)
  use(provider, address)
}
export const signIn = {
  /** False if it has not loaded within six seconds of opening the page. */
  ready: async () => Boolean(privy) || Promise.race([loaded, new Promise<boolean>((done) => setTimeout(() => done(Boolean(privy)), Math.max(0, 6000 - performance.now())))]),
  open: (how: SignIn) => privy?.open(how),
  /** Only wallets made by Privy have a key it can show. */
  exportKey: () => (viaPrivy()?.how === 'email' && account && privy ? () => privy!.exportKey(account!) : null),
}

async function toNetwork(provider: EIP1193Provider) {
  const chainId = numberToHex(network.chainId)
  if (Number(await provider.request({ method: 'eth_chainId' })) === network.chainId) return
  try {
    await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] })
  } catch (e) {
    if ((e as { code?: number }).code === 4001) throw e
    await provider.request({ method: 'wallet_addEthereumChain', params: [{ chainId, chainName: network.name, nativeCurrency: chain.nativeCurrency, rpcUrls: [network.rpcUrl], blockExplorerUrls: [network.explorer] }] })
  }
  if (Number(await provider.request({ method: 'eth_chainId' })) !== network.chainId) throw new Error(t('Switch your wallet to {0} first', network.name))
}

export async function signer() {
  if (!active || !account) throw new Error(t('Connect a wallet first'))
  await toNetwork(active)
  return createWalletClient({ account, chain, transport: custom(active) })
}

const reasons: Record<string, Text> = {
  TooLittleOut: 'The price moved too much. Try again.',
  Expired: 'That took too long. Try again.',
  Paused: 'New launches are paused.',
  BadPair: 'This trading pair is not available.',
  BadInput: 'Some of the launch details were not accepted.',
  NothingToDo: 'There are no fees to buy back yet.',
}
/** Turns wallet and contract errors into something a person can act on. */
export function explain(e: unknown): Error {
  const text = `${(e as { message?: string })?.message ?? e}`
  let cause = e as { code?: number; name?: string; cause?: unknown; data?: { errorName?: string } } | undefined
  for (; cause; cause = cause.cause as typeof cause) {
    if (cause.code === 4001 || cause.name === 'UserRejectedRequestError') return new Error(t('Cancelled in your wallet'))
    const name = cause.data?.errorName
    if (name && reasons[name]) return new Error(t(reasons[name]))
  }
  if (/insufficient funds|exceeds the balance|OutOfFund/i.test(text)) return new Error(t('Not enough OKB for the amount plus network fees'))
  if (/HTTP request failed|fetch failed|timed out|rate limit/i.test(text)) return new Error(t('Could not reach {0}. Try again.', network.name))
  return new Error((e as { shortMessage?: string })?.shortMessage ?? text)
}
