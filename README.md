# OLABS

Launchpad for X Layer: launch a coin, trade it against crypto or tokenised stocks, and earn from every trade.

```bash
npm install
npm run dev
```

Without contract addresses the site runs on simulated data. Going live:

1. Open `/deploy` on the site with the wallet that should own the contracts, and confirm two transactions.
2. Set the `VITE_LAUNCHPAD` and `VITE_ROUTER` values it shows as environment variables in Vercel, and redeploy.

**The contracts have not been audited.** Get an independent audit before inviting others to put money in.
xStocks may not be offered to US persons or in restricted countries, and the site does not block anyone by location.

## How it works

- `contracts/src/OlabsLaunchpad.sol` creates each coin (fixed supply of one billion) and puts all of it into a Uniswap v4 pool.
  No function can take that liquidity out. It splits trading fees between the platform (0.3%) and creator (0.7% plus any extra), and runs buyback and vesting.
- `contracts/src/OlabsRouter.sol` buys and sells, wrapping stock tokens on the way. It holds nothing between calls.
- The owner can pause new launches, set a launch fee (none by default, at most 1 OKB), treasury and list of pairs. The owner cannot stop trading or reach pools, coins or creators' fees.
- Image and text are stored on X Layer with the coin, so there is no database or image host.
- `src/lib/chainAdapter.ts` reads and writes the contracts, `src/lib/wallet.ts` handles wallets, `api/prices.js` supplies USD prices (OKX or CoinGecko, and xStocks).
- USD figures use today's price of the paired token, including for past trades. The home page lists the newest 200 coins; beyond that, add an indexer.
- `https://rpc.xlayer.tech` is a shared public endpoint. For real traffic set `VITE_RPC_URL` to your own.

## Contracts

```bash
cd contracts
npm install
npm test
```

Tests run against a fork of X Layer with the real Uniswap, USD₮0 and xStocks contracts. After changing a contract, run
`npm run build` there: it also updates the code used by `/deploy`. Fees shown on the site are in `src/config.ts` and must match the contract.
Pairs are in `src/config.ts` (site) and `contracts/pairs.json` (deployment). Stocks rebase on dividends and splits, so pools hold the wrapped version.

## Rebranding

Name: `src/config.ts`. Colours: the variables at the top of `src/styles.css`. Logo: `Logo` in `src/components/Layout.tsx`, the spinning version in `src/components/LogoObject.tsx`, plus `public/favicon.svg`.

## Languages

The site is in English and Chinese. Text is written in English as `t('…')`, and the Chinese for each piece is in `src/lib/i18n.ts`; a missing translation fails the build. The Chinese docs, terms and privacy pages are in `src/pages/InfoZh.tsx`, so change them together with `src/pages/Info.tsx`.

## Wallets

Connecting goes through [Privy](https://dashboard.privy.io) (`src/privy.tsx`, app ID in `src/config.ts`): any wallet, or an email sign-in that comes with a wallet. Every domain the site runs on must be in that app's allowed domains. It loads after the page; if it cannot be reached within six seconds, the wallets in the browser are used directly (`src/lib/wallet.ts`).
