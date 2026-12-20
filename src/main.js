import { createBot } from './bot.js';
import { createStationSource } from './gbfs.js';
import { COMMANDS } from './messages.js';

const token = process.env.TELEGRAM_TOKEN;
if (!token) {
    console.error('[ERROR] - TELEGRAM_TOKEN is not set (see .env.example)');
    process.exit(1);
}

const source = createStationSource();
const bot = createBot(token, { getStations: source.getStations });

process.once('SIGINT', () => bot.stop());
process.once('SIGTERM', () => bot.stop());

await bot.api.setMyCommands(COMMANDS);
await bot.start({
    allowed_updates: ['message', 'callback_query'],
    onStart: ({ username }) => console.log(`[INFO] - @${username} started (long polling)`),
});
