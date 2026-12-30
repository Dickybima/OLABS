/** Everything you are likely to change when picking a network or rebranding. */
export type PairingGroup = 'Crypto' | 'Stocks'
export interface Pairing {
  symbol: string
  name: string
  group: PairingGroup
  /** Zero address means the native coin. */
  address: string
  /**
   * Stock balances change on their own after dividends and splits, which breaks trading pools.
   * Pools must hold this wrapped (ERC-4626) version instead.
   */
  poolAddress?: string
  decimals: number
  color: string
  /** Sample price used by the demo adapter only. */
  demoUsd: number
}

const env = import.meta.env
/** Filled in after deploying at /deploy. While empty, the site runs on simulated data. */
const contracts = { launchpad: env.VITE_LAUNCHPAD ?? '', router: env.VITE_ROUTER ?? '' }

export const config = {
  brand: 'OLABS',
  /** Public ID of the app at dashboard.privy.io. Every domain the site runs on must be allowed there. */
  privyAppId: 'cmy9jug77017x0gkztt2b6tle',
  /** Full link to the X (Twitter) profile. The footer link appears once this is set. */
  twitter: 'https://x.com/olabsdotfun',
  network: { name: 'X Layer', chainId: 196, rpcUrl: env.VITE_RPC_URL ?? 'https://rpc.xlayer.tech', explorer: 'https://www.oklink.com/x-layer' },
  contracts,
  /** Coins left out of lists, search, the ticker and totals. They still open by direct link, so holders can sell. */
  /** The project's own coin. Matched by address, so a copy of its name or picture never gets the badge. */
  officialCoin: '0xA1a6d77fbDE7347FEE92Bd9797F86F120fB988Bd',
  hiddenCoins: ['0x5cfe043B48defd98e404B98F6C626189661F6c51'],
  uniswap: { poolManager: '0x360e68faccca8ca495c1b759fd9eee466db9fb32', quoter: '0x8928074ca1b241d8ec02815881c1af11e8bc5219', stateView: '0x76fd297e2d437cd7f76d50f01afe6160f86e9990' },
  demo: !contracts.launchpad || !contracts.router,
  totalSupply: 1_000_000_000,
  startingMarketCapUsd: 3_000,
  /** Shown to users. The amount charged is set in the contract, as are the fees below. */
  launchFee: { amount: 0, symbol: 'OKB' },
  /** Trading fee = creator fee + platform fee + whatever extra the creator adds. */
  creatorFeePercent: 0.7,
  platformFeePercent: 0.3,
  maxExtraFeePercent: 5,
  /** Largest share of supply the creator can take with the opening buy. */
  maxOpeningBuyPercent: 10,
  /** A trade is cancelled if it would return this much less than quoted. */
  slippagePercent: 3,
  vestingLabel: '1 year' as const,
  maxImageMb: 5,
}

/**
 * Checked on X Layer mainnet on 30 Dec 2026 (symbol, decimals and supply read from each contract).
 * Crypto: github.com/okx/xlayer-tokenlist, except USDC, which is Circle's newer native contract.
 * Stocks: api.xstocks.fi.
 */
export const pairings: Pairing[] = [
  { symbol: 'OKB', name: 'OKB', group: 'Crypto', address: '0x0000000000000000000000000000000000000000', decimals: 18, color: '#3a3a3a', demoUsd: 100 },
  { symbol: 'USDT0', name: 'USD₮0', group: 'Crypto', address: '0x779Ded0c9e1022225f8E0630b35a9b54bE713736', decimals: 6, color: '#1a8a6c', demoUsd: 1 },
  { symbol: 'USDC', name: 'USD Coin', group: 'Crypto', address: '0xB6CEceAB302E2E4948951eE7843FC24E92933061', decimals: 6, color: '#2775ca', demoUsd: 1 },
  { symbol: 'USDG', name: 'Global Dollar', group: 'Crypto', address: '0x4ae46a509F6b1D9056937BA4500cb143933D2dc8', decimals: 6, color: '#4d7c0f', demoUsd: 1 },
  { symbol: 'xBTC', name: 'OKX Wrapped BTC', group: 'Crypto', address: '0xb7C00000bcDEeF966b20B3D884B98E64d2b06b4f', decimals: 8, color: '#c96a00', demoUsd: 90000 },
  { symbol: 'xETH', name: 'OKX Wrapped ETH', group: 'Crypto', address: '0xE7B000003A45145decf8a28FC755aD5eC5EA025A', decimals: 18, color: '#5a73dc', demoUsd: 3000 },
  { symbol: 'xSOL', name: 'OKX Wrapped SOL', group: 'Crypto', address: '0x505000008de8748dbd4422ff4687a4fc9beba15b', decimals: 9, color: '#7a4fe0', demoUsd: 150 },
  { symbol: 'AAPLx', name: 'Apple', group: 'Stocks', address: '0x9d275685dc284c8eb1c79f6aba7a63dc75ec890a', poolAddress: '0x943bf64d566c32a2bcd41ac92fb63c111cc9de8f', decimals: 18, color: '#62656c', demoUsd: 250 },
  { symbol: 'NVDAx', name: 'NVIDIA', group: 'Stocks', address: '0xc845b2894dbddd03858fd2d643b4ef725fe0849d', poolAddress: '0xa8ddb5cd96b5222afe198316e9a57caa642850d5', decimals: 18, color: '#5a8a00', demoUsd: 180 },
  { symbol: 'TSLAx', name: 'Tesla', group: 'Stocks', address: '0x8ad3c73f833d3f9a523ab01476625f269aeb7cf0', poolAddress: '0xc3fdbe3a68ee5de461d30415a8165cf9aefe1171', decimals: 18, color: '#cc2030', demoUsd: 400 },
  { symbol: 'MSFTx', name: 'Microsoft', group: 'Stocks', address: '0x5621737f42dae558b81269fcb9e9e70c19aa6b35', poolAddress: '0x166fbe68274b6a47e025f4ba17388c539f1fa1d0', decimals: 18, color: '#0f6cbd', demoUsd: 480 },
  { symbol: 'AMZNx', name: 'Amazon', group: 'Stocks', address: '0x3557ba345b01efa20a1bddc61f573bfd87195081', poolAddress: '0x910cabde3eba7fc1ce64fd14bd680b9f60fa0f90', decimals: 18, color: '#b45f06', demoUsd: 230 },
  { symbol: 'GOOGLx', name: 'Alphabet', group: 'Stocks', address: '0xe92f673ca36c5e2efd2de7628f815f84807e803f', poolAddress: '0xf8c5308f80e459bb53d9ebe689854d9cbb2caa6f', decimals: 18, color: '#1a73e8', demoUsd: 300 },
  { symbol: 'METAx', name: 'Meta', group: 'Stocks', address: '0x96702be57cd9777f835117a809c7124fe4ec989a', poolAddress: '0xe840946ffebcd66b7c4e95095effafadfa0d0e56', decimals: 18, color: '#0866ff', demoUsd: 650 },
  { symbol: 'SPYx', name: 'S&P 500', group: 'Stocks', address: '0x90a2a4c76b5d8c0bc892a69ea28aa775a8f2dd48', poolAddress: '0xe7e553cd128f0011777323a0b44a7b96ea1cb540', decimals: 18, color: '#9b1c31', demoUsd: 680 },
  { symbol: 'QQQx', name: 'Nasdaq 100', group: 'Stocks', address: '0xa753a7395cae905cd615da0b82a53e0560f250af', poolAddress: '0x4c1ae29c159838fc1b224636e28e086eb69101f7', decimals: 18, color: '#0e7490', demoUsd: 620 },
  { symbol: 'COINx', name: 'Coinbase', group: 'Stocks', address: '0x364f210f430ec2448fc68a49203040f6124096f0', poolAddress: '0x44c7ed7ffdf8465c9d27f60aec845eed3d49d56e', decimals: 18, color: '#0052ff', demoUsd: 250 },
  { symbol: 'MSTRx', name: 'MicroStrategy', group: 'Stocks', address: '0xae2f842ef90c0d5213259ab82639d5bbf649b08e', poolAddress: '0x30987adf0b11dc698438a99ba04ec3a1ab2c7eab', decimals: 18, color: '#c2410c', demoUsd: 160 },
  { symbol: 'CRCLx', name: 'Circle', group: 'Stocks', address: '0xfebded1b0986a8ee107f5ab1a1c5a813491deceb', poolAddress: '0xb11134f14d5b94db60d4599dfdc3bf1bba2150e8', decimals: 18, color: '#6d5bd0', demoUsd: 80 },
  { symbol: 'HOODx', name: 'Robinhood', group: 'Stocks', address: '0xe1385fdd5ffb10081cd52c56584f25efa9084015', poolAddress: '0x59801175a9b2248f9bf4ba7f82e17045c4672ec8', decimals: 18, color: '#15803d', demoUsd: 120 },
]

export const explorerUrl = (address: string) => `${config.network.explorer}/address/${address}`
export const getPairing = (symbol: string) => pairings.find((p) => p.symbol === symbol) ?? pairings[0]

export const isAddress = (value: string) => /^0x[0-9a-fA-F]{40}$/.test(value.trim())
