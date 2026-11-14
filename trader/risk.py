"""Hard guardrails and the rules-based plan. Pure functions: easy to test, no network.

Every order goes through check_buy / check_sell. If they return a non-empty list
of violations the order is NOT sent. Sells are deliberately easier than buys:
reducing risk should almost never be blocked.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .config import RiskConfig
from .signals import Signal


def f(x) -> float:
    return float(x) if x not in (None, "") else 0.0


@dataclass
class Snapshot:
    """Everything the guardrails need, fetched once per command."""
    account: dict
    positions: list[dict]
    orders_today: list[dict]
    market_open: bool
    halted_file: bool = False
    signals: dict[str, Signal] = field(default_factory=dict)

    @property
    def equity(self) -> float:
        return f(self.account.get("equity"))

    @property
    def last_equity(self) -> float:
        return f(self.account.get("last_equity"))

    @property
    def cash(self) -> float:
        return f(self.account.get("cash"))

    @property
    def invested(self) -> float:
        return sum(f(p.get("market_value")) for p in self.positions)

    def position(self, symbol: str) -> dict | None:
        return next((p for p in self.positions if p["symbol"] == symbol), None)

    def bought_today(self, symbol: str) -> bool:
        return any(o.get("symbol") == symbol and o.get("side") == "buy"
                   and o.get("status") in ("filled", "partially_filled", "new", "accepted")
                   for o in self.orders_today)


def kill_switch(cfg: RiskConfig, snap: Snapshot) -> list[str]:
    """Reasons new buys are frozen. Empty list = OK to buy."""
    out = []
    if snap.halted_file:
        out.append("HALT file present (manual kill switch)")
    if snap.equity < cfg.halt_equity_usd:
        out.append(f"equity ${snap.equity:.2f} below drawdown floor ${cfg.halt_equity_usd:.2f}")
    if snap.last_equity > 0:
        day = (snap.equity / snap.last_equity - 1) * 100
        if day <= -cfg.max_daily_loss_pct:
            out.append(f"daily loss {day:.2f}% hit limit -{cfg.max_daily_loss_pct}%")
    return out


def _account_blocks(snap: Snapshot) -> list[str]:
    a = snap.account
    out = []
    if a.get("trading_blocked") or a.get("account_blocked"):
        out.append("account is blocked by broker")
    if a.get("status") not in (None, "ACTIVE"):
        out.append(f"account status is {a.get('status')}")
    if not snap.market_open:
        out.append("market is closed")
    return out


def check_buy(cfg: RiskConfig, snap: Snapshot, symbol: str, usd: float) -> list[str]:
    v = _account_blocks(snap) + kill_switch(cfg, snap)
    symbol = symbol.upper()
    if symbol not in cfg.universe:
        v.append(f"{symbol} not in allowed universe")
    if usd < cfg.min_order_usd:
        v.append(f"order ${usd:.2f} below minimum ${cfg.min_order_usd:.2f}")
    if len(snap.orders_today) >= cfg.max_orders_per_day:
        v.append(f"already {len(snap.orders_today)} orders today (max {cfg.max_orders_per_day})")

    pos = snap.position(symbol)
    held = f(pos.get("market_value")) if pos else 0.0
    if held + usd > cfg.max_position_usd + 0.01:
        v.append(f"position would be ${held + usd:.2f} > max ${cfg.max_position_usd:.2f}")
    if not pos and len(snap.positions) >= cfg.max_positions:
        v.append(f"already at max positions ({cfg.max_positions})")
    if snap.invested + usd > cfg.capital_cap_usd - cfg.min_cash_reserve_usd + 0.01:
        v.append(f"total invested would exceed cap ${cfg.capital_cap_usd:.2f} minus reserve")
    if snap.cash - usd < cfg.min_cash_reserve_usd - 0.01:
        v.append(f"cash after order ${snap.cash - usd:.2f} < reserve ${cfg.min_cash_reserve_usd:.2f}")

    sig = snap.signals.get(symbol)
    if sig is None:
        v.append(f"no signal computed for {symbol}")
    elif not sig.eligible:
        v.append(f"{symbol} not eligible: {sig.reason}")
    elif sig.rank is None or sig.rank > cfg.max_positions:
        v.append(f"{symbol} rank {sig.rank} is outside top {cfg.max_positions}")
    return v


def check_sell(cfg: RiskConfig, snap: Snapshot, symbol: str, pct: float) -> list[str]:
    v = [x for x in _account_blocks(snap)]
    symbol = symbol.upper()
    if not snap.position(symbol):
        v.append(f"no open position in {symbol}")
    if not (0 < pct <= 100):
        v.append("pct must be in (0, 100]")
    # Pattern-day-trader protection: accounts under $25k get 3 day trades per 5 days.
    if snap.bought_today(symbol) and int(snap.account.get("daytrade_count") or 0) >= 2:
        v.append("selling a same-day buy would risk a pattern-day-trader flag")
    return v


@dataclass
class Action:
    side: str           # "buy" | "sell"
    symbol: str
    usd: float | None   # buy notional
    pct: float | None   # sell percentage
    why: str


def make_plan(cfg: RiskConfig, snap: Snapshot) -> list[Action]:
    """The rules. Claude executes these; it may skip a buy with a written reason."""
    acts: list[Action] = []
    st = cfg.strategy
    selling: set[str] = set()

    for p in snap.positions:
        sym = p["symbol"]
        plpc = f(p.get("unrealized_plpc")) * 100
        sig = snap.signals.get(sym)
        why = None
        if sym not in cfg.universe:
            why = "not in allowed universe (unmanaged position)"
        elif plpc <= -cfg.stop_loss_pct:
            why = f"STOP-LOSS: {plpc:.2f}% <= -{cfg.stop_loss_pct}%"
        elif sig is None or not sig.eligible:
            why = f"trend broken: {sig.reason if sig else 'no signal'}"
        elif sig.rank is None or sig.rank > st.hold_rank:
            why = f"rank {sig.rank} fell outside hold zone (top {st.hold_rank})"
        if why:
            acts.append(Action("sell", sym, None, 100, why))
            selling.add(sym)

    if kill_switch(cfg, snap):
        return acts  # never plan buys while frozen

    held = {p["symbol"] for p in snap.positions} - selling
    targets = sorted((s for s in snap.signals.values()
                      if s.eligible and s.rank and s.rank <= cfg.max_positions),
                     key=lambda s: s.rank)
    to_buy = [s for s in targets if s.symbol not in held]
    slots = cfg.max_positions - len(held)
    # Only today's cash; sale proceeds are used on the next run.
    room = min(snap.cash - cfg.min_cash_reserve_usd,
               cfg.capital_cap_usd - cfg.min_cash_reserve_usd - snap.invested)
    for s in to_buy[:max(slots, 0)]:
        n = max(slots, 1)
        usd = round(min(cfg.max_position_usd, room / n), 2)
        if usd < cfg.min_order_usd:
            break
        acts.append(Action("buy", s.symbol, usd, None,
                           f"rank {s.rank}, score {s.score:+.2%}, {s.reason}"))
        room -= usd
        slots -= 1
    return acts
