import unittest

from trader.config import ConfigError, RiskConfig, Strategy, load_config, resolve_mode, LIVE_ACK_ENV, LIVE_ACK_VALUE
from trader.risk import Snapshot, check_buy, check_sell, kill_switch, make_plan
from trader.signals import Signal, build_signals, compute_signal


def cfg(**over):
    c = load_config()
    for k, v in over.items():
        setattr(c, k, v)
    return c


def sig(sym, rank, eligible=True, score=0.1):
    return Signal(sym, 100, 95, 90, score, score, score, eligible,
                  "uptrend" if eligible else "price below slow SMA", rank if eligible else None)


def snap(equity=100, last=100, cash=100, positions=(), orders=(), open_=True, signals=None, **acct):
    return Snapshot(
        account={"equity": str(equity), "last_equity": str(last), "cash": str(cash),
                 "status": "ACTIVE", "daytrade_count": 0, **acct},
        positions=list(positions), orders_today=list(orders), market_open=open_,
        signals=signals if signals is not None else
        {"SPY": sig("SPY", 1), "QQQ": sig("QQQ", 2), "GLD": sig("GLD", 3), "XLE": sig("XLE", 4)},
    )


def pos(sym, mv, plpc=0.0):
    return {"symbol": sym, "market_value": str(mv), "unrealized_plpc": str(plpc), "qty": "0.1"}


class BuyGuards(unittest.TestCase):
    def test_valid_buy_passes(self):
        self.assertEqual(check_buy(cfg(), snap(), "SPY", 30), [])

    def test_over_position_limit(self):
        self.assertTrue(any("max $30" in v for v in check_buy(cfg(), snap(), "SPY", 31)))

    def test_not_in_universe(self):
        self.assertTrue(any("universe" in v for v in check_buy(cfg(), snap(), "GME", 5)))

    def test_ineligible_signal_blocked(self):
        s = snap(signals={"SPY": sig("SPY", None, eligible=False)})
        self.assertTrue(any("not eligible" in v for v in check_buy(cfg(), s, "SPY", 10)))

    def test_rank_outside_top_blocked(self):
        self.assertTrue(any("rank 4" in v for v in check_buy(cfg(), snap(), "XLE", 10)))

    def test_market_closed(self):
        self.assertIn("market is closed", check_buy(cfg(), snap(open_=False), "SPY", 10))

    def test_cash_reserve(self):
        s = snap(cash=35, positions=[pos("QQQ", 30), pos("GLD", 30)], equity=95)
        self.assertTrue(any("reserve" in v for v in check_buy(cfg(), s, "SPY", 30)))

    def test_max_positions(self):
        s = snap(cash=40, positions=[pos("QQQ", 20), pos("GLD", 20), pos("XLE", 20)])
        self.assertTrue(any("max positions" in v for v in check_buy(cfg(), s, "SPY", 5)))

    def test_daily_loss_freezes_buys(self):
        s = snap(equity=94, last=100, cash=94)
        self.assertTrue(kill_switch(cfg(), s))
        self.assertTrue(check_buy(cfg(), s, "SPY", 10))

    def test_drawdown_freezes_buys(self):
        s = snap(equity=79, last=80, cash=79)
        self.assertTrue(any("drawdown" in v for v in kill_switch(cfg(), s)))

    def test_halt_file(self):
        s = snap()
        s.halted_file = True
        self.assertTrue(check_buy(cfg(), s, "SPY", 10))

    def test_order_count_limit(self):
        s = snap(orders=[{"symbol": "X", "side": "buy", "status": "filled"}] * 4)
        self.assertTrue(any("orders today" in v for v in check_buy(cfg(), s, "SPY", 10)))

    def test_cap_respected_on_big_account(self):
        s = snap(equity=100000, last=100000, cash=99936, positions=[pos("QQQ", 32), pos("GLD", 32)])
        self.assertTrue(any("cap" in v for v in check_buy(cfg(), s, "SPY", 30)))


class SellGuards(unittest.TestCase):
    def test_sell_allowed_even_when_frozen(self):
        s = snap(equity=70, last=100, positions=[pos("SPY", 20)])
        self.assertEqual(check_sell(cfg(), s, "SPY", 100), [])

    def test_sell_no_position(self):
        self.assertTrue(check_sell(cfg(), snap(), "SPY", 100))

    def test_pdt_protection(self):
        s = snap(positions=[pos("SPY", 20)], daytrade_count=2,
                 orders=[{"symbol": "SPY", "side": "buy", "status": "filled"}])
        self.assertTrue(any("pattern-day" in v for v in check_sell(cfg(), s, "SPY", 100)))


class Plan(unittest.TestCase):
    def test_fresh_account_buys_top3(self):
        acts = make_plan(cfg(), snap())
        self.assertEqual([(a.side, a.symbol) for a in acts], [("buy", "SPY"), ("buy", "QQQ"), ("buy", "GLD")])
        self.assertTrue(all(a.usd <= 30 for a in acts))
        self.assertLessEqual(sum(a.usd for a in acts), 90)
        for a in acts:  # every planned buy must pass the guards on its own
            self.assertEqual(check_buy(cfg(), snap(), a.symbol, a.usd), [])

    def test_stop_loss_sells(self):
        s = snap(cash=70, positions=[pos("SPY", 27, -0.09)])
        acts = make_plan(cfg(), s)
        self.assertEqual(acts[0].side, "sell")
        self.assertIn("STOP-LOSS", acts[0].why)

    def test_trend_break_sells(self):
        s = snap(cash=70, positions=[pos("TLT", 30)],
                 signals={"TLT": sig("TLT", None, eligible=False)})
        self.assertEqual([(a.side, a.symbol) for a in make_plan(cfg(), s)], [("sell", "TLT")])

    def test_no_buys_when_frozen(self):
        s = snap(equity=94, last=100, cash=94)
        self.assertEqual(make_plan(cfg(), s), [])

    def test_hold_when_all_in_place(self):
        s = snap(cash=10, positions=[pos("SPY", 30), pos("QQQ", 30), pos("GLD", 30)])
        self.assertEqual(make_plan(cfg(), s), [])


class Signals(unittest.TestCase):
    def test_uptrend_eligible(self):
        closes = [100 + i * 0.5 for i in range(260)]
        self.assertTrue(compute_signal("A", closes, Strategy()).eligible)

    def test_downtrend_ineligible(self):
        closes = [300 - i * 0.5 for i in range(260)]
        self.assertFalse(compute_signal("A", closes, Strategy()).eligible)

    def test_short_history(self):
        self.assertFalse(compute_signal("A", [1.0] * 50, Strategy()).eligible)

    def test_ranking(self):
        bars = {"A": [{"c": 100 + i * 0.2} for i in range(260)],
                "B": [{"c": 100 + i * 0.8} for i in range(260)],
                "C": [{"c": 300 - i} for i in range(260)]}
        ranked = build_signals(bars, ["A", "B", "C"], Strategy())
        self.assertEqual([(s.symbol, s.rank) for s in ranked], [("B", 1), ("A", 2), ("C", None)])


class LiveGate(unittest.TestCase):
    def test_paper_by_default(self):
        self.assertEqual(resolve_mode(cfg()), "paper")

    def test_live_needs_flag_and_ack(self):
        c = cfg(mode="live")
        with self.assertRaises(ConfigError):
            resolve_mode(c, {})
        c.live_enabled = True
        with self.assertRaises(ConfigError):
            resolve_mode(c, {})
        self.assertEqual(resolve_mode(c, {LIVE_ACK_ENV: LIVE_ACK_VALUE}), "live")


if __name__ == "__main__":
    unittest.main()
