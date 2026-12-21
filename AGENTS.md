# AGENTS.md

Unofficial Telegram bot (@valenbisibot) that finds the nearest Valenbisi (València bike-sharing) stations where a user can **take** or **leave** a bike. Plain ESM JavaScript, no build step for the code itself, one runtime dependency (`grammy`).

## Commands

Node 22+ and pnpm (version pinned in `package.json` → `packageManager`).

```sh
pnpm install
pnpm test                                        # all tests (node:test, offline)
node --test test/stations.test.js                # one file
node --test --test-name-pattern="too far"        # tests whose name matches
pnpm dev                                         # long polling with .env (TEST bot token)
pnpm worker:build                                # bundle the Worker (cf build → .cloudflare/)
cf deploy --dry-run                              # build + deploy checks, uploads nothing
```

There is no linter or formatter configured; match the existing style (4-space indent, single quotes, semicolons).

## Architecture

The same bot runs on two entry points:

- `src/main.js`: Node, long polling. Local development only.
- `src/worker.js`: Cloudflare Workers, Telegram webhook. **This is production.**

Both call `createBot(token, { getStations, botConfig })` from `src/bot.js`. The data source is injected, which is how tests and both runtimes share all the logic.

Data flows through pure modules, and only `bot.js` knows about Telegram:

1. **`gbfs.js`** reads Valenbisi's official GBFS v2 feeds (`station_information` + `station_status` at `api.cyclocity.fr/contracts/valence/gbfs/v2`).
   - **Caching:** info for 1 h, status for 30 s. One download is shared between concurrent calls, and data up to 10 min old is served if a refresh fails.
   - **`stale`:** only reflects the *status* feed.
   - **`normalize()`:** joins the two feeds into the flat station shape everything else uses (`id, name, address, lat, lon, capacity, installed, renting, returning, bikes, docks, bikesDisabled, docksDisabled`).
2. **`stations.js`** holds the business rules.
   - **Eligibility:** for `rent`, a station must be installed, renting and have bikes > 0. For `return`, installed, returning and docks > 0.
   - **`findNearby()`:** ranks by straight-line distance only and returns `RESULT_LIMIT` (3). It returns `tooFar` when the nearest *installed* station is over 10 km away.
   - **`displayName()`:** prefers `address`, because GBFS `name` values look like `_GUILLEN_DE_CASTRO`.
3. **`geo.js`:** haversine distance, walking time (× 1.3 detour, 80 m/min), and `m`/`km` formatting with a decimal comma.
4. **`callback.js`:** the bot is **stateless**. Mode and coordinates travel inside the inline buttons, as `l:<r|d>:<lat>:<lon>` (list or refresh) and `s:<station_id>` (map pin).
   - Telegram caps button data at 64 bytes.
   - Button data can be forged by the client, so `parseCallback()` is strict and returns `null` for anything unexpected. Any new button type needs an encoder, a strict parser, and rejection tests.
5. **`messages.js`:** every user-facing string and keyboard.
   - The text is Spanish and plain, with no `parse_mode`, so names never need escaping.
   - It's kept as one module so translations (planned) slot in here.

### Non-obvious constraints (each one was a real bug)

- **Handlers go on `safe = bot.errorBoundary(...)`, not just `bot.catch`.** On the webhook path (`handleUpdate`), `bot.catch` doesn't apply. An unhandled error becomes an HTTP error, and Telegram then retries the update repeatedly.
- **`worker.js` checks the `X-Telegram-Bot-Api-Secret-Token` header itself (constant time) before calling grammY.** grammY's `webhookCallback` calls `getMe` before checking the secret. The worker answers only `POST /telegram`; everything else is 404, or 401 with a bad secret. It answers within 9 s (`onTimeout: 'return'`) so Telegram doesn't retry.
- **Inline button URLs must be `http(s)://` or `tg://`.** Telegram rejected a `geo:` link. "Cómo llegar" uses Google Maps directions. `sendVenue` is retried without buttons on any 400, so the user always gets the pin.
- **`editOrReply()`** ignores "message is not modified" (a refresh with no changes) and sends a new message when the old one can't be edited.
- **Never log user IDs, names, usernames or coordinates.** The README promises this, and Workers Logs are on.

## Tests

- **Offline only.** Network access is injected: `createStationSource({ fetch, now })`; bot tests intercept Telegram with `bot.api.config.use(...)`; worker tests pass `botConfig: { botInfo, client: { fetch } }`.
- **Fixtures** (`test/fixtures/`) are trimmed real GBFS feeds with **hand-set availability**, so every rule has a known answer.
  - From `CITY_CENTRE`, rent ranks `40, 11, 17` and return ranks `15, 17, 12`. Station `501` is uninstalled and `148` is closed.
  - Changing fixture values breaks expectations across several test files. Prefer overriding stations inside a test.
- **Timeout tests:** `AbortSignal.timeout` uses an unref'd timer, so a test waiting on it needs a ref'd `setTimeout` to keep the process alive.

## Deployment and operations

- **Production:** Cloudflare Worker `valenbisibot` at `https://valenbisibot.dansmachina.com/telegram`, configured in `cloudflare.config.ts`.
  - **CLI:** use the **`cf` CLI**, not Wrangler. There is no Wrangler config; don't add one.
  - **Addresses:** the custom domain only. `workersDev` and `previewUrls` are off.
- **Deploying is a production action.** Ask before running `pnpm worker:deploy` or `pnpm telegram:setup <url>`.
  - **Script names:** use `pnpm worker:deploy`, not `pnpm deploy`, which is a built-in pnpm command.
  - **Secrets:** `TELEGRAM_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` live in `.env.secrets` (git-ignored; template in `.env.secrets.example`). They're uploaded with `cf deploy --secrets-file .env.secrets` and persist across deploys. Never print them.
  - **Webhook:** `pnpm telegram:setup <url>` sets it and the command menu. `--status` shows the last delivery error, `--delete` reverts to polling.
- **Firewall:** a WAF custom rule on the `dansmachina.com` zone blocks everything to that host except `POST /telegram` from Telegram's webhook ranges (`149.154.160.0/20`, `91.108.4.0/22`). Requests from a dev machine therefore get **403 by design**. If the bot stops answering and `--status` shows 403, check whether Telegram has published new ranges.
- **Local development:** `pnpm dev` needs a **separate test bot** in `.env`. Telegram won't serve long polling for a bot that has a webhook.
- **Dependency install scripts:** pnpm blocks them by default. Only `workerd` is allowed (`pnpm-workspace.yaml` → `allowBuilds`). Allow new ones explicitly and sparingly.
- **Logs:** `cf observability tail --worker valenbisibot`.

## Repository rules

- **`master` is protected:**
  - Changes land through a PR (squash merge only).
  - The CI job named **`check`** must pass. Renaming that job blocks all merges.
  - **Commits must be signed.**
  - Force-pushes and deletion are blocked.
- **Commit style:** Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, …).
- **No AI attribution** in commits or PR descriptions: no `Co-Authored-By` trailers or "Generated with" lines.
- **CI** (`.github/workflows/ci.yml`) runs `pnpm install --frozen-lockfile`, `pnpm test` and `pnpm audit --prod`. Actions are pinned to commit SHAs (keep the version comment), and Dependabot updates them.
- **`docs/` is git-ignored:** it holds private design notes. Don't commit or link it.
- **Data attribution:** station data is © JCDecaux/Valenbisi under the JCDecaux Open Licence. Keep the "Datos: JCDecaux/Valenbisi" footer in bot replies.
