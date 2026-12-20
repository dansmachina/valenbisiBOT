import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createBot } from '../src/bot.js';
import * as msg from '../src/messages.js';
import { CITY_CENTRE, fixtureData } from './helpers/fixtures.js';

const USER = { id: 42, is_bot: false, first_name: 'Ana' };
const PRIVATE = { id: 42, type: 'private', first_name: 'Ana' };
const GROUP = { id: -100, type: 'group', title: 'Bici' };
const BOT_INFO = {
    id: 1, is_bot: true, first_name: 'Valenbisi', username: 'test_bot',
    can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false,
    can_connect_to_business: false, has_main_web_app: false,
};

let calls;
let failures; // method -> { error_code, description }
let getStations;
let updateId = 0;

/** Builds a bot whose Telegram API calls are recorded instead of sent. */
function makeBot() {
    const bot = createBot('1:test', { getStations: () => getStations(), botConfig: { botInfo: BOT_INFO } });
    bot.api.config.use(async (prev, method, payload) => {
        calls.push({ method, payload });
        const failure = failures[method];
        if (failure) {
            delete failures[method]; // fail once
            return { ok: false, ...failure };
        }
        return { ok: true, result: method.startsWith('send') ? { message_id: 99, date: 0, chat: PRIVATE } : true };
    });
    return bot;
}

const message = (extra, chat = PRIVATE) => ({
    update_id: ++updateId,
    message: { message_id: updateId, date: 0, chat, from: USER, ...extra },
});
const command = (name, chat) => message({ text: `/${name}`, entities: [{ type: 'bot_command', offset: 0, length: name.length + 1 }] }, chat);
const press = (data) => ({
    update_id: ++updateId,
    callback_query: {
        id: String(updateId), from: USER, chat_instance: 'c', data,
        message: { message_id: 7, date: 0, chat: PRIVATE, from: { ...BOT_INFO }, text: 'old' },
    },
});
const methods = () => calls.map((c) => c.method);
const buttons = (payload) => payload.reply_markup.inline_keyboard.flat();

beforeEach(() => {
    calls = [];
    failures = {};
    getStations = async () => fixtureData();
});

test('/start greets and offers the location keyboard in private chats', async () => {
    await makeBot().handleUpdate(command('start'));
    assert.deepEqual(methods(), ['sendMessage']);
    assert.match(calls[0].payload.text, /^👋 Hola, Ana\./);
    assert.deepEqual(calls[0].payload.reply_markup, msg.locationKeyboard);
});

test('/start in a group has no location keyboard', async () => {
    await makeBot().handleUpdate(command('start', GROUP));
    assert.equal(calls[0].payload.reply_markup, undefined);
});

test('any private text gets help; group text is ignored', async () => {
    const bot = makeBot();
    await bot.handleUpdate(message({ text: 'hola' }));
    assert.equal(calls[0].payload.text, msg.help({ isPrivate: true }));
    calls = [];
    await bot.handleUpdate(message({ text: 'hola' }, GROUP));
    assert.deepEqual(calls, []);
});

test('full flow: location → choose → list → station pin', async () => {
    const bot = makeBot();

    await bot.handleUpdate(message({ location: { latitude: CITY_CENTRE.lat, longitude: CITY_CENTRE.lon } }));
    assert.deepEqual(methods(), ['sendMessage']);
    const [rent] = buttons(calls[0].payload);
    assert.equal(rent.text, '🚲 Coger bici');

    calls = [];
    await bot.handleUpdate(press(rent.callback_data));
    assert.deepEqual(methods(), ['answerCallbackQuery', 'editMessageText']);
    const edit = calls[1].payload;
    assert.equal(edit.message_id, 7);
    assert.match(edit.text, /^🚲 Estaciones con bicis cerca de ti\n\n1\. 🟡 Barcas, 11 · nº 40/);
    const pin = buttons(edit)[0];
    assert.equal(pin.callback_data, 's:40');

    calls = [];
    await bot.handleUpdate(press(pin.callback_data));
    assert.deepEqual(methods(), ['answerCallbackQuery', 'sendVenue']);
    assert.equal(calls[1].payload.title, 'Barcas, 11 · nº 40');
    assert.match(calls[1].payload.reply_markup.inline_keyboard[0][0].url, /^https:\/\/www\.google\.com\/maps\/dir\//);
});

test('venues are treated as locations', async () => {
    await makeBot().handleUpdate(message({
        location: { latitude: CITY_CENTRE.lat, longitude: CITY_CENTRE.lon },
        venue: { location: { latitude: CITY_CENTRE.lat, longitude: CITY_CENTRE.lon }, title: 'Lonja', address: 'X' },
    }));
    assert.equal(calls[0].payload.text, '📍 ¿Qué quieres hacer?');
});

test('a venue rejected by Telegram is resent without buttons', async (t) => {
    t.mock.method(console, 'log', () => {});
    // The real error Telegram returned for the earlier geo: link
    failures.sendVenue = { error_code: 400, description: "Bad Request: inline keyboard button URL 'geo:1,2' is invalid: Wrong port number specified in the URL" };
    await makeBot().handleUpdate(press('s:40'));
    assert.deepEqual(methods(), ['answerCallbackQuery', 'sendVenue', 'sendVenue']);
    assert.equal(calls[2].payload.reply_markup, undefined);
});

test('forged or unknown button data answers "expired" and does nothing else', async () => {
    const bot = makeBot();
    for (const data of ['l:r:999.00000:0.00000', 'junk', 's:12345']) {
        calls = [];
        await bot.handleUpdate(press(data));
        assert.deepEqual(methods(), ['answerCallbackQuery'], data);
        assert.equal(calls[0].payload.text, msg.EXPIRED);
    }
});

test('data errors show a retry button', async (t) => {
    t.mock.method(console, 'log', () => {});
    getStations = async () => { throw new Error('down'); };
    await makeBot().handleUpdate(press('l:d:39.46990:-0.37630'));
    const edit = calls[1].payload;
    assert.equal(edit.text, msg.DATA_ERROR);
    assert.equal(buttons(edit)[0].callback_data, 'l:d:39.46990:-0.37630');
});

test('far away users are told the bot only works in València', async () => {
    await makeBot().handleUpdate(press('l:r:40.41680:-3.70380'));
    assert.equal(calls[1].payload.text, msg.tooFar().text);
});

test('unchanged refresh is silent; uneditable message gets a new one', async () => {
    const bot = makeBot();
    failures.editMessageText = { error_code: 400, description: 'Bad Request: message is not modified' };
    await bot.handleUpdate(press('l:r:39.46990:-0.37630'));
    assert.deepEqual(methods(), ['answerCallbackQuery', 'editMessageText']);

    calls = [];
    failures.editMessageText = { error_code: 400, description: "Bad Request: message can't be edited" };
    await bot.handleUpdate(press('l:r:39.46990:-0.37630'));
    assert.deepEqual(methods(), ['answerCallbackQuery', 'editMessageText', 'sendMessage']);
    assert.match(calls[2].payload.text, /^🚲 Estaciones/);
});

test('blocked-user errors are swallowed', async (t) => {
    const log = t.mock.method(console, 'log', () => {});
    failures.sendMessage = { error_code: 403, description: 'Forbidden: bot was blocked by the user' };
    await makeBot().handleUpdate(command('start'));
    assert.equal(log.mock.callCount(), 0);
});

test('other Telegram errors are logged, not thrown (safe for webhooks)', async (t) => {
    const log = t.mock.method(console, 'log', () => {});
    failures.sendMessage = { error_code: 500, description: 'Internal Server Error' };
    await makeBot().handleUpdate(command('start'));
    assert.equal(log.mock.callCount(), 1);
    assert.match(log.mock.calls[0].arguments[0], /Telegram sendMessage: Internal Server Error/);
});
