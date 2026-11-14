"""Tiny stdlib-only Alpaca REST client. Only the endpoints this project needs."""

from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request
import uuid

from .config import DATA_URL, LIVE_URL, PAPER_URL


class AlpacaError(Exception):
    pass


class Alpaca:
    def __init__(self, key_id: str, secret: str, mode: str = "paper", timeout: int = 20):
        self.base = LIVE_URL if mode == "live" else PAPER_URL
        self.mode = mode
        self.timeout = timeout
        self.headers = {
            "APCA-API-KEY-ID": key_id,
            "APCA-API-SECRET-KEY": secret,
            "Accept": "application/json",
        }

    def _req(self, method: str, url: str, params: dict | None = None, body: dict | None = None):
        if params:
            url += "?" + urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
        data = None
        headers = dict(self.headers)
        if body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                raw = resp.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")
            raise AlpacaError(f"{method} {url} -> HTTP {e.code}: {detail}") from None
        except urllib.error.URLError as e:
            raise AlpacaError(f"{method} {url} -> network error: {e.reason}") from None

    # --- trading API ---
    def account(self) -> dict:
        return self._req("GET", f"{self.base}/v2/account")

    def clock(self) -> dict:
        return self._req("GET", f"{self.base}/v2/clock")

    def positions(self) -> list[dict]:
        return self._req("GET", f"{self.base}/v2/positions")

    def orders_since(self, after_iso: str) -> list[dict]:
        return self._req(
            "GET",
            f"{self.base}/v2/orders",
            {"status": "all", "after": after_iso, "limit": 500, "direction": "desc"},
        )

    def buy_notional(self, symbol: str, usd: float) -> dict:
        return self._req(
            "POST",
            f"{self.base}/v2/orders",
            body={
                "symbol": symbol,
                "notional": f"{usd:.2f}",
                "side": "buy",
                "type": "market",
                "time_in_force": "day",
                "client_order_id": f"claude-{uuid.uuid4().hex[:20]}",
            },
        )

    def close_position(self, symbol: str, pct: float = 100) -> dict:
        params = None if pct >= 100 else {"percentage": f"{pct:g}"}
        return self._req("DELETE", f"{self.base}/v2/positions/{symbol}", params)

    # --- market data API ---
    def daily_bars(self, symbols: list[str], start: str) -> dict[str, list[dict]]:
        out: dict[str, list[dict]] = {s: [] for s in symbols}
        token = None
        while True:
            resp = self._req(
                "GET",
                f"{DATA_URL}/v2/stocks/bars",
                {
                    "symbols": ",".join(symbols),
                    "timeframe": "1Day",
                    "start": start,
                    "limit": 10000,
                    "adjustment": "all",
                    "feed": "iex",
                    "page_token": token,
                },
            )
            for sym, bars in (resp.get("bars") or {}).items():
                out.setdefault(sym, []).extend(bars)
            token = resp.get("next_page_token")
            if not token:
                return out
