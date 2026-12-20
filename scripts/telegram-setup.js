// Registers the Cloudflare Worker as the bot's webhook and sets the command menu.
//
//   pnpm telegram:setup https://valenbisibot.<subdomain>.workers.dev   # point Telegram at the Worker
//   pnpm telegram:setup --status                                      # show the current webhook
//   pnpm telegram:setup --delete                                      # remove it (back to long polling)
//
// Reads TELEGRAM_TOKEN and TELEGRAM_WEBHOOK_SECRET from .env.secrets. Never prints them.

import { COMMANDS } from '../src/messages.js';
import { WEBHOOK_PATH } from '../src/worker.js';

const { TELEGRAM_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret } = process.env;
const [arg] = process.argv.slice(2);

if (!token) {
    fail('TELEGRAM_TOKEN is not set (expected in .env.secrets)');
}

async function call(method, params = {}) {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(params),
    });
    const body = await res.json();
    if (!body.ok) {
        fail(`${method} failed: ${body.description}`);
    }
    return body.result;
}

function fail(message) {
    console.error(`✖ ${message}`);
    process.exit(1);
}

async function status() {
    const info = await call('getWebhookInfo');
    console.log(`Webhook URL:      ${info.url || '(none: long polling)'}`);
    console.log(`Pending updates:  ${info.pending_update_count}`);
    console.log(`Allowed updates:  ${(info.allowed_updates ?? ['(default)']).join(', ')}`);
    if (info.last_error_date) {
        console.log(`Last error:       ${new Date(info.last_error_date * 1000).toISOString()} ${info.last_error_message}`);
    }
}

if (arg === '--status') {
    await status();
} else if (arg === '--delete') {
    await call('deleteWebhook');
    console.log('✔ Webhook removed. The bot can use long polling again (pnpm start).');
} else {
    if (!arg) {
        fail('Usage: pnpm telegram:setup <worker URL> | --status | --delete');
    }
    if (!secret || !/^[A-Za-z0-9_-]{32,256}$/.test(secret)) {
        fail('TELEGRAM_WEBHOOK_SECRET must be 32–256 characters of A–Z, a–z, 0–9, _ or - (try: openssl rand -hex 32)');
    }
    const url = new URL(WEBHOOK_PATH, arg);
    if (url.protocol !== 'https:') {
        fail('The Worker URL must use https');
    }
    const me = await call('getMe');
    await call('setWebhook', {
        url: url.href,
        secret_token: secret,
        allowed_updates: ['message', 'callback_query'],
        drop_pending_updates: true,
        max_connections: 10,
    });
    await call('setMyCommands', { commands: COMMANDS });
    console.log(`✔ @${me.username} now receives updates at ${url.href}`);
    await status();
}
