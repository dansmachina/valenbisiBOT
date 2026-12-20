# Contributing

Thanks for your interest in improving valenbisiBOT! 🚲

## Before you start

- For bugs, check existing [issues](https://github.com/dansmachina/valenbisiBOT/issues) first, then open one using the bug report template.
- For new features or larger changes, please open an issue to discuss them before writing code.
- For security problems, follow [SECURITY.md](SECURITY.md) instead.

## Development setup

You need Node.js 22+ and [pnpm](https://pnpm.io). Create your own test bot with [@BotFather](https://t.me/BotFather). Never use the production bot's token. The production bot receives updates by webhook, so its token can't be used for local long polling anyway.

```sh
pnpm install
cp .env.example .env   # add your test bot token
pnpm dev
```

## Pull requests

1. Fork the repo and create a branch from `master`.
2. Keep changes focused. One topic per pull request.
3. Add or update tests, and make sure `pnpm test` passes. Tests never use the network.
4. Use clear commit messages, ideally following [Conventional Commits](https://www.conventionalcommits.org) (`fix: …`, `feat: …`, `docs: …`).
5. Never commit secrets. `.env` is git-ignored for a reason.

User-facing bot messages are written in Spanish.

## License

By contributing, you agree that your contributions will be licensed under the [GPL-3.0](LICENSE).
