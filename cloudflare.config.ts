import { bindings, defineConfig } from 'cf/config';

import * as entrypoint from './src/worker.js' with { type: 'cf-worker' };

export default defineConfig({
    worker: {
        name: 'valenbisibot',
        compatibilityDate: '2026-12-16',
        entrypoint,
        // Telegram calls https://valenbisibot.<subdomain>.workers.dev/telegram
        workersDev: true,
        // Version/preview URLs would expose extra copies of the webhook endpoint.
        previewUrls: false,
        // Logs contain no user data: the bot never logs IDs, names or locations.
        observability: { enabled: true },
        env: {
            TELEGRAM_TOKEN: bindings.secret(),
            TELEGRAM_WEBHOOK_SECRET: bindings.secret(),
        },
    },
});
