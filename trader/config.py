"""Load risk config and credentials, and decide paper vs live."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT / "config" / "risk.json"
HALT_FILE = ROOT / "HALT"
JOURNAL_DIR = ROOT / "journal"

PAPER_URL = "https://paper-api.alpaca.markets"
LIVE_URL = "https://api.alpaca.markets"
DATA_URL = "https://data.alpaca.markets"

# A human must set this env var to exactly this string to trade real money.
LIVE_ACK_ENV = "LIVE_TRADING_ACK"
LIVE_ACK_VALUE = "I accept I can lose this money"


class ConfigError(Exception):
    pass


@dataclass
class Strategy:
    sma_fast: int = 50
    sma_slow: int = 200
    mom_short_days: int = 63
    mom_long_days: int = 126
    hold_rank: int = 5


@dataclass
class RiskConfig:
    mode: str
    live_enabled: bool
    starting_capital_usd: float
    capital_cap_usd: float
    max_positions: int
    max_position_pct: float
    min_cash_reserve_pct: float
    min_order_usd: float
    max_orders_per_day: int
    max_daily_loss_pct: float
    max_drawdown_pct: float
    stop_loss_pct: float
    universe: list[str]
    strategy: Strategy = field(default_factory=Strategy)

    @property
    def max_position_usd(self) -> float:
        return round(self.capital_cap_usd * self.max_position_pct / 100, 2)

    @property
    def min_cash_reserve_usd(self) -> float:
        return round(self.capital_cap_usd * self.min_cash_reserve_pct / 100, 2)

    @property
    def halt_equity_usd(self) -> float:
        return round(self.starting_capital_usd * (1 - self.max_drawdown_pct / 100), 2)

    @classmethod
    def from_dict(cls, d: dict) -> "RiskConfig":
        d = {k: v for k, v in d.items() if not k.startswith("_")}
        strat = Strategy(**d.pop("strategy", {}))
        cfg = cls(**d, strategy=strat)
        cfg.universe = [s.upper() for s in cfg.universe]
        cfg.validate()
        return cfg

    def validate(self) -> None:
        if self.mode not in ("paper", "live"):
            raise ConfigError("mode must be 'paper' or 'live'")
        if not (0 < self.max_position_pct <= 100):
            raise ConfigError("max_position_pct must be in (0, 100]")
        if self.max_positions < 1:
            raise ConfigError("max_positions must be >= 1")
        if self.capital_cap_usd <= 0 or self.starting_capital_usd <= 0:
            raise ConfigError("capital values must be positive")
        if self.stop_loss_pct <= 0 or self.max_drawdown_pct <= 0:
            raise ConfigError("stop_loss_pct and max_drawdown_pct must be positive")


def load_config(path: Path = CONFIG_PATH) -> RiskConfig:
    with open(path) as f:
        return RiskConfig.from_dict(json.load(f))


def resolve_mode(cfg: RiskConfig, env: dict | None = None) -> str:
    """Return 'live' only if config AND the human acknowledgement env var agree."""
    env = os.environ if env is None else env
    if cfg.mode != "live":
        return "paper"
    if not cfg.live_enabled:
        raise ConfigError("mode is 'live' but live_enabled is false in config/risk.json")
    if env.get(LIVE_ACK_ENV) != LIVE_ACK_VALUE:
        raise ConfigError(
            f"Live trading requires env {LIVE_ACK_ENV}='{LIVE_ACK_VALUE}' (set by a human)."
        )
    return "live"


def credentials(mode: str, env: dict | None = None) -> tuple[str, str]:
    env = os.environ if env is None else env
    prefix = "ALPACA_LIVE" if mode == "live" else "ALPACA_PAPER"
    key = env.get(f"{prefix}_KEY_ID")
    secret = env.get(f"{prefix}_SECRET_KEY")
    if not key or not secret:
        raise ConfigError(
            f"Missing {prefix}_KEY_ID / {prefix}_SECRET_KEY. Put them in .env (see .env.example)."
        )
    return key, secret


def load_dotenv(path: Path = ROOT / ".env") -> None:
    """Minimal .env loader (no dependency). Existing env vars win."""
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
