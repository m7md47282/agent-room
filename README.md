# Claude trading desk ($100, guard-railed)

Claude runs a **rules-based trend + momentum ETF strategy** on an Alpaca brokerage
account. Code enforces hard risk limits that Claude cannot change. **Paper trading
(fake money) is the default**, and switching to real money takes deliberate steps by you.

## Read this first (honest expectations)

- There is no "best trading skill" that reliably makes money. Most active traders,
  human or AI, do worse than just buying an index fund. An LLM can't predict prices.
- What this setup *does* do well: follow a well-known, research-backed rule set
  (trend-following + momentum on broad ETFs), cut losses automatically, avoid
  blow-ups, and keep a full journal so you can see exactly what happened.
- Realistic outcome with $100: somewhere between losing up to ~$20 (the kill switch
  freezes buying at -20%) and making a few dollars. It is a learning project, not income.
- Only use money you are fully OK losing.

## The strategy

Universe: 16 liquid ETFs (SPY, QQQ, IWM, DIA, sector funds, EFA, EEM, GLD, TLT). No
single stocks, no options, no margin, no shorting, no crypto.

1. **Trend filter**: an ETF is eligible only if price > 200-day average AND
   50-day > 200-day average AND 6-month return > 0.
2. **Rank** eligible ETFs by average of 3-month and 6-month return.
3. **Hold the top 3**, about $30 each, and keep at least $10 in cash.
4. **Exit** when a position falls 8% (stop-loss), breaks its trend, or drops out of the top 5.
5. If nothing is in an uptrend: stay in cash.

## Hard guardrails (`config/risk.json`, enforced in `trader/risk.py`)

| Rule | Default |
|---|---|
| Capital the bot may use | $100 |
| Max per position | 30% ($30) |
| Max positions | 3 |
| Cash reserve | 10% ($10) |
| Max orders/day | 4 |
| Daily loss limit: freeze buys | -5% |
| Drawdown limit: freeze buys | -20% (equity < $80) |
| Stop-loss per position | -8% |
| Allowed symbols | the 16 ETFs only |
| Day-trade protection | blocks same-day round trips near the PDT limit |
| Manual kill switch | `python3 -m trader halt` (only a human can unhalt) |

Sells are always allowed, so reducing risk is never blocked. Every order attempt,
including blocked ones, is logged to `journal/trades.jsonl`.

## Setup (about 15 minutes)

1. **Open an Alpaca account** at https://alpaca.markets (free; it supports fractional
   shares, so $100 works). Check that it's available in your country.
2. **Paper trading first.** In the dashboard, switch to *Paper*, reset the paper
   account balance to **$100** (otherwise the drawdown kill switch is measured on the
   default $100k), and generate API keys.
3. **Configure:**
   ```bash
   git clone <this repo> && cd agent-room
   cp .env.example .env      # paste your PAPER keys into .env
   python3 -m unittest discover -s tests -t .   # 27 tests should pass
   python3 -m trader status  # should print your $100 paper account
   ```
   Requires only Python 3.9+. No packages to install.
4. **Run it with Claude Code** while the US market is open (9:30-16:00 ET, Mon-Fri):
   ```bash
   claude
   > /trade
   ```
   Claude asks you to approve each order the first few times. Watch what it does.

## Running it daily (automation)

Once you trust it on paper, you can schedule a once-a-day run, for example 13:15 ET.

**On your own computer (cron):**
```bash
# crontab -e   (times are your machine's local time; this assumes it's set to ET)
15 13 * * 1-5 cd /path/to/agent-room && claude -p "/trade" \
  --allowedTools "Bash(python3 -m trader *)" "Edit(journal/**)" "Write(journal/**)" \
  >> journal/cron.log 2>&1
```
`--allowedTools` is **your** decision to let Claude place orders without asking.
The code guardrails still apply, but nobody approves each order.

**In Claude Code on the web:** the cloud environment must allow the hosts
`paper-api.alpaca.markets`, `data.alpaca.markets` (and `api.alpaca.markets` for live),
and the keys must be provided to the session. Ask Claude to set up the environment and
a scheduled task.

## Going live with real money (do NOT skip steps)

1. Run on paper for **at least 4-6 weeks**. Read `journal/`. Make sure you understand every trade.
2. Fund a live Alpaca account with **only** the $100. A dedicated account is required,
   because the kill switch reads total account equity.
3. Put live keys in `.env`, then **you** edit `config/risk.json`: `"mode": "live"`, `"live_enabled": true`.
4. **You** set `LIVE_TRADING_ACK=I accept I can lose this money` in `.env`.
5. Start with manual `/trade` runs again before automating.

To stop at any time: `python3 -m trader halt` (freezes buys) or
`python3 -m trader liquidate --reason "stop"` (sells everything), or revoke the keys in Alpaca.

## Commands

```
python3 -m trader status                     # account, P&L, positions, kill switch
python3 -m trader signals                    # trend/momentum table for the universe
python3 -m trader plan                       # what the rules say to do right now
python3 -m trader buy SPY 25 --reason "..."  [--dry-run]
python3 -m trader sell SPY --pct 100 --reason "..."  [--dry-run]
python3 -m trader liquidate --reason "..."
python3 -m trader halt | unhalt
```

## Layout

```
config/risk.json            limits + universe (human-edited only)
trader/risk.py              guardrails + plan (pure, tested)
trader/signals.py           indicators (pure, tested)
trader/alpaca.py            minimal stdlib Alpaca REST client
trader/cli.py               commands, journaling
.claude/skills/trade/       the /trade routine Claude follows
.claude/settings.json       blocks Claude from editing limits, unhalting, or calling the API directly
journal/                    trade log + daily notes
```

*Not financial advice. Past performance of momentum/trend strategies does not guarantee future results.*
