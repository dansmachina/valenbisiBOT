# valenbisiBOT

[![CI](https://github.com/dansmachina/valenbisiBOT/actions/workflows/ci.yml/badge.svg)](https://github.com/dansmachina/valenbisiBOT/actions/workflows/ci.yml)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![listed on awesome-comunitat-valenciana](https://img.shields.io/badge/listed%20on-awesome--comunitat--valenciana-FFB81C?style=flat&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxNCAxNCI+PGcgZmlsbD0iI0ZGQjgxQyI+PHJlY3QgeD0iNiIgeT0iMiIgd2lkdGg9IjIiIGhlaWdodD0iNCIvPjxyZWN0IHg9IjQiIHk9IjQiIHdpZHRoPSIyIiBoZWlnaHQ9IjIiLz48cmVjdCB4PSI4IiB5PSI0IiB3aWR0aD0iMiIgaGVpZ2h0PSIyIi8+PHJlY3QgeD0iMiIgeT0iMyIgd2lkdGg9IjIiIGhlaWdodD0iNCIvPjxyZWN0IHg9IjEwIiB5PSIzIiB3aWR0aD0iMiIgaGVpZ2h0PSI0Ii8+PHJlY3QgeD0iMCIgeT0iMiIgd2lkdGg9IjIiIGhlaWdodD0iMyIvPjxyZWN0IHg9IjEyIiB5PSIyIiB3aWR0aD0iMiIgaGVpZ2h0PSIzIi8+PHJlY3QgeD0iNSIgeT0iOCIgd2lkdGg9IjQiIGhlaWdodD0iMiIvPjxyZWN0IHg9IjQiIHk9IjEwIiB3aWR0aD0iNiIgaGVpZ2h0PSIyIi8+PHJlY3QgeD0iNSIgeT0iMTIiIHdpZHRoPSIyIiBoZWlnaHQ9IjIiLz48cmVjdCB4PSI3IiB5PSIxMiIgd2lkdGg9IjIiIGhlaWdodD0iMiIvPjwvZz48L3N2Zz4=&labelColor=0056A0)](https://github.com/GeiserX/awesome-comunitat-valenciana#readme)

An unofficial [Telegram] bot that finds the nearest [Valenbisi] station — València's public bike-sharing service — and tells you how many bikes and free docks it has right now.

> Un bot de Telegram no oficial para encontrar la estación de Valenbisi más cercana y ver cuántas bicis y huecos libres tiene en tiempo real.

## Features

- 🚲 **Take or leave a bike.** Send your location, choose what you want to do, and get the 3 nearest stations that can actually serve you: with bikes to take, or free docks to leave one.
- 📏 **Distance and walking time** for each station, plus 🟢/🟡 availability at a glance.
- 📍 **Map pin** for any station, with a link to open it in your maps app.
- 🔄 **One-tap refresh**, and switching between "take" and "leave" without sending your location again.
- ⚡ **Live official data** from Valenbisi's [GBFS] feed, published by JCDecaux.
- 🔒 **Privacy-friendly.** No database, no accounts, and your location is never stored or logged.

## Usage

Open the bot in Telegram and:

| Action | What it does |
| --- | --- |
| Send a 📍 **location** | Asks whether you want to take or leave a bike, then lists the 3 nearest suitable stations |
| `/start`, `/ayuda` | How to use the bot |
| `/acerca_de` | About the bot and its data |

The bot replies in Spanish.

## Self-hosting

### Requirements

- [Node.js] 22 or newer
- [pnpm] (the version is pinned in `package.json`; with [Corepack] run `corepack enable`)
- A Telegram bot token from [@BotFather]

### Run it

```sh
git clone https://github.com/dansmachina/valenbisiBOT.git
cd valenbisiBOT
pnpm install

cp .env.example .env   # then put a test bot's token in .env
pnpm dev               # loads .env and starts the bot with long polling
```

Use a separate test bot for local development. Telegram can't deliver updates by webhook and long polling at the same time, so a bot whose webhook points at the Worker can't also be polled locally.

### Configuration

| Variable | Required | Description |
| --- | --- | --- |
| `TELEGRAM_TOKEN` | Yes | Bot token from [@BotFather]. Keep it secret — anyone with it controls your bot. |

`pnpm dev` and `pnpm start` use long polling, so they need no public URL or open ports.

## Deploying to Cloudflare Workers

The production bot runs on [Cloudflare Workers] (the free plan is enough). Telegram sends each update to `POST /telegram` on the Worker, with a secret header the Worker checks. The setup is in `cloudflare.config.ts` and is deployed with the [`cf` CLI][cf].

One-time setup:

```sh
cf auth login
cp .env.secrets.example .env.secrets    # production token + a random webhook secret
pnpm worker:deploy --secrets-file .env.secrets
pnpm telegram:setup https://<your Worker's domain>
```

`worker:deploy` prints the Worker's URL. The production bot uses a custom domain set in `cloudflare.config.ts` (`domains`); for your own deployment, change it, or remove it and set `workersDev: true` to use a `workers.dev` address. `telegram:setup` points the bot's webhook at it and sets the command menu. Secrets stay on the Worker between deploys, so later releases only need `pnpm worker:deploy`.

| Command | What it does |
| --- | --- |
| `pnpm worker:deploy` | Build and deploy a new version of the Worker |
| `pnpm telegram:setup --status` | Show the webhook URL, pending updates and the last delivery error |
| `pnpm telegram:setup --delete` | Remove the webhook, for example to go back to long polling |
| `cf workers secrets update <NAME> --worker valenbisibot` | Change one secret |
| `cf observability tail --worker valenbisibot` | Stream the Worker's logs |

## How it works

1. The user sends a location, and the bot asks: take a bike or leave one?
2. The bot reads Valenbisi's official [GBFS] feeds. Station details are cached for 1 hour and live availability for 30 seconds. If a refresh fails, data up to 10 minutes old is used, with a warning.
3. Stations that are out of service, closed for renting/returning, or have no bikes/docks are skipped. The rest are sorted by straight-line distance, and the nearest 3 are shown. If no station is within 10 km, the user is told the bot only works in València.
4. The user's coordinates travel inside the message buttons, so the bot stays stateless and runs the same on Node (long polling) and on Workers (webhook).

The code is split into small modules in `src/`: data (`gbfs.js`), distance maths (`geo.js`), rules (`stations.js`), button data (`callback.js`), text (`messages.js`), Telegram wiring (`bot.js`), and the two entry points: `main.js` (Node, long polling) and `worker.js` (Cloudflare Workers, webhook). The tests in `test/` run offline with `pnpm test`. Built with [grammY].

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) first. To report a security issue, follow [SECURITY.md](SECURITY.md) — please don't open a public issue.

## Acknowledgements

- Station data © JCDecaux/Valenbisi, published as [GBFS] under the [JCDecaux Open Licence](https://developer.jcdecaux.com/files/Open-Licence-fr.pdf).
- Earlier versions used the [CityBikes] API. Thanks to that open bike-sharing data project.
- Listed in [awesome-comunitat-valenciana], a list of open-source software for the Comunitat Valenciana.

## Disclaimer

This is an independent, unofficial project. It isn't affiliated with or endorsed by Valenbisi, JCDecaux or the Ajuntament de València. Availability data may be delayed or inaccurate. Always check the station itself.

## License

[GPL-3.0](LICENSE) © dansmachina

[Telegram]: https://telegram.org
[Valenbisi]: https://www.valenbisi.es
[CityBikes]: https://citybik.es
[GBFS]: https://gbfs.org
[Node.js]: https://nodejs.org
[pnpm]: https://pnpm.io
[Corepack]: https://nodejs.org/api/corepack.html
[@BotFather]: https://t.me/BotFather
[grammY]: https://grammy.dev
[Cloudflare Workers]: https://developers.cloudflare.com/workers/
[cf]: https://developers.cloudflare.com/cf/
[awesome-comunitat-valenciana]: https://github.com/GeiserX/awesome-comunitat-valenciana
