import { parseAbi } from 'viem'

export const launchpadAbi = parseAbi([
  'struct LaunchParams { string name; string symbol; bytes metadata; address pair; int24 startTick; uint24 extraFee; address feeRecipient; bool buybackVest; uint256 openingBuy; uint256 minCoinsOut; bytes32 salt; uint256 deadline; }',
  'struct Launch { address coin; address pair; address underlying; address creator; address feeRecipient; address metadata; uint24 fee; bool buybackVest; uint40 createdAt; int24 startTick; uint256 volume; }',
  'struct Trade { address trader; uint40 time; bool isBuy; int24 tick; uint128 pairAmount; uint128 coinAmount; }',
  'struct Vest { address beneficiary; uint40 start; uint128 amount; uint128 released; }',
  'function launch(LaunchParams p) payable returns (address coin, uint256 bought)',
  'function claim(address[] coins_, address[] tokens, bool unwrap)',
  'function buyback(address coin, uint256 minCoinsOut) returns (uint256 vested)',
  'function release(address coin, uint256[] ids)',
  'function launchFee() view returns (uint256)',
  'function treasury() view returns (address)',
  'function owed(address account, address token) view returns (uint256)',
  'function buybackPot(address coin) view returns (uint256)',
  'function coinPot(address coin) view returns (uint256)',
  'function getLaunches(uint256 skip, uint256 count) view returns (Launch[])',
  'function getLaunch(address coin) view returns (Launch)',
  'function getMetadata(address coin) view returns (bytes)',
  'function coinCount() view returns (uint256)',
  'function tradeCount(address coin) view returns (uint256)',
  'function getTrades(address coin, uint256 skip, uint256 count) view returns (Trade[])',
  'function getVests(address coin) view returns (Vest[] list, uint256[] releasable)',
  'event Launched(address indexed coin, address indexed creator, address indexed pair, bytes32 poolId)',
  'error Paused()', 'error Expired()', 'error BadPair()', 'error BadInput()', 'error BadPayment()', 'error TooLittleOut()', 'error NothingToDo()', 'error PaymentFailed()',
])
export const routerAbi = parseAbi([
  'function buy(address coin, uint256 amount, uint256 minOut, uint256 deadline) payable returns (uint256 out)',
  'function sell(address coin, uint256 amount, uint256 minOut, uint256 deadline) returns (uint256 out)',
  'error Expired()', 'error BadPayment()', 'error TooLittleOut()', 'error UnknownCoin()', 'error PaymentFailed()',
])
export const tokenAbi = parseAbi([
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function holders() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address, address) view returns (uint256)',
  'function approve(address, uint256) returns (bool)',
  'function convertToAssets(uint256) view returns (uint256)',
  'function convertToShares(uint256) view returns (uint256)',
])
export const quoterAbi = parseAbi([
  'struct PoolKey { address currency0; address currency1; uint24 fee; int24 tickSpacing; address hooks; }',
  'struct Params { PoolKey poolKey; bool zeroForOne; uint128 exactAmount; bytes hookData; }',
  'function quoteExactInputSingle(Params params) returns (uint256 amountOut, uint256 gasEstimate)',
])
export const stateAbi = parseAbi([
  'function getFeeGrowthInside(bytes32 poolId, int24 tickLower, int24 tickUpper) view returns (uint256, uint256)',
  'function getPositionInfo(bytes32 poolId, address owner, int24 tickLower, int24 tickUpper, bytes32 salt) view returns (uint128 liquidity, uint256 growth0, uint256 growth1)',
])
