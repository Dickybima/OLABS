// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {ModifyLiquidityParams, SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {FullMath} from "@uniswap/v4-core/src/libraries/FullMath.sol";
import {SafeCast} from "@uniswap/v4-core/src/libraries/SafeCast.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC4626} from "@openzeppelin/contracts/interfaces/IERC4626.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {OlabsToken} from "./OlabsToken.sol";
import {PoolActions} from "./PoolActions.sol";
import {Blob} from "./Blob.sol";

/// @title OLABS launchpad
/// @notice Creates coins, puts their whole supply into a Uniswap v4 pool for good, and splits the
///         trading fees. It is also the pool's hook, used only to record trades and to keep anyone
///         else from opening a pool with it or adding liquidity, which would divert the creator's
///         fees. The hook can never block, tax or change a trade.
/// @dev There is no function that removes liquidity, and the owner cannot reach coins, pools or
///      anyone's fees.
contract OlabsLaunchpad is IUnlockCallback, PoolActions, Ownable2Step, ReentrancyGuardTransient {
    using SafeERC20 for IERC20;
    using SafeCast for uint256;
    using StateLibrary for IPoolManager;

    // Fees in hundredths of a basis point, as Uniswap counts them: 10_000 = 1%.
    uint24 public constant PLATFORM_FEE = 3_000;
    uint24 public constant CREATOR_FEE = 7_000;
    uint24 public constant MAX_EXTRA_FEE = 50_000;
    int24 public constant TICK_SPACING = 200;
    uint256 public constant MAX_LAUNCH_FEE = 1 ether;
    uint256 public constant MAX_METADATA = 20_000;
    uint256 public constant VESTING = 365 days;

    struct Pair {
        bool allowed;
        /// @dev Set for wrapped stocks: the token people actually hold.
        address underlying;
    }

    struct LaunchParams {
        string name;
        string symbol;
        /// @dev JSON with description, image and links. Untrusted: readers must sanitise it.
        bytes metadata;
        /// @dev What the pool trades against. Zero address is the native coin.
        address pair;
        /// @dev Opening price as a tick of raw pair units per raw coin unit.
        int24 startTick;
        uint24 extraFee;
        address feeRecipient;
        bool buybackVest;
        /// @dev In the pair, or in its underlying stock token when it has one.
        uint256 openingBuy;
        uint256 minCoinsOut;
        bytes32 salt;
        uint256 deadline;
    }

    struct Launch {
        address coin;
        address pair;
        address underlying;
        address creator;
        address feeRecipient;
        address metadata;
        uint24 fee;
        bool buybackVest;
        uint40 createdAt;
        int24 startTick;
        uint256 volume;
    }

    struct Trade {
        address trader;
        uint40 time;
        bool isBuy;
        /// @dev Pool tick after the trade.
        int24 tick;
        uint128 pairAmount;
        uint128 coinAmount;
    }

    struct Vest {
        address beneficiary;
        uint40 start;
        uint128 amount;
        uint128 released;
    }

    address public treasury;
    uint256 public launchFee;
    bool public paused;

    mapping(address pair => Pair) public pairs;
    address[] public coins;
    mapping(address coin => Launch) internal _launches;
    mapping(PoolId => address coin) public coinOf;
    mapping(address coin => Trade[]) internal _trades;

    /// @notice Money ready to claim, by account and token (zero address is the native coin).
    mapping(address account => mapping(address token => uint256)) public owed;
    /// @notice Creator fees waiting to buy the coin back, in the pair.
    mapping(address coin => uint256) public buybackPot;
    /// @notice Creator fees already in the coin, vested along with the next buyback.
    mapping(address coin => uint256) public coinPot;
    mapping(address coin => Vest[]) internal _vests;

    event Launched(address indexed coin, address indexed creator, address indexed pair, PoolId poolId);
    event Collected(address indexed coin, uint256 pairAmount, uint256 coinAmount);
    event Claimed(address indexed account, address indexed token, uint256 amount);
    event BoughtBack(address indexed coin, uint256 spent, uint256 vested);
    event Released(address indexed coin, uint256 indexed id, uint256 amount);
    event FeeRecipientSet(address indexed coin, address recipient);
    event PairSet(address indexed pair, address underlying, bool allowed);
    event LaunchFeeSet(uint256 fee);
    event TreasurySet(address treasury);
    event PausedSet(bool paused);

    error Paused();
    error Expired();
    error BadPair();
    error BadInput();
    error BadPayment();
    error TooLittleOut();
    error NotFeeRecipient();
    error NothingToDo();
    error UnknownCoin();
    error OnlyLaunchpad();

    enum Action {
        Launch,
        Collect,
        Buy
    }

    constructor(
        IPoolManager manager,
        address owner_,
        address treasury_,
        uint256 launchFee_,
        address[] memory pairList,
        address[] memory underlyings
    ) PoolActions(manager) Ownable(owner_) {
        // Uniswap reads a hook's permissions from its address: before-initialize,
        // before-add-liquidity and after-swap.
        if (uint160(address(this)) & 0x3fff != 0x2840) revert BadInput();
        if (pairList.length != underlyings.length) revert BadInput();
        _setTreasury(treasury_);
        _setLaunchFee(launchFee_);
        for (uint256 i; i < pairList.length; i++) _setPair(pairList[i], underlyings[i], true);
    }

    receive() external payable {
        if (msg.sender != address(poolManager)) revert BadPayment();
    }

    // ------------------------------------------------------------------ launching

    function launch(LaunchParams calldata p) external payable nonReentrant returns (address coin, uint256 bought) {
        if (paused) revert Paused();
        if (block.timestamp > p.deadline) revert Expired();
        Pair memory pair = pairs[p.pair];
        if (!pair.allowed) revert BadPair();
        if (
            p.extraFee > MAX_EXTRA_FEE || p.feeRecipient == address(0) || p.startTick % TICK_SPACING != 0
                || p.metadata.length > MAX_METADATA || bytes(p.name).length == 0 || bytes(p.name).length > 64
                || bytes(p.symbol).length == 0 || bytes(p.symbol).length > 20
        ) revert BadInput();
        // Room on both sides of the opening price, far beyond any real price.
        if (p.startTick > 800_000 || p.startTick < -800_000) revert BadInput();

        if (msg.value != launchFee + (p.pair == address(0) ? p.openingBuy : 0)) revert BadPayment();
        owed[treasury][address(0)] += launchFee;

        coin = address(
            new OlabsToken{salt: keccak256(abi.encode(msg.sender, p.salt))}(p.name, p.symbol, address(poolManager))
        );
        uint24 fee = PLATFORM_FEE + CREATOR_FEE + p.extraFee;
        _launches[coin] = Launch({
            coin: coin,
            pair: p.pair,
            underlying: pair.underlying,
            creator: msg.sender,
            feeRecipient: p.feeRecipient,
            metadata: Blob.write(p.metadata),
            fee: fee,
            buybackVest: p.buybackVest,
            createdAt: uint40(block.timestamp),
            startTick: p.startTick,
            volume: 0
        });
        coins.push(coin);

        PoolKey memory key = _key(coin, p.pair, fee);
        coinOf[key.toId()] = coin;
        poolManager.initialize(key, TickMath.getSqrtPriceAtTick(_openingTick(coin, p.pair, p.startTick)));
        emit Launched(coin, msg.sender, p.pair, key.toId());

        uint256 spend = p.openingBuy;
        if (spend != 0 && p.pair != address(0)) spend = _pull(p.pair, pair.underlying, spend);

        bought = abi.decode(poolManager.unlock(abi.encode(Action.Launch, coin, spend)), (uint256));
        if (bought < p.minCoinsOut) revert TooLittleOut();
        if (bought != 0) IERC20(coin).safeTransfer(msg.sender, bought);
    }

    // ------------------------------------------------------------------ fees

    /// @notice Moves a coin's trading fees out of its pool and credits them. Anyone may call.
    function collect(address coin) external nonReentrant {
        _collect(coin);
    }

    /// @notice Collects from `coins_`, then pays the caller everything owed in `tokens`.
    /// @param unwrap Pay stocks as the ordinary stock token instead of the wrapped one.
    function claim(address[] calldata coins_, address[] calldata tokens, bool unwrap) external nonReentrant {
        for (uint256 i; i < coins_.length; i++) _collect(coins_[i]);
        for (uint256 i; i < tokens.length; i++) {
            uint256 amount = owed[msg.sender][tokens[i]];
            if (amount == 0) continue;
            owed[msg.sender][tokens[i]] = 0;
            _pay(tokens[i], unwrap ? pairs[tokens[i]].underlying : address(0), msg.sender, amount);
            emit Claimed(msg.sender, tokens[i], amount);
        }
    }

    function setFeeRecipient(address coin, address recipient) external nonReentrant {
        if (msg.sender != _launches[coin].feeRecipient) revert NotFeeRecipient();
        if (recipient == address(0)) revert BadInput();
        _collect(coin);
        _launches[coin].feeRecipient = recipient;
        emit FeeRecipientSet(coin, recipient);
    }

    /// @notice Spends the creator's fees on the coin and vests the result to them over a year.
    /// @dev Only the recipient may call, with a minimum, so nobody can time it to trade against them.
    function buyback(address coin, uint256 minCoinsOut) external nonReentrant returns (uint256 vested) {
        Launch storage l = _launches[coin];
        if (msg.sender != l.feeRecipient) revert NotFeeRecipient();
        _collect(coin);
        uint256 spend = buybackPot[coin];
        uint256 bought;
        if (spend != 0) {
            buybackPot[coin] = 0;
            bought = abi.decode(poolManager.unlock(abi.encode(Action.Buy, coin, spend)), (uint256));
        }
        if (bought < minCoinsOut) revert TooLittleOut();
        vested = bought + coinPot[coin];
        if (vested == 0) revert NothingToDo();
        coinPot[coin] = 0;
        _vests[coin].push(Vest(msg.sender, uint40(block.timestamp), vested.toUint128(), 0));
        emit BoughtBack(coin, spend, vested);
    }

    /// @notice Sends vested coins to whoever they belong to. Anyone may call.
    function release(address coin, uint256[] calldata ids) external nonReentrant {
        for (uint256 i; i < ids.length; i++) {
            Vest storage v = _vests[coin][ids[i]];
            uint256 amount = _releasable(v);
            if (amount == 0) continue;
            v.released += amount.toUint128();
            IERC20(coin).safeTransfer(v.beneficiary, amount);
            emit Released(coin, ids[i], amount);
        }
    }

    // ------------------------------------------------------------------ hook

    /// @dev Uniswap skips this for the launchpad's own calls, so it only ever stops other people.
    function beforeInitialize(address, PoolKey calldata, uint160) external pure returns (bytes4) {
        revert OnlyLaunchpad();
    }

    /// @dev As above: all liquidity is the launchpad's, so all fees go to the creator and platform.
    function beforeAddLiquidity(address, PoolKey calldata, ModifyLiquidityParams calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert OnlyLaunchpad();
    }

    /// @dev Records the trade. Returns no fee and no change.
    function afterSwap(address, PoolKey calldata key, SwapParams calldata, BalanceDelta delta, bytes calldata)
        external
        onlyPoolManager
        returns (bytes4, int128)
    {
        // tx.origin is only a label for the trade list, never used for permissions.
        _record(coinOf[key.toId()], tx.origin, delta);
        return (IHooks.afterSwap.selector, 0);
    }

    // ------------------------------------------------------------------ reading

    function coinCount() external view returns (uint256) {
        return coins.length;
    }

    function getLaunch(address coin) external view returns (Launch memory) {
        return _launches[coin];
    }

    /// @notice Up to `count` launches, newest first, skipping the `skip` newest.
    function getLaunches(uint256 skip, uint256 count) external view returns (Launch[] memory list) {
        uint256 left = coins.length > skip ? coins.length - skip : 0;
        list = new Launch[](count < left ? count : left);
        for (uint256 i; i < list.length; i++) list[i] = _launches[coins[left - 1 - i]];
    }

    function getMetadata(address coin) external view returns (bytes memory) {
        return Blob.read(_launches[coin].metadata);
    }

    function tradeCount(address coin) external view returns (uint256) {
        return _trades[coin].length;
    }

    /// @notice Up to `count` trades, newest first, skipping the `skip` newest.
    function getTrades(address coin, uint256 skip, uint256 count) external view returns (Trade[] memory list) {
        Trade[] storage all = _trades[coin];
        uint256 left = all.length > skip ? all.length - skip : 0;
        list = new Trade[](count < left ? count : left);
        for (uint256 i; i < list.length; i++) list[i] = all[left - 1 - i];
    }

    function getVests(address coin) external view returns (Vest[] memory list, uint256[] memory releasable) {
        list = _vests[coin];
        releasable = new uint256[](list.length);
        for (uint256 i; i < list.length; i++) releasable[i] = _releasable(_vests[coin][i]);
    }

    function getKey(address coin) external view returns (PoolKey memory) {
        Launch storage l = _launches[coin];
        if (l.coin == address(0)) revert UnknownCoin();
        return _key(coin, l.pair, l.fee);
    }

    // ------------------------------------------------------------------ owner

    function setPair(address pair, address underlying, bool allowed) external onlyOwner {
        _setPair(pair, underlying, allowed);
    }

    function setLaunchFee(uint256 fee) external onlyOwner {
        _setLaunchFee(fee);
    }

    function setTreasury(address treasury_) external onlyOwner {
        _setTreasury(treasury_);
    }

    /// @notice Stops new launches. Trading and claiming always stay open.
    function setPaused(bool paused_) external onlyOwner {
        paused = paused_;
        emit PausedSet(paused_);
    }

    // ------------------------------------------------------------------ internals

    function unlockCallback(bytes calldata data) external onlyPoolManager returns (bytes memory) {
        (Action action, address coin, uint256 spend) = abi.decode(data, (Action, address, uint256));
        Launch storage l = _launches[coin];
        PoolKey memory key = _key(coin, l.pair, l.fee);
        if (action == Action.Collect) return _collectCallback(key, l);

        if (action == Action.Launch) {
            (int24 lower, int24 upper) = _range(l);
            (BalanceDelta added,) = poolManager.modifyLiquidity(
                key, ModifyLiquidityParams(lower, upper, _liquidity(l).toInt128(), bytes32(0)), ""
            );
            _settle(Currency.wrap(coin), uint256(uint128(-_side(added, key, coin))));
            // Rounding leaves a few units behind; put them out of reach.
            uint256 dust = IERC20(coin).balanceOf(address(this));
            if (dust != 0) IERC20(coin).safeTransfer(address(0xdead), dust);
        }
        if (spend == 0) return abi.encode(uint256(0));

        (uint256 spent, uint256 bought, BalanceDelta delta) = _swap(key, l.pair, spend, address(this));
        // The range has no upper price, so the whole amount is always used.
        if (spent != spend) revert BadPayment();
        // Uniswap does not call a hook about its own swaps, so record it here.
        _record(coin, tx.origin, delta);
        return abi.encode(bought);
    }

    function _collectCallback(PoolKey memory key, Launch storage l) private returns (bytes memory) {
        (int24 lower, int24 upper) = _range(l);
        (BalanceDelta fees,) = poolManager.modifyLiquidity(key, ModifyLiquidityParams(lower, upper, 0, bytes32(0)), "");
        uint256 coinFees = uint256(uint128(_side(fees, key, l.coin)));
        uint256 pairFees = uint256(uint128(_side(fees, key, l.pair)));
        if (coinFees != 0) poolManager.take(Currency.wrap(l.coin), address(this), coinFees);
        if (pairFees != 0) poolManager.take(Currency.wrap(l.pair), address(this), pairFees);
        return abi.encode(pairFees, coinFees);
    }

    function _collect(address coin) private {
        Launch storage l = _launches[coin];
        if (l.coin == address(0)) revert UnknownCoin();
        (uint256 pairFees, uint256 coinFees) =
            abi.decode(poolManager.unlock(abi.encode(Action.Collect, coin, uint256(0))), (uint256, uint256));
        if (pairFees == 0 && coinFees == 0) return;

        uint256 pairCut = pairFees * PLATFORM_FEE / l.fee;
        uint256 coinCut = coinFees * PLATFORM_FEE / l.fee;
        owed[treasury][l.pair] += pairCut;
        owed[treasury][coin] += coinCut;
        if (l.buybackVest) {
            buybackPot[coin] += pairFees - pairCut;
            coinPot[coin] += coinFees - coinCut;
        } else {
            owed[l.feeRecipient][l.pair] += pairFees - pairCut;
            owed[l.feeRecipient][coin] += coinFees - coinCut;
        }
        emit Collected(coin, pairFees, coinFees);
    }

    function _record(address coin, address trader, BalanceDelta delta) private {
        Launch storage l = _launches[coin];
        PoolKey memory key = _key(coin, l.pair, l.fee);
        int128 coinDelta = _side(delta, key, coin);
        uint128 pairAmount = _abs(_side(delta, key, l.pair));
        if (pairAmount == 0) return;
        (, int24 tick,,) = poolManager.getSlot0(key.toId());
        l.volume += pairAmount;
        _trades[coin].push(Trade(trader, uint40(block.timestamp), coinDelta > 0, tick, pairAmount, _abs(coinDelta)));
    }

    function _abs(int128 v) private pure returns (uint128) {
        return uint128(v < 0 ? -v : v);
    }

    function _side(BalanceDelta delta, PoolKey memory key, address token) private pure returns (int128) {
        return Currency.unwrap(key.currency0) == token ? delta.amount0() : delta.amount1();
    }

    function _key(address coin, address pair, uint24 fee) private view returns (PoolKey memory) {
        (address a, address b) = coin < pair ? (coin, pair) : (pair, coin);
        return PoolKey(Currency.wrap(a), Currency.wrap(b), fee, TICK_SPACING, IHooks(address(this)));
    }

    function _openingTick(address coin, address pair, int24 startTick) private pure returns (int24) {
        return coin < pair ? startTick : -startTick;
    }

    /// @dev From the opening price to infinity, so the pool starts with coins only.
    function _range(Launch storage l) private view returns (int24 lower, int24 upper) {
        int24 tick = _openingTick(l.coin, l.pair, l.startTick);
        return l.coin < l.pair ? (tick, TickMath.maxUsableTick(TICK_SPACING)) : (TickMath.minUsableTick(TICK_SPACING), tick);
    }

    function _liquidity(Launch storage l) private view returns (uint256) {
        (int24 lower, int24 upper) = _range(l);
        uint256 a = TickMath.getSqrtPriceAtTick(lower);
        uint256 b = TickMath.getSqrtPriceAtTick(upper);
        uint256 supply = IERC20(l.coin).balanceOf(address(this));
        return l.coin < l.pair
            ? FullMath.mulDiv(supply, FullMath.mulDiv(a, b, 1 << 96), b - a)
            : FullMath.mulDiv(supply, 1 << 96, b - a);
    }

    function _releasable(Vest storage v) private view returns (uint256) {
        uint256 passed = block.timestamp - v.start;
        uint256 vested = passed >= VESTING ? v.amount : uint256(v.amount) * passed / VESTING;
        return vested - v.released;
    }

    function _setPair(address pair, address underlying, bool allowed) private {
        Pair storage p = pairs[pair];
        if (underlying != address(0)) {
            if (IERC4626(pair).asset() != underlying) revert BadPair();
        }
        p.allowed = allowed;
        p.underlying = underlying;
        emit PairSet(pair, underlying, allowed);
    }

    function _setLaunchFee(uint256 fee) private {
        if (fee > MAX_LAUNCH_FEE) revert BadInput();
        launchFee = fee;
        emit LaunchFeeSet(fee);
    }

    function _setTreasury(address treasury_) private {
        if (treasury_ == address(0)) revert BadInput();
        treasury = treasury_;
        emit TreasurySet(treasury_);
    }
}
