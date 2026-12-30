import { Link } from 'react-router-dom'
import { config, explorerUrl } from '../config'
import { rate, usd } from '../lib/format'
import { getLang } from '../lib/i18n'
import { Out, Page } from './InfoPage'
import { DocsZh, PrivacyZh, TermsZh } from './InfoZh'

const { brand, network } = config
const minFee = config.creatorFeePercent + config.platformFeePercent

const DocsEn = () => (
  <Page title="Docs">
    <p>{brand} lets anyone launch a coin on {network.name} and earn from every trade.{config.demo && ' This is a preview: coins, balances and trades are simulated.'}</p>
    <h2>Launching a coin</h2>
    <ol>
      <li>Connect a wallet such as OKX Wallet or MetaMask, or sign in with your email to get one. You need some OKB on {network.name} for network fees.</li>
      <li>On the <Link to="/create">launch page</Link>, add an image, name and ticker.</li>
      <li>Pick a trading pair: crypto or a tokenised stock.</li>
      <li>Set your fee, add an opening buy if you want one, and confirm in your wallet.</li>
    </ol>
    <p>{config.launchFee.amount ? `Launching costs ${config.launchFee.amount} ${config.launchFee.symbol} plus network fees.` : 'Launching is free. You only pay network fees.'} Every coin has a fixed supply of one billion and opens at a market cap of about {usd(config.startingMarketCapUsd)}. The site limits the opening buy to {config.maxOpeningBuyPercent}% of supply.</p>
    <p>The name, image, text and links are stored on the blockchain. They cannot be edited or deleted later.</p>
    <h2>Liquidity</h2>
    <p>The whole supply goes into a Uniswap v4 pool when the coin launches. The contract has no function to take that liquidity out, for the creator or for {brand}.</p>
    <h2>Fees</h2>
    <p>The creator sets a fee on every trade, from {rate(minFee)} to {rate(minFee + config.maxExtraFeePercent)}. It cannot be changed after launch. {brand} takes {rate(config.platformFeePercent)} of the trade out of that fee, and the creator gets the rest. With a {rate(minFee)} fee, the creator gets {rate(config.creatorFeePercent)}.</p>
    <p>The creator can have the fees paid to another wallet, set at launch. Whoever receives them claims them on their <Link to="/profile">profile</Link>. Fees on buys are paid in the pair token, and fees on sells in the coin itself.</p>
    <h2>Buyback and vest</h2>
    <p>If this is on, the creator’s fees are not paid out. The fee recipient can use them to buy the coin back, and the coins bought are released to them over {config.vestingLabel}.</p>
    <h2>Trading</h2>
    <p>Prices move with every trade. The site shows an estimate first, and a trade is cancelled if it would return more than {config.slippagePercent}% less than that.</p>
    <h2>Stock pairs</h2>
    <p>Stock tokens are issued by xStocks, not by {brand}. They are not offered to US persons or in restricted countries. Pools hold a wrapped version, because stock token balances change after dividends and splits.</p>
    <h2>Contracts</h2>
    {config.demo ? <p>The contract addresses will appear here once {brand} is live.</p> : (
      <ul>
        <li>Launchpad: <Out href={explorerUrl(config.contracts.launchpad)}><code>{config.contracts.launchpad}</code></Out></li>
        <li>Router: <Out href={explorerUrl(config.contracts.router)}><code>{config.contracts.router}</code></Out></li>
      </ul>
    )}
    <p>The contracts have not been independently audited. They cannot be upgraded. The owner can pause new launches, set a launch fee of up to 1 OKB, change the list of pairs, and choose the wallet that receives {brand}’s fees. The owner cannot stop trading, or take coins, liquidity or creators’ fees.</p>
  </Page>
)

const TermsEn = () => (
  <Page title="Terms of service" dated>
    <p>By using {brand} you agree to these terms. If you do not agree, do not use the site.</p>
    <h2>What {brand} is</h2>
    <p>{brand} is a website for using smart contracts on {network.name}. You trade from your own wallet, directly with those contracts. {brand} does not hold your money or keys, and cannot reverse a transaction or recover a lost wallet.</p>
    <p>If you sign in with an email, your wallet is provided by Privy, not by {brand}. If you lose access to that email, you may lose the wallet, so export its private key and keep it safe.</p>
    <h2>Coins are made by users</h2>
    <p>Anyone can launch a coin. {brand} does not review, endorse or guarantee any of them. A coin being listed here is not a recommendation, and nothing on this site is financial, legal or tax advice.</p>
    <h2>Risks</h2>
    <ul>
      <li>Coins can lose all of their value, quickly and for good.</li>
      <li>The smart contracts have not been independently audited and may contain mistakes.</li>
      <li>Wallets, {network.name}, Uniswap, price sources and token issuers can fail or change.</li>
      <li>Prices and values shown are estimates and may be wrong or late.</li>
    </ul>
    <p>Only use money you can afford to lose.</p>
    <h2>Who may use it</h2>
    <p>You must be an adult and allowed to use services like this where you live. Stock tokens may not be used by US persons or in countries where xStocks are restricted. You are responsible for following the law and paying your taxes.</p>
    <h2>What you may not do</h2>
    <ul>
      <li>Launch coins that impersonate others, or use names, images or text you have no right to use.</li>
      <li>Mislead people, manipulate prices, launder money or avoid sanctions.</li>
      <li>Publish illegal content, or attack or disrupt the site or contracts.</li>
    </ul>
    <p>Coins may be hidden from this site. They still exist on the blockchain.</p>
    <h2>Fees</h2>
    <p>Each trade pays the fee set by the coin’s creator, which includes {brand}’s {rate(config.platformFeePercent)}. You also pay network fees. Fees are not refundable. See the <Link to="/docs">docs</Link> for details.</p>
    <h2>No warranty</h2>
    <p>The site is provided as it is, without warranties of any kind. As far as the law allows, {brand} is not liable for losses from using the site, the contracts or any coin.</p>
    <h2>Changes</h2>
    <p>These terms may change. The date above shows the latest version.</p>
    <h2>Contact</h2>
    <p>Reach us on X at <Out href={config.twitter}>@olabsdotfun</Out>.</p>
  </Page>
)

const PrivacyEn = () => (
  <Page title="Privacy policy" dated>
    <p>{brand} does not ask for your name or phone number. You can use it with a wallet alone. Your email is only needed if you choose to sign in with it, and it goes to Privy, which runs our sign-in.</p>
    <h2>What is public</h2>
    <p>Launches and trades are recorded on {network.name}: your wallet address, amounts and times, and any image, text and links you add to a coin. Anyone can see them, and nobody can delete them, including {brand}. Do not put personal information in a coin.</p>
    <h2>What stays in your browser</h2>
    <p>The site saves your language, your light or dark theme and the wallet you last used{config.demo && ', along with your simulated coins and trades'}. Privy also saves what it needs to keep you connected, and sets security cookies on its own domain. Clear the site’s data in your browser to remove what is saved here. {brand} does not use advertising or analytics cookies.</p>
    <h2>Who else receives data</h2>
    <ul>
      <li>Our hosting provider runs the site’s servers and handles technical data such as your IP address.</li>
      <li>Privy runs wallet connections and email sign-in. It receives your IP address, and may receive the address of a wallet you connect. If you sign in with your email, it receives that email and holds the wallet it makes for you. See <Out href="https://www.privy.io/privacy-policy">Privy’s privacy policy</Out>.</li>
      <li>WalletConnect provides the list of wallets and links phone wallets to the site. It receives your IP address.</li>
      <li>The {network.name} network endpoint receives your IP address and the wallet addresses being looked up.</li>
      <li>Some coins use an image from another website. That website receives your IP address when the image loads.</li>
      <li>Your wallet app and any site you open from here have their own privacy policies.</li>
    </ul>
    <h2>Changes</h2>
    <p>This policy may change. The date above shows the latest version.</p>
    <h2>Contact</h2>
    <p>Reach us on X at <Out href={config.twitter}>@olabsdotfun</Out>. We will never ask for your private key or seed phrase.</p>
  </Page>
)

export const Docs = () => (getLang() === 'zh' ? <DocsZh /> : <DocsEn />)
export const Terms = () => (getLang() === 'zh' ? <TermsZh /> : <TermsEn />)
export const Privacy = () => (getLang() === 'zh' ? <PrivacyZh /> : <PrivacyEn />)
