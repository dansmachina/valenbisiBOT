# valenbisiBOT

[![CI](https://github.com/dansmachina/valenbisiBOT/actions/workflows/ci.yml/badge.svg)](https://github.com/dansmachina/valenbisiBOT/actions/workflows/ci.yml)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

An unofficial [Telegram] bot that finds the nearest [Valenbisi] station — València's public bike-sharing service — and tells you how many bikes and free docks it has right now.

> Un bot de Telegram no oficial para encontrar la estación de Valenbisi más cercana y ver cuántas bicis y huecos libres tiene en tiempo real.

## Features

- 📍 **Nearest station** — send your location and get the closest station with its address, status, free bikes and free docks, plus a map pin.
- 🔁 **Smart fallback** — if the nearest station has no bikes (or no free docks), the bot suggests the nearest one that does.
- ⚡ **Live data** — station availability comes from the [CityBikes API] on every request.
- 🔒 **Privacy-friendly** — no database, no accounts, and your location is never stored or logged.

## Usage

Open the bot in Telegram and:

| Action | What it does |
| --- | --- |
| `/start` | Shows a short welcome message |
| Send a 📎 **Location** | Replies with the nearest station and a map pin |
| `/acerca_de` | About the bot |

The bot replies in Spanish.

## Self-hosting

### Requirements

- [Node.js] 20 or newer
- [pnpm] (the version is pinned in `package.json`; with [Corepack] run `corepack enable`)
- A Telegram bot token from [@BotFather]

### Run it

```sh
git clone https://github.com/dansmachina/valenbisiBOT.git
cd valenbisiBOT
pnpm install

cp .env.example .env   # then put your token in .env
pnpm dev               # loads .env and starts the bot
```

In production, set the environment variables with your host's secret manager and run `pnpm start`.

### Configuration

| Variable | Required | Description |
| --- | --- | --- |
| `TELEGRAM_TOKEN` | Yes | Bot token from [@BotFather]. Keep it secret — anyone with it controls your bot. |

The bot uses long polling, so it needs no public URL or open ports. It just needs to stay running.

## How it works

1. The user sends a location.
2. The bot downloads the current list of Valenbisi stations from the [CityBikes API].
3. Stations are sorted by distance ([Geolib]), and the closest one is returned.
4. If it can't rent (no bikes) or return (no docks), the closest station that can is suggested as well.

Built with [Telegraf].

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) first. To report a security issue, follow [SECURITY.md](SECURITY.md) — please don't open a public issue.

## Acknowledgements

- Station data is provided by [CityBikes], an open bike-sharing data project.
- Listed in [awesome-comunitat-valenciana], a list of open-source software for the Comunitat Valenciana.

## Disclaimer

This is an independent, unofficial project. It isn't affiliated with or endorsed by Valenbisi, JCDecaux or the Ajuntament de València. Availability data may be delayed or inaccurate. Always check the station itself.

## License

[GPL-3.0](LICENSE) © dansmachina

[Telegram]: https://telegram.org
[Valenbisi]: https://www.valenbisi.es
[CityBikes]: https://citybik.es
[CityBikes API]: https://api.citybik.es/v2/
[Node.js]: https://nodejs.org
[pnpm]: https://pnpm.io
[Corepack]: https://nodejs.org/api/corepack.html
[@BotFather]: https://t.me/BotFather
[Telegraf]: https://telegraf.js.org
[Geolib]: https://github.com/manuelbieh/geolib
[awesome-comunitat-valenciana]: https://github.com/GeiserX/awesome-comunitat-valenciana
