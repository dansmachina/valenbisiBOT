// Cloudflare Workers entry point: Telegram delivers updates to POST /telegram
// (webhook). For local development with long polling, use src/main.js instead.

import { webhookCallback } from 'grammy';
import { createBot } from './bot.js';
import { createStationSource } from './gbfs.js';

export const WEBHOOK_PATH = '/telegram';
const SECRET_HEADER = 'X-Telegram-Bot-Api-Secret-Token';
// Answer Telegram before its own timeout so it doesn't retry the update.
const HANDLER_TIMEOUT_MS = 9_000;

/** Constant-time string comparison, so the secret can't be guessed by timing. */
export function safeEqual(a, b) {
    const enc = new TextEncoder();
    const x = enc.encode(a ?? '');
    const y = enc.encode(b ?? '');
    let diff = x.length ^ y.length;
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
    }
    return diff === 0;
}

/**
 * Builds the Worker. The bot and the station cache live as long as the Worker
 * instance (isolate), so warm instances reuse cached data.
 * Options are for tests: a custom station source and grammY bot config.
 */
export function createWorker({ stationSource = createStationSource(), botConfig } = {}) {
    let handleUpdate;

    function getHandler(env) {
        if (!handleUpdate) {
            const bot = createBot(env.TELEGRAM_TOKEN, { getStations: stationSource.getStations, botConfig });
            handleUpdate = webhookCallback(bot, 'cloudflare-mod', {
                secretToken: env.TELEGRAM_WEBHOOK_SECRET,
                onTimeout: 'return',
                timeoutMilliseconds: HANDLER_TIMEOUT_MS,
            });
        }
        return handleUpdate;
    }

    return {
        async fetch(request, env) {
            const { pathname } = new URL(request.url);
            if (request.method !== 'POST' || pathname !== WEBHOOK_PATH) {
                return new Response('Not found', { status: 404 });
            }
            if (!env.TELEGRAM_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) {
                console.log('[ERROR] - TELEGRAM_TOKEN or TELEGRAM_WEBHOOK_SECRET is not set');
                return new Response('Service unavailable', { status: 503 });
            }
            // Checked here, before grammY, so unauthenticated requests never reach the Telegram API.
            if (!safeEqual(request.headers.get(SECRET_HEADER), env.TELEGRAM_WEBHOOK_SECRET)) {
                return new Response('Unauthorized', { status: 401 });
            }
            return getHandler(env)(request);
        },
    };
}

export default createWorker();
