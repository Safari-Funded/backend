# Exness integration

## How it works
1. Exness's public Trading API is **read-only**: it cannot create accounts. So you create MT5 accounts in Exness yourself and upload them to a pool.
2. When an order is paid (`payment.service.ts`), one free account of the matching size is claimed inside the same DB transaction, the `ChallengeAccount` is created with `provider: "exness"`, and the login email (server, login, password, optional investor password) is queued **after commit**.
3. `exness-equity-monitor` (BullMQ repeatable job, default every 60s) reads each active account's equity, computes daily and max drawdown, and sends in-app + email alerts at 50% and 80% of each limit and on breach. Each alert fires once (daily alerts reset at 00:00 UTC).

## Setup
Env (Render):
- `ACCOUNT_PROVIDER=exness` (leave as `matchtrade` for the old behaviour)
- `EXN_API_KEY`, `EXN_PRIVATE_KEY` (Ed25519, base64 PKCS8 DER or PEM; key needs Trading read access)
- `EXN_ACCESS_ACCOUNT_ID` (optional) any account id for host discovery
- `CREDENTIALS_ENCRYPTION_KEY` = `openssl rand -hex 32` (**never change it after uploading accounts**)
- optional: `EXN_GATEWAY_URL`, `EXN_SNAPSHOT_PATH`, `EQUITY_MONITOR_INTERVAL_SECONDS`, `DRAWDOWN_WARNING_LEVELS=50,80`, `PLATFORM_LOGIN_URL`, `MT5_SERVER_NAME`

Upload accounts (manager permission `challenge.manage`):
`POST /manager/exness-pool/import` multipart field `file`, CSV header: `login,password,investor_password,account_size,server`
Check stock: `GET /manager/exness-pool/stock`. `account_size` must equal the order's account size (e.g. 10000).

## Must verify before going live (not testable without a live Exness key)
- `buildSignedHeaders()` in `exness.service.ts`: the fields inside the EXN-DATA payload are a best guess. Compare with Exness's request-signing page.
- `EXN_SNAPSHOT_PATH` and the response shape parsed by `parseEquity()`.
- Exness's terms for prop-firm / third-party use of accounts, and that accounts are real-money accounts under the API key owner's Personal Area.
- Breach handling only notifies and marks the account breached. The API is read-only, so disabling trading (e.g. changing the MT5 password) is manual.
