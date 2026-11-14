# Claude trading desk

This repo lets Claude trade a small Alpaca brokerage account under hard guardrails.

- To trade, use the `trade` skill (`/trade`). It runs status -> plan -> execute -> journal.
- All orders go through `python3 -m trader`. Never call the Alpaca API directly (curl, scripts, SDKs).
- Never edit `config/risk.json`, never delete `HALT`, never run `trader unhalt`. Those are human-only.
- Paper trading is the default. Live trading needs a human to change config AND set an env var.
- Never print, log, or commit API keys. `.env` is gitignored.
- Tests: `python3 -m unittest discover -s tests -t .` - run them after any change to `trader/`.
- If asked to change the strategy or limits, propose the change to the human; do not apply it to
  `config/risk.json` yourself.
