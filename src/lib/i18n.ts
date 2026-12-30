import { useSyncExternalStore } from 'react'

export type Lang = 'en' | 'zh'

/** Chinese for every piece of text on the site, by its English. A missing entry is a build error. */
const zh = {
  // Shell
  'Launch': '发行', 'Connect wallet': '连接钱包', 'Connecting…': '连接中…', 'Demo data': '演示数据', 'Recent trades': '最新交易', 'bought': '买入', 'sold': '卖出',
  '{0} of': '{0}', '{0} home': '{0} 首页', 'Main': '主导航', 'Footer': '页脚', 'Language': '语言', 'Dark mode': '深色模式', 'Dark': '深色', 'Light': '浅色',
  'Search coins, addresses or creators': '搜索代币、地址或创作者', 'Search coins, CA, creators': '搜索代币、合约、创作者', 'No coins match “{0}”.': '没有找到与“{0}”匹配的代币。',
  'Terms': '条款', 'Privacy': '隐私', 'Docs': '文档', 'Built on': '构建于', 'Preview build. Coins, balances and trades are simulated.': '预览版本。代币、余额和交易均为模拟数据。',
  'Launch, trade, earn': '发行、交易、赚取', 'Last updated {0}': '最后更新：{0}', 'Page not found': '页面不存在', 'Back to coins': '返回代币列表',
  'Connect to {0}': '连接 {0}', 'Use a wallet': '使用钱包', 'OKX Wallet, MetaMask and more': 'OKX Wallet、MetaMask 等', 'Use your email': '使用邮箱', 'We’ll set up a wallet for you': '我们会为你创建一个钱包', 'Export private key': '导出私钥',
  'To start trading, send OKB to this address on {0}. Export the private key to keep a backup of your own.': '开始交易前，请在 {0} 上向此地址转入 OKB。你可以导出私钥，自行备份。',
  'Connect a wallet': '连接钱包', 'Choose a wallet': '选择钱包', 'No wallet found': '未找到钱包', 'Open this page in a wallet app, or install one.': '请在钱包应用中打开本页面，或安装一个钱包。', 'Close': '关闭',
  // Home
  'Where bold ideas become live markets.': '让大胆创意，\n成为真实市场。', 'Create your coin, pair it with OKB, Bitcoin or stocks like NVIDIA, and get paid each time someone trades it.': '创建你的代币，与 OKB、比特币或英伟达等股票配对，每当有人交易，你都能获得收入。', 'How it works': '了解运作方式', 'Just launched': '最新发行', '{0} ago': '{0}前', 'Volume': '交易量', 'Creator earnings': '创作者收入', 'Tokens launched': '已发行代币', 'Trades': '交易数',
  'Coins': '代币', 'Trending': '热门', 'Top': '市值榜', 'New': '最新', 'All pairs': '全部交易对', 'Crypto': '加密货币', 'Stocks': '股票', 'Unable to load coins.': '无法加载代币。', 'Try again': '重试',
  'No coins with these pairs yet.': '暂无使用此类交易对的代币。', 'No coins yet. Be the first.': '还没有代币，来发行第一个吧。', 'Launch one': '立即发行', 'Market cap': '市值', '24h volume': '24小时交易量', 'Holders': '持有人',
  '{0}s': '{0}秒', '{0}m': '{0}分钟', '{0}h': '{0}小时', '{0}d': '{0}天',
  // Launch
  'Launch your coin': '发行你的代币', 'Coin details': '代币信息', 'Change image': '更换图片', 'Upload image': '上传图片', 'Upload': '上传', 'Upload, drag & drop, or paste a link.': '上传、拖放图片，或粘贴链接。', 'PNG, JPG, GIF or WebP, max {0}MB.': '支持 PNG、JPG、GIF 或 WebP，最大 {0}MB。',
  'Paste image URL': '粘贴图片链接', 'Name': '名称', 'e.g. My Coin': '例如 My Coin', 'Ticker': '代币符号', 'e.g. COIN': '例如 COIN', 'Description': '简介', '(optional)': '（选填）', 'What’s your coin about?': '介绍一下你的代币', 'Social links': '社交链接', 'Optional': '选填', 'Website': '网站',
  'Trading': '交易设置', 'Trading pair': '交易对', 'Tokenised stock issued by xStocks. Not offered to US persons or in restricted countries.': '由 xStocks 发行的代币化股票，不向美国人士或受限制国家/地区提供。', '{0} is the native coin of {1}.': '{0} 是 {1} 的原生代币。', 'Contract {0}': '合约 {0}',
  'Opening buy': '开盘买入', 'About {0} of supply. Maximum {1}%.': '约占总供应量的 {0}，最多 {1}%。', 'Fee recipient': '手续费接收方', 'You ({0})': '你（{0}）', 'You': '你', 'Wallet address': '钱包地址', 'Leave empty to use your wallet': '留空则使用你的钱包',
  'Creator fee': '创作者费率', 'Fee on every trade': '每笔交易的费率', '{0} cut': '{0} 抽成', 'Recipient gets': '接收方获得', 'You get': '你获得', 'Buyback & vest': '回购与分期释放', '1 year': '1 年',
  'Official': '官方',
  'Official {0} coin': '{0} 官方代币',
  'Creator fees buy the coin back, and those coins are released to the fee recipient over {0}.': '创作者手续费用于回购代币，回购的代币在 {0} 内逐步释放给手续费接收方。', 'Preview': '预览', 'Your coin image': '你的代币图片', 'Your coin': '你的代币', 'TICKER': '符号', 'Network': '网络', 'Opening market cap': '开盘市值', 'Launch fee': '发行费', 'Gas only': '仅需 Gas 费', 'Launching…': '发行中…', 'Launch token': '发行代币',
  'Search trading pairs': '搜索交易对', 'Search name or ticker': '搜索名称或符号', 'Trading pairs': '交易对', 'No pairs match “{0}”.': '没有找到与“{0}”匹配的交易对。',
  'Use a PNG, JPG, GIF or WebP image': '请使用 PNG、JPG、GIF 或 WebP 图片', 'Image must be under {0}MB': '图片必须小于 {0}MB', 'That image could not be read': '无法读取该图片', 'That image is too detailed. Try a simpler one.': '该图片过于复杂，请换一张简单的图片。',
  'Enter a full https:// image link': '请输入完整的 https:// 图片链接', 'Add an image for your coin': '请为代币添加图片', 'Give your coin a name': '请填写代币名称', 'Use 2 to 10 letters or numbers': '请使用 2 至 10 个字母或数字', 'Enter a full https:// link': '请输入完整的 https:// 链接', 'The opening buy can take at most {0}% of supply': '开盘买入最多可占总供应量的 {0}%', 'Enter a valid wallet address': '请输入有效的钱包地址', 'Set a fee from {0} to {1}': '费率须在 {0} 至 {1} 之间', '${0} is live': '${0} 已上线', '${0} is live in the demo': '${0} 已在演示中上线',
  // Coin
  'Could not copy the address': '无法复制地址', 'Copy address {0}': '复制地址 {0}', 'Bought {0} {1}': '已买入 {0} {1}', 'Sold {0} {1}': '已卖出 {0} {1}', 'Buy': '买入', 'Sell': '卖出', 'You pay': '你支付', 'Balance {0}': '余额 {0}', 'Max': '全部', 'You receive': '你将收到', 'Price impact': '价格影响', 'Least you get': '最少收到', 'Fee ({0})': '手续费（{0}）', 'Not enough {0}': '{0} 不足', 'Buy {0}': '买入 {0}', 'Sell {0}': '卖出 {0}', 'Confirming…': '确认中…',
  'Fees ready to buy back': '可用于回购的手续费', 'Vesting': '释放中', 'Ready to release': '可释放', 'Bought back and vesting': '已回购并开始释放', 'Buy back now': '立即回购', 'Coins released': '代币已释放', 'Release coins': '释放代币',
  'Coin': '代币', 'Unable to load this coin': '无法加载该代币', 'Coin not found': '未找到该代币', 'Check the address, or browse all coins.': '请检查地址，或浏览全部代币。', 'Browse coins': '浏览代币', 'All': '全部', 'Age': '时间', 'Live activity': '实时动态', 'Trader': '交易者', 'Type': '类型', 'Value': '金额', 'No trades yet. The first buy will show up here.': '暂无交易，第一笔买入将显示在这里。', 'Holder': '持有人', 'Share of supply': '供应量占比', 'Liquidity pool': '流动性池', 'Fees and vesting': '手续费与释放',
  'About': '关于', 'Creator': '创作者', 'Paired with': '交易对', 'On': '开启', 'Off': '关闭', 'Now': '现在', 'Simulated': '模拟数据', 'Candle chart. Latest price {0}. Use the arrow keys to read values, and plus or minus to zoom.': 'K线图，最新价格 {0}。使用方向键查看数值，按加号或减号缩放。', 'Candle length': 'K线周期',
  'Zoom': '缩放',
  'Zoom in': '放大',
  'Zoom out': '缩小',
  'Reset chart': '重置图表',
  // Profile
  'Your profile': '个人主页', 'Connect a wallet to see your coins and earnings.': '连接钱包以查看你的代币和收入。', 'Claimed {0}': '已领取 {0}', 'Disconnect': '断开连接', 'Claimable earnings': '可领取收入', 'Claiming…': '领取中…', 'Claim': '领取', 'Balances': '余额', 'Hide stocks': '隐藏股票', 'Show stocks': '显示股票', 'Holdings': '持仓', 'Coins you buy will appear here.': '你买入的代币将显示在这里。', 'Launched by you': '你发行的代币', 'You haven’t launched a coin yet.': '你还没有发行代币。', 'Launch a coin': '发行代币',
  // Wallet and network
  'Something went wrong': '出现错误', 'Prices are unavailable': '暂时无法获取价格', 'No price for {0} right now. Try again later or pick another pair.': '暂时没有 {0} 的价格，请稍后再试或选择其他交易对。', 'Waiting for {0}…': '等待 {0} 确认…', 'The transaction failed. Nothing was traded.': '交易失败，未发生任何兑换。', 'Approve {0} in your wallet…': '请在钱包中授权 {0}…', 'Confirm in your wallet…': '请在钱包中确认…', 'Enter an amount': '请输入数量', 'Not enough OKB for the amount plus network fees': 'OKB 不足以支付金额和网络费用', 'The image and text are too large to store. Use a simpler image.': '图片和文字过大，无法存储。请使用更简单的图片。', 'Nothing to claim yet': '暂无可领取的收入',
  'No wallet found. Install OKX Wallet or MetaMask.': '未找到钱包，请安装 OKX Wallet 或 MetaMask。', 'The wallet did not share an account': '钱包未提供账户', 'Browser wallet': '浏览器钱包', 'Switch your wallet to {0} first': '请先将钱包切换到 {0}', 'Connect a wallet first': '请先连接钱包', 'Cancelled in your wallet': '已在钱包中取消', 'Could not reach {0}. Try again.': '无法连接 {0}，请重试。',
  'The price moved too much. Try again.': '价格波动过大，请重试。', 'That took too long. Try again.': '操作超时，请重试。', 'New launches are paused.': '新代币发行已暂停。', 'This trading pair is not available.': '该交易对不可用。', 'Some of the launch details were not accepted.': '部分发行信息未被接受。', 'There are no fees to buy back yet.': '暂无可用于回购的手续费。', 'Extra fee is out of range': '费率超出范围', 'Enter a valid opening buy': '请输入有效的开盘买入数量',
} as const

export type Text = keyof typeof zh
const KEY = 'olabs.lang'
const read = (): Lang => { try { return localStorage.getItem(KEY) === 'zh' ? 'zh' : 'en' } catch { return 'en' } }
let lang = read()
const listeners = new Set<() => void>()
const apply = () => { document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en' }
apply()

export const getLang = () => lang
export const locale = () => (lang === 'zh' ? 'zh-CN' : 'en-US')
export function setLang(next: Lang) {
  lang = next
  try { localStorage.setItem(KEY, next) } catch { /* not persisted */ }
  apply()
  listeners.forEach((fn) => fn())
}
/** Use at the top of the app, so a change redraws everything. */
export const useLang = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, getLang)

/** `t('Not enough {0}', 'OKB')` */
export const t = (text: Text, ...values: (string | number)[]) => (lang === 'zh' ? zh[text] : text).replace(/\{(\d)\}/g, (_, i) => String(values[+i]))
