import { Link } from 'react-router-dom'
import { config, explorerUrl } from '../config'
import { rate, usd } from '../lib/format'
import { Out, Page } from './InfoPage'

const { brand, network } = config
const minFee = config.creatorFeePercent + config.platformFeePercent
const Prevails = () => <p className="muted">中文版仅供参考，如与英文版有出入，以英文版为准。</p>

export const DocsZh = () => (
  <Page title="文档">
    <p>任何人都可以通过 {brand} 在 {network.name} 上发行代币，并从每笔交易中获得收入。{config.demo && '当前为预览版本：代币、余额和交易均为模拟数据。'}</p>
    <h2>发行代币</h2>
    <ol>
      <li>连接 OKX Wallet 或 MetaMask 等钱包，或使用邮箱登录以获得钱包。你需要在 {network.name} 上准备少量 OKB 用于支付网络费用。</li>
      <li>在<Link to="/create">发行页面</Link>添加图片、名称和代币符号。</li>
      <li>选择交易对：加密货币或代币化股票。</li>
      <li>设置费率，按需填写开盘买入数量，然后在钱包中确认。</li>
    </ol>
    <p>{config.launchFee.amount ? `发行费用为 ${config.launchFee.amount} ${config.launchFee.symbol}，另需支付网络费用。` : '发行免费，你只需支付网络费用。'}每个代币的供应量固定为十亿枚，开盘市值约为 {usd(config.startingMarketCapUsd)}。本网站将开盘买入限制在总供应量的 {config.maxOpeningBuyPercent}% 以内。</p>
    <p>名称、图片、文字和链接都存储在区块链上，之后无法修改或删除。</p>
    <h2>流动性</h2>
    <p>代币发行时，全部供应量都会进入 Uniswap v4 流动性池。合约中没有取出这些流动性的功能，创作者和 {brand} 都无法取出。</p>
    <h2>手续费</h2>
    <p>创作者为每笔交易设置费率，范围为 {rate(minFee)} 至 {rate(minFee + config.maxExtraFeePercent)}，发行后无法更改。{brand} 从中收取相当于交易额 {rate(config.platformFeePercent)} 的部分，其余归创作者。费率为 {rate(minFee)} 时，创作者获得 {rate(config.creatorFeePercent)}。</p>
    <p>创作者可以在发行时将手续费设置为支付到其他钱包。接收方可在<Link to="/profile">个人主页</Link>领取。买入的手续费以配对代币支付，卖出的手续费以该代币本身支付。</p>
    <h2>回购与分期释放</h2>
    <p>开启后，创作者的手续费不会直接支付。手续费接收方可以用它回购代币，回购的代币会在 1 年内逐步释放给接收方。</p>
    <h2>交易</h2>
    <p>每笔交易都会影响价格。网站会先显示预估结果，如果实际所得比预估低 {config.slippagePercent}% 以上，交易将被取消。</p>
    <h2>股票交易对</h2>
    <p>股票代币由 xStocks 发行，而非 {brand}。这些代币不向美国人士或受限制国家/地区提供。由于股票代币的余额会因分红和拆股而变化，流动性池持有的是其封装版本。</p>
    <h2>合约</h2>
    {config.demo ? <p>{brand} 正式上线后，合约地址将显示在这里。</p> : (
      <ul>
        <li>Launchpad：<Out href={explorerUrl(config.contracts.launchpad)}><code>{config.contracts.launchpad}</code></Out></li>
        <li>Router：<Out href={explorerUrl(config.contracts.router)}><code>{config.contracts.router}</code></Out></li>
      </ul>
    )}
    <p>合约尚未经过独立审计。合约无法升级。合约所有者可以暂停新的发行、设置最高 1 OKB 的发行费、更改交易对列表，以及选择接收 {brand} 手续费的钱包，但不能停止交易，也不能取走代币、流动性或创作者的手续费。</p>
  </Page>
)

export const TermsZh = () => (
  <Page title="服务条款" dated>
    <Prevails />
    <p>使用 {brand} 即表示你同意本条款。如不同意，请勿使用本网站。</p>
    <h2>{brand} 是什么</h2>
    <p>{brand} 是一个用于使用 {network.name} 智能合约的网站。你通过自己的钱包直接与这些合约交易。{brand} 不保管你的资金或密钥，也无法撤销交易或找回丢失的钱包。</p>
    <p>如果你使用邮箱登录，钱包由 Privy 提供，而非 {brand}。如果你无法再访问该邮箱，可能会失去该钱包，因此请导出私钥并妥善保管。</p>
    <h2>代币由用户创建</h2>
    <p>任何人都可以发行代币。{brand} 不对任何代币进行审核、认可或担保。代币出现在本网站并不构成推荐，本网站的任何内容均不构成财务、法律或税务建议。</p>
    <h2>风险</h2>
    <ul>
      <li>代币可能迅速且永久地失去全部价值。</li>
      <li>智能合约尚未经过独立审计，可能存在错误。</li>
      <li>钱包、{network.name}、Uniswap、价格来源和代币发行方都可能出现故障或发生变化。</li>
      <li>显示的价格和价值均为估算，可能有误或延迟。</li>
    </ul>
    <p>请只使用你能够承受损失的资金。</p>
    <h2>谁可以使用</h2>
    <p>你必须是成年人，且所在地允许使用此类服务。美国人士以及 xStocks 受限制国家/地区的用户不得使用股票代币。你有责任遵守法律并缴纳税款。</p>
    <h2>禁止行为</h2>
    <ul>
      <li>发行冒充他人的代币，或使用你无权使用的名称、图片或文字。</li>
      <li>误导他人、操纵价格、洗钱或规避制裁。</li>
      <li>发布非法内容，或攻击、干扰本网站或合约。</li>
    </ul>
    <p>代币可能会在本网站上被隐藏，但仍存在于区块链上。</p>
    <h2>费用</h2>
    <p>每笔交易需支付代币创作者设置的手续费，其中包括 {brand} 的 {rate(config.platformFeePercent)}。你还需支付网络费用。费用不予退还。详情请见<Link to="/docs">文档</Link>。</p>
    <h2>免责声明</h2>
    <p>本网站按现状提供，不作任何形式的保证。在法律允许的范围内，{brand} 不对因使用本网站、合约或任何代币而造成的损失承担责任。</p>
    <h2>变更</h2>
    <p>本条款可能会变更，上方日期为最新版本的日期。</p>
    <h2>联系方式</h2>
    <p>请在 X 上联系我们：<Out href={config.twitter}>@olabsdotfun</Out>。</p>
  </Page>
)

export const PrivacyZh = () => (
  <Page title="隐私政策" dated>
    <Prevails />
    <p>{brand} 不会要求你提供姓名或电话号码，仅用钱包即可使用。只有当你选择邮箱登录时才需要提供邮箱，该信息会发送给为我们提供登录服务的 Privy。</p>
    <h2>哪些信息是公开的</h2>
    <p>发行和交易会记录在 {network.name} 上，包括你的钱包地址、金额和时间，以及你为代币添加的图片、文字和链接。任何人都可以查看这些信息，且包括 {brand} 在内的任何人都无法删除。请勿在代币中填写个人信息。</p>
    <h2>哪些信息保存在你的浏览器中</h2>
    <p>本网站会保存你选择的语言、浅色或深色主题，以及上次使用的钱包{config.demo && '，还有你的模拟代币和交易'}。Privy 也会保存维持连接所需的信息，并在其自己的域名下设置安全 Cookie。你可以在浏览器中清除本网站的数据来删除保存在此处的信息。{brand} 不使用广告或分析类 Cookie。</p>
    <h2>还有谁会收到数据</h2>
    <ul>
      <li>我们的托管服务商运行本网站的服务器，并处理你的 IP 地址等技术数据。</li>
      <li>Privy 提供钱包连接和邮箱登录服务。它会收到你的 IP 地址，也可能收到你所连接钱包的地址。如果你使用邮箱登录，它会收到该邮箱，并保管为你创建的钱包。请参阅 <Out href="https://www.privy.io/privacy-policy">Privy 的隐私政策</Out>。</li>
      <li>WalletConnect 提供钱包列表，并将手机钱包连接到本网站。它会收到你的 IP 地址。</li>
      <li>{network.name} 网络节点会收到你的 IP 地址以及被查询的钱包地址。</li>
      <li>部分代币使用其他网站的图片。加载图片时，该网站会收到你的 IP 地址。</li>
      <li>你的钱包应用以及你从本站打开的网站各有其隐私政策。</li>
    </ul>
    <h2>变更</h2>
    <p>本政策可能会变更，上方日期为最新版本的日期。</p>
    <h2>联系方式</h2>
    <p>请在 X 上联系我们：<Out href={config.twitter}>@olabsdotfun</Out>。我们绝不会向你索要私钥或助记词。</p>
  </Page>
)
