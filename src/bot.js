import { Bot, GrammyError } from 'grammy';
import { parseCallback } from './callback.js';
import * as msg from './messages.js';
import { findNearby } from './stations.js';

/**
 * Builds the bot. Only Telegram wiring lives here; rules are in stations.js and
 * text in messages.js. `getStations` is injected so tests and other runtimes
 * can provide their own data source.
 */
export function createBot(token, { getStations, botConfig } = {}) {
    if (typeof getStations !== 'function') {
        throw new Error('createBot: getStations is required');
    }
    const bot = new Bot(token, botConfig);
    // errorBoundary (not just bot.catch) so errors are also handled when updates
    // arrive through handleUpdate/webhooks, where bot.catch does not apply.
    const safe = bot.errorBoundary(({ error }) => logError(error));
    bot.catch(({ error }) => logError(error));

    safe.command('start', (ctx) => {
        const isPrivate = ctx.chat.type === 'private';
        return ctx.reply(msg.welcome(ctx.from?.first_name ?? '', { isPrivate }), privateKeyboard(ctx));
    });

    safe.command('ayuda', (ctx) => ctx.reply(msg.help({ isPrivate: ctx.chat.type === 'private' }), privateKeyboard(ctx)));

    safe.command('acerca_de', (ctx) => ctx.reply(msg.about(), { link_preview_options: { is_disabled: true } }));

    // Also matches venues, which carry a location.
    safe.on('message:location', (ctx) => {
        const { latitude, longitude } = ctx.message.location;
        const { text, reply_markup } = msg.chooseMode({ lat: latitude, lon: longitude });
        return ctx.reply(text, { reply_markup });
    });

    safe.chatType('private').on('message:text', (ctx) => ctx.reply(msg.help({ isPrivate: true }), privateKeyboard(ctx)));

    safe.on('callback_query:data', async (ctx) => {
        const action = parseCallback(ctx.callbackQuery.data);
        if (!action) {
            return ctx.answerCallbackQuery({ text: msg.EXPIRED });
        }
        if (action.type === 'location') {
            return showNearby(ctx, action.mode, action.point);
        }
        return showStation(ctx, action.id);
    });

    async function showNearby(ctx, mode, point) {
        await ctx.answerCallbackQuery();
        let data;
        try {
            data = await getStations();
        } catch (err) {
            console.log(`[ERROR] - fetching stations - ${err.message}`);
            return editOrReply(ctx, msg.dataError(mode, point));
        }
        const { tooFar, results } = findNearby(data.stations, point, mode);
        return editOrReply(ctx, tooFar ? msg.tooFar() : msg.results(mode, point, results, data));
    }

    async function showStation(ctx, id) {
        let data;
        try {
            data = await getStations();
        } catch (err) {
            console.log(`[ERROR] - fetching stations - ${err.message}`);
            return ctx.answerCallbackQuery({ text: msg.DATA_ERROR });
        }
        const station = data.stations.find((s) => s.id === id);
        if (!station) {
            return ctx.answerCallbackQuery({ text: msg.EXPIRED });
        }
        await ctx.answerCallbackQuery();
        const v = msg.venue(station);
        try {
            await ctx.replyWithVenue(v.latitude, v.longitude, v.title, v.address, {
                reply_markup: msg.directionsKeyboard(station),
            });
        } catch (err) {
            // Never leave the user without the pin: if Telegram rejects the
            // request (e.g. the button), resend the venue on its own.
            if (!(err instanceof GrammyError && err.error_code === 400)) {
                throw err;
            }
            console.log(`[WARN] - sendVenue rejected (${err.description}); retrying without buttons`);
            await ctx.replyWithVenue(v.latitude, v.longitude, v.title, v.address);
        }
    }

    return bot;
}

function logError(error) {
    if (error instanceof GrammyError) {
        if (error.error_code === 403) {
            return; // the user blocked the bot
        }
        console.log(`[ERROR] - Telegram ${error.method}: ${error.description}`);
    } else {
        console.log('[ERROR] - ', error);
    }
}

function privateKeyboard(ctx) {
    return ctx.chat.type === 'private' ? { reply_markup: msg.locationKeyboard } : {};
}

/** Edits the message that holds the buttons; sends a new one if it can't be edited. */
async function editOrReply(ctx, { text, reply_markup }) {
    try {
        await ctx.editMessageText(text, { reply_markup });
    } catch (err) {
        if (err instanceof GrammyError && /message is not modified/i.test(err.description)) {
            return; // refresh with identical content
        }
        if (err instanceof GrammyError && err.error_code === 400) {
            await ctx.reply(text, { reply_markup }); // e.g. message too old to edit
            return;
        }
        throw err;
    }
}
