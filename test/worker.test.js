import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { WEBHOOK_PATH, createWorker, safeEqual } from '../src/worker.js';
import { CITY_CENTRE, fixtureData } from './helpers/fixtures.js';

const ENV = { TELEGRAM_TOKEN: '1:test', TELEGRAM_WEBHOOK_SECRET: 'the-secret_123' };
const BOT_INFO = {
    id: 1, is_bot: true, first_name: 'Valenbisi', username: 'test_bot',
    can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false,
    can_connect_to_business: false, has_main_web_app: false,
};
const CHAT = { id: 42, type: 'private', first_name: 'Ana' };

let telegramCalls;
let stationCalls;

/** Fake Telegram Bot API: records the method and payload of every call. */
async function fakeTelegramFetch(url, init) {
    const method = String(url).split('/').pop();
    telegramCalls.push({ method, payload: JSON.parse(init.body ?? '{}') });
    return Response.json({ ok: true, result: { message_id: 1, date: 0, chat: CHAT } });
}

function makeWorker() {
    return createWorker({
        stationSource: { getStations: async () => { stationCalls++; return fixtureData(); } },
        botConfig: { botInfo: BOT_INFO, client: { fetch: fakeTelegramFetch } },
    });
}

const update = (extra) => ({
    update_id: 1,
    message: { message_id: 1, date: 0, chat: CHAT, from: { id: 42, is_bot: false, first_name: 'Ana' }, ...extra },
});
const request = (body, { secret = ENV.TELEGRAM_WEBHOOK_SECRET, path = WEBHOOK_PATH, method = 'POST' } = {}) =>
    new Request(`https://valenbisibot.example.workers.dev${path}`, {
        method,
        headers: { 'content-type': 'application/json', ...(secret ? { 'X-Telegram-Bot-Api-Secret-Token': secret } : {}) },
        body: method === 'POST' ? JSON.stringify(body) : undefined,
    });

beforeEach(() => {
    telegramCalls = [];
    stationCalls = 0;
});

test('a valid update is handled and answered with 200', async () => {
    const res = await makeWorker().fetch(request(update({ location: { latitude: CITY_CENTRE.lat, longitude: CITY_CENTRE.lon } })), ENV);
    assert.equal(res.status, 200);
    assert.deepEqual(telegramCalls.map((c) => c.method), ['sendMessage']);
    assert.equal(telegramCalls[0].payload.text, '📍 ¿Qué quieres hacer?');
});

test('the station source is shared across updates in one Worker instance', async () => {
    const worker = makeWorker();
    const press = {
        update_id: 2,
        callback_query: {
            id: '1', from: { id: 42, is_bot: false, first_name: 'Ana' }, chat_instance: 'c',
            data: 'l:r:39.46990:-0.37630', message: { message_id: 7, date: 0, chat: CHAT, text: 'old' },
        },
    };
    assert.equal((await worker.fetch(request(press), ENV)).status, 200);
    assert.equal((await worker.fetch(request({ ...press, update_id: 3 }), ENV)).status, 200);
    assert.equal(stationCalls, 2);
    assert.deepEqual(telegramCalls.map((c) => c.method),
        ['answerCallbackQuery', 'editMessageText', 'answerCallbackQuery', 'editMessageText']);
});

test('wrong or missing secret is rejected before reaching Telegram', async () => {
    const worker = makeWorker();
    for (const secret of [null, 'wrong', `${ENV.TELEGRAM_WEBHOOK_SECRET}x`, ENV.TELEGRAM_WEBHOOK_SECRET.slice(0, -1)]) {
        const res = await worker.fetch(request(update({ text: 'hola' }), { secret }), ENV);
        assert.equal(res.status, 401, `secret ${secret}`);
    }
    assert.deepEqual(telegramCalls, []);
});

test('anything other than POST /telegram is 404', async () => {
    const worker = makeWorker();
    for (const opts of [{ method: 'GET' }, { path: '/' }, { path: '/telegram/' }, { path: '/other' }]) {
        assert.equal((await worker.fetch(request(update({ text: 'x' }), opts), ENV)).status, 404, JSON.stringify(opts));
    }
    assert.deepEqual(telegramCalls, []);
});

test('missing secrets in the environment give 503 and are logged', async (t) => {
    const log = t.mock.method(console, 'log', () => {});
    const res = await makeWorker().fetch(request(update({ text: 'x' })), { TELEGRAM_TOKEN: '1:test' });
    assert.equal(res.status, 503);
    assert.match(log.mock.calls[0].arguments[0], /not set/);
    assert.deepEqual(telegramCalls, []);
});

test('safeEqual compares exactly', () => {
    assert.equal(safeEqual('abc', 'abc'), true);
    assert.equal(safeEqual('abc', 'abd'), false);
    assert.equal(safeEqual('abc', 'ab'), false);
    assert.equal(safeEqual('', 'a'), false);
    assert.equal(safeEqual(null, 'a'), false);
    assert.equal(safeEqual('ñ', 'ñ'), true);
});
