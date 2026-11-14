"""Trend + dual-momentum signals. Pure functions, no network."""

from __future__ import annotations

from dataclasses import asdict, dataclass

from .config import Strategy


@dataclass
class Signal:
    symbol: str
    close: float | None
    sma_fast: float | None
    sma_slow: float | None
    mom_short: float | None
    mom_long: float | None
    score: float | None
    eligible: bool
    reason: str
    rank: int | None = None

    def to_dict(self) -> dict:
        return asdict(self)


def sma(xs: list[float], n: int) -> float | None:
    return sum(xs[-n:]) / n if len(xs) >= n else None


def ret(xs: list[float], n: int) -> float | None:
    if len(xs) <= n or xs[-n - 1] == 0:
        return None
    return xs[-1] / xs[-n - 1] - 1


def compute_signal(symbol: str, closes: list[float], st: Strategy) -> Signal:
    need = max(st.sma_slow, st.mom_long_days + 1)
    if len(closes) < need:
        return Signal(symbol, closes[-1] if closes else None, None, None, None, None, None,
                      False, f"not enough history ({len(closes)}/{need} bars)")
    c = closes[-1]
    f, s = sma(closes, st.sma_fast), sma(closes, st.sma_slow)
    ms, ml = ret(closes, st.mom_short_days), ret(closes, st.mom_long_days)
    score = 0.5 * ms + 0.5 * ml
    reasons = []
    if c <= s:
        reasons.append("price below slow SMA")
    if f <= s:
        reasons.append("fast SMA below slow SMA")
    if ml <= 0:
        reasons.append("negative long momentum")
    eligible = not reasons
    return Signal(symbol, round(c, 4), round(f, 4), round(s, 4), round(ms, 4), round(ml, 4),
                  round(score, 4), eligible, "uptrend" if eligible else "; ".join(reasons))


def rank_signals(signals: list[Signal]) -> list[Signal]:
    """Rank eligible symbols by score (1 = best). Ineligible ones get rank None."""
    elig = sorted((s for s in signals if s.eligible), key=lambda s: s.score, reverse=True)
    for i, s in enumerate(elig, 1):
        s.rank = i
    rest = sorted((s for s in signals if not s.eligible),
                  key=lambda s: (s.score is None, -(s.score or 0)))
    return elig + rest


def build_signals(bars: dict[str, list[dict]], universe: list[str], st: Strategy) -> list[Signal]:
    sigs = [compute_signal(sym, [float(b["c"]) for b in bars.get(sym, [])], st) for sym in universe]
    return rank_signals(sigs)
