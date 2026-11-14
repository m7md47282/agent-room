"""Command-line entry point. The ONLY way Claude places orders in this repo.

    python3 -m trader status
    python3 -m trader signals
    python3 -m trader plan
    python3 -m trader buy SPY 25 --reason "..."   [--dry-run]
    python3 -m trader sell SPY [--pct 50] --reason "..."   [--dry-run]
    python3 -m trader liquidate --reason "..."
    python3 -m trader halt | unhalt
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from . import config as C
from .alpaca import Alpaca, AlpacaError
from .risk import Snapshot, check_buy, check_sell, kill_switch, make_plan
from .signals import build_signals

ET = ZoneInfo("America/New_York")


def out(obj) -> None:
    print(json.dumps(obj, indent=2, default=str))


def journal(event: dict) -> None:
    C.JOURNAL_DIR.mkdir(exist_ok=True)
    event = {"ts": datetime.now(ET).isoformat(timespec="seconds"), **event}
    with open(C.JOURNAL_DIR / "trades.jsonl", "a") as fh:
        fh.write(json.dumps(event, default=str) + "\n")


def connect(cfg: C.RiskConfig) -> Alpaca:
    C.load_dotenv()
    mode = C.resolve_mode(cfg)
    key, secret = C.credentials(mode)
    return Alpaca(key, secret, mode)


def snapshot(cfg: C.RiskConfig, api: Alpaca, with_signals: bool = True) -> Snapshot:
    midnight = datetime.now(ET).replace(hour=0, minute=0, second=0, microsecond=0)
    snap = Snapshot(
        account=api.account(),
        positions=api.positions(),
        orders_today=api.orders_since(midnight.isoformat()),
        market_open=bool(api.clock().get("is_open")),
        halted_file=C.HALT_FILE.exists(),
    )
    if with_signals:
        start = (datetime.now(ET) - timedelta(days=420)).date().isoformat()
        symbols = sorted(set(cfg.universe) | {p["symbol"] for p in snap.positions})
        sigs = build_signals(api.daily_bars(symbols, start), symbols, cfg.strategy)
        # rank only within the allowed universe
        snap.signals = {s.symbol: s for s in sigs}
    return snap


def cmd_status(cfg, api, _args):
    snap = snapshot(cfg, api, with_signals=False)
    eq = snap.equity
    warnings = []
    if eq > cfg.capital_cap_usd * 1.5:
        warnings.append(
            f"Account equity ${eq:,.2f} is far above capital_cap ${cfg.capital_cap_usd}. "
            "Drawdown kill switch is measured on account equity, so use a dedicated "
            "account (or reset the paper account balance) with only the money the bot may use."
        )
    out({
        "mode": api.mode,
        "market_open": snap.market_open,
        "equity": eq,
        "cash": snap.cash,
        "invested": round(snap.invested, 2),
        "pnl_vs_start_usd": round(eq - cfg.starting_capital_usd, 2),
        "pnl_today_pct": round((eq / snap.last_equity - 1) * 100, 2) if snap.last_equity else None,
        "orders_today": len(snap.orders_today),
        "kill_switch": kill_switch(cfg, snap) or "OK",
        "positions": [
            {k: p.get(k) for k in ("symbol", "qty", "avg_entry_price", "current_price",
                                    "market_value", "unrealized_pl", "unrealized_plpc")}
            for p in snap.positions
        ],
        "warnings": warnings,
    })


def cmd_signals(cfg, api, _args):
    snap = snapshot(cfg, api)
    out([s.to_dict() for s in snap.signals.values() if s.symbol in cfg.universe])


def cmd_plan(cfg, api, _args):
    snap = snapshot(cfg, api)
    plan = make_plan(cfg, snap)
    out({"market_open": snap.market_open, "kill_switch": kill_switch(cfg, snap) or "OK",
         "actions": [asdict(a) for a in plan] or "HOLD - nothing to do"})


def cmd_buy(cfg, api, args):
    snap = snapshot(cfg, api)
    sym, usd = args.symbol.upper(), round(args.usd, 2)
    v = check_buy(cfg, snap, sym, usd)
    event = {"action": "buy", "symbol": sym, "usd": usd, "reason": args.reason, "mode": api.mode}
    if v or args.dry_run:
        journal({**event, "result": "dry_run" if not v else "blocked", "violations": v})
        out({"submitted": False, "violations": v, "dry_run": args.dry_run})
        return 0 if not v else 2
    order = api.buy_notional(sym, usd)
    journal({**event, "result": "submitted", "order_id": order.get("id")})
    out({"submitted": True, "order": order})


def cmd_sell(cfg, api, args):
    snap = snapshot(cfg, api, with_signals=False)
    sym = args.symbol.upper()
    v = check_sell(cfg, snap, sym, args.pct)
    event = {"action": "sell", "symbol": sym, "pct": args.pct, "reason": args.reason, "mode": api.mode}
    if v or args.dry_run:
        journal({**event, "result": "dry_run" if not v else "blocked", "violations": v})
        out({"submitted": False, "violations": v, "dry_run": args.dry_run})
        return 0 if not v else 2
    order = api.close_position(sym, args.pct)
    journal({**event, "result": "submitted", "order_id": (order or {}).get("id")})
    out({"submitted": True, "order": order})


def cmd_liquidate(cfg, api, args):
    snap = snapshot(cfg, api, with_signals=False)
    results = []
    for p in snap.positions:
        v = check_sell(cfg, snap, p["symbol"], 100)
        if v:
            results.append({"symbol": p["symbol"], "violations": v})
            continue
        order = api.close_position(p["symbol"])
        results.append({"symbol": p["symbol"], "order_id": (order or {}).get("id")})
    journal({"action": "liquidate", "reason": args.reason, "results": results, "mode": api.mode})
    out(results)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="trader")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status")
    sub.add_parser("signals")
    sub.add_parser("plan")
    b = sub.add_parser("buy")
    b.add_argument("symbol")
    b.add_argument("usd", type=float)
    b.add_argument("--reason", required=True)
    b.add_argument("--dry-run", action="store_true")
    s = sub.add_parser("sell")
    s.add_argument("symbol")
    s.add_argument("--pct", type=float, default=100)
    s.add_argument("--reason", required=True)
    s.add_argument("--dry-run", action="store_true")
    lq = sub.add_parser("liquidate")
    lq.add_argument("--reason", required=True)
    sub.add_parser("halt")
    sub.add_parser("unhalt")
    args = ap.parse_args(argv)

    if args.cmd == "halt":
        C.HALT_FILE.write_text("Buys frozen. Delete this file (python3 -m trader unhalt) to resume.\n")
        journal({"action": "halt"})
        out({"halted": True})
        return 0
    if args.cmd == "unhalt":
        C.HALT_FILE.unlink(missing_ok=True)
        journal({"action": "unhalt"})
        out({"halted": False})
        return 0

    try:
        cfg = C.load_config()
        api = connect(cfg)
        fn = {"status": cmd_status, "signals": cmd_signals, "plan": cmd_plan, "buy": cmd_buy,
              "sell": cmd_sell, "liquidate": cmd_liquidate}[args.cmd]
        return fn(cfg, api, args) or 0
    except (C.ConfigError, AlpacaError) as e:
        out({"error": str(e)})
        return 1


if __name__ == "__main__":
    sys.exit(main())
