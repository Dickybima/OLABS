# OLABS

Launchpad front end: browse coins, launch one, trade it, claim earnings.
Set up for X Layer, but not connected to it yet. All coins, balances and trades are simulated in the browser.

```bash
npm install
npm run dev
```

## Network: X Layer

Chain 196, gas in OKB. Paired tokens and their contract addresses are in `src/config.ts`.
Stock tokens (xStocks) rebase on dividends and splits, so pools must use `poolAddress`, the wrapped version.

Uniswap v4 on X Layer (from `@uniswap/sdk-core`, bytecode present on chain):

| Contract | Address |
|---|---|
| PoolManager | `0x360e68faccca8ca495c1b759fd9eee466db9fb32` |
| PositionManager | `0xcF1EAFC6928dC385A342E7C6491d371d2871458b` |
| StateView | `0x76fd297e2d437cd7f76d50f01afe6160f86e9990` |
| Quoter | `0x8928074ca1b241d8ec02815881c1af11e8bc5219` |

Still to do before real launches:

1. Launch contracts (token, pool, fee split, buyback and vesting), tested and audited.
2. A `LaunchpadAdapter` (`src/lib/types.ts`) that uses them, exported from `src/lib/adapter.ts` in place of `demoAdapter`.
3. `demo: false` in `src/config.ts`.

Uploaded images are kept in the browser by the demo; a real adapter needs to store them (for example on IPFS).

## Rebranding

Name: `src/config.ts`. Colours: the variables at the top of `src/styles.css`. Logo: `Logo` in `src/components/Layout.tsx`, the spinning version in `src/components/LogoObject.tsx`, plus `public/favicon.svg`.
