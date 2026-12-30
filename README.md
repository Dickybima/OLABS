# OLABS

Launchpad front end: browse coins, launch one, trade it, claim earnings.
No network is connected yet. All coins, balances and trades are simulated in the browser.

```bash
npm install
npm run dev
```

## Connecting a network

1. Implement `LaunchpadAdapter` (`src/lib/types.ts`) for the chosen chain.
2. Export it from `src/lib/adapter.ts` in place of `demoAdapter`.
3. In `src/config.ts`, set `networkName`, the `pairings` that exist on that chain, `isAddress`, and `demo: false`.

Uploaded images are kept in the browser by the demo; a real adapter needs to store them (for example on IPFS).

## Rebranding

Name: `src/config.ts`. Colours: the variables at the top of `src/styles.css`. Logo: `Logo` and `LogoObject` in `src/components/Layout.tsx`, plus `public/favicon.svg`.
