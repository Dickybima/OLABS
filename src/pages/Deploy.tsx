import { useState, useSyncExternalStore } from 'react'
import { concatHex, encodeAbiParameters, formatEther, getAddress, getContractAddress, keccak256, toHex, type Address, type Hex } from 'viem'
import { messageOf, useToast } from '../components/Toast'
import { config, explorerUrl } from '../config'
import code from '../lib/contractCode.json'
import { short } from '../lib/format'
import { useTitle } from '../lib/hooks'
import { connect, explain, getAccount, onWalletChange, publicClient, signer, wallets } from '../lib/wallet'

/** A widely used contract that deploys others at addresses known in advance. */
const FACTORY: Address = '0x4e59b44847b379578588920cA78FbF26c0B4956C'
const manager = code.poolManager as Address

function plan(owner: Address) {
  const list = { type: 'address[]' } as const, one = { type: 'address' } as const
  const launchpadCode = concatHex([code.launchpad as Hex, encodeAbiParameters([one, one, one, { type: 'uint256' }, list, list], [manager, owner, owner, BigInt(code.launchFeeWei), code.pairs as Address[], code.underlyings as Address[]])])
  const hash = keccak256(launchpadCode)
  for (let i = 0; ; i++) {
    const salt = toHex(i, { size: 32 })
    const launchpad = getContractAddress({ opcode: 'CREATE2', from: FACTORY, salt, bytecodeHash: hash })
    // Uniswap reads which hooks to call from the last 14 bits of the address.
    if ((parseInt(launchpad.slice(-4), 16) & 0x3fff) !== 0x2840) continue
    const routerCode = concatHex([code.router as Hex, encodeAbiParameters([one, one], [manager, launchpad])])
    const zero = toHex(0, { size: 32 })
    return {
      launchpad, router: getContractAddress({ opcode: 'CREATE2', from: FACTORY, salt: zero, bytecode: routerCode }),
      steps: [{ name: 'launchpad', data: concatHex([salt, launchpadCode]) }, { name: 'router', data: concatHex([zero, routerCode]) }],
    }
  }
}

/** For the site's owner. Safe to leave public: whoever deploys here only gets their own separate copy. */
export default function Deploy() {
  useTitle('Deploy contracts')
  const toast = useToast()
  const account = useSyncExternalStore(onWalletChange, getAccount)
  const [status, setStatus] = useState('')
  const [done, setDone] = useState<{ launchpad: Address; router: Address }>()
  const run = async () => {
    try {
      setStatus('Preparing…')
      const wallet = await signer()
      const p = plan(getAddress(wallet.account.address))
      const at = [p.launchpad, p.router]
      for (const [i, step] of p.steps.entries()) {
        if (await publicClient.getCode({ address: at[i] })) continue
        const gas = await publicClient.estimateGas({ account: wallet.account, to: FACTORY, data: step.data })
        const [price, balance] = await Promise.all([publicClient.getGasPrice(), publicClient.getBalance({ address: wallet.account.address })])
        if (balance < gas * price * 2n) throw new Error(`Add at least ${Number(formatEther(gas * price * 3n)).toPrecision(2)} OKB to this wallet first`)
        setStatus(`Confirm the ${step.name} in your wallet (${i + 1} of 2)…`)
        const hash = await wallet.sendTransaction({ to: FACTORY, data: step.data, gas: (gas * 12n) / 10n })
        setStatus(`Waiting for ${config.network.name}…`)
        const receipt = await publicClient.waitForTransactionReceipt({ hash })
        if (receipt.status !== 'success' || !(await publicClient.getCode({ address: at[i] }))) throw new Error(`Deploying the ${step.name} failed`)
      }
      setDone({ launchpad: p.launchpad, router: p.router })
    } catch (e) { toast(messageOf(explain(e))) } finally { setStatus('') }
  }
  const start = () => connect(wallets()[0]?.id).catch((e) => toast(messageOf(explain(e))))
  return (
    <main className="wrap stack page deploy">
      <h1>Deploy {config.brand}</h1>
      <section className="panel stack">
        <p>This puts the {config.brand} contracts on {config.network.name}. The wallet you use becomes the owner and receives the {config.platformFeePercent}% platform fee from every trade. Launching a coin is free apart from network fees.</p>
        <ol>
          <li>Use a wallet you control and have backed up. Ownership cannot be recovered if you lose it.</li>
          <li>Keep a little OKB in it for network fees.</li>
          <li>Confirm two transactions. If one fails, press the button again to continue.</li>
        </ol>
        {account ? <button type="button" className="btn large" disabled={Boolean(status)} onClick={run}>{status || `Deploy with ${short(account)}`}</button> : <button type="button" className="btn large" onClick={start}>Connect wallet</button>}
      </section>
      {done && (
        <section className="panel stack">
          <h2>Contracts deployed</h2>
          <p className="muted">Set these two values in Vercel under Settings → Environment Variables, then redeploy.</p>
          {([['VITE_LAUNCHPAD', done.launchpad], ['VITE_ROUTER', done.router]] as const).map(([k, v]) => <p key={k}>{k}<br /><a href={explorerUrl(v)} target="_blank" rel="noopener noreferrer"><code>{v}</code></a></p>)}
        </section>
      )}
    </main>
  )
}
