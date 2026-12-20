import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCallback } from '../src/callback.js';
import * as msg from '../src/messages.js';
import { RENT, RETURN, findNearby } from '../src/stations.js';
import { CITY_CENTRE, UPDATED_AT, fixtureData } from './helpers/fixtures.js';

const NOW = UPDATED_AT.getTime() + 10_000;
const render = (mode, overrides) => {
    const data = fixtureData(overrides);
    const { results } = findNearby(data.stations, CITY_CENTRE, mode);
    return msg.results(mode, CITY_CENTRE, results, data, NOW);
};
const callbacks = (markup) => markup.inline_keyboard.flat().map((b) => parseCallback(b.callback_data));

test('results (rent): list, footer and buttons', () => {
    const { text, reply_markup } = render(RENT);
    assert.equal(text, [
        '🚲 Estaciones con bicis cerca de ti',
        '',
        '1. 🟡 Barcas, 11 · nº 40',
        '    130 m · ~3 min · 2 bicis (pocas)',
        '2. 🟢 Plaza Ayuntamiento - Cotanda · nº 11',
        '    150 m · ~3 min · 8 bicis',
        '3. 🟢 Xátiva - Bailén (Estación del Norte) · nº 17',
        '    290 m · ~5 min · 12 bicis',
        '',
        'Datos: JCDecaux/Valenbisi · 21:02',
    ].join('\n'));

    const [pins, actions] = reply_markup.inline_keyboard;
    assert.deepEqual(pins.map((b) => b.text), ['📍 1', '📍 2', '📍 3']);
    assert.deepEqual(actions.map((b) => b.text), ['🔄 Actualizar', '🅿️ Ver para dejar']);
    assert.deepEqual(callbacks(reply_markup).map((c) => c.id ?? c.mode), ['40', '11', '17', RENT, RETURN]);
});

test('results (return): singular unit and "pocos"', () => {
    const { text, reply_markup } = render(RETURN);
    assert.match(text, /^🅿️ Estaciones con huecos libres cerca de ti/);
    assert.match(text, /nº 15\n.* · 20 huecos\n/);
    assert.match(text, /nº 17\n.* · 3 huecos \(pocos\)/);
    assert.deepEqual(reply_markup.inline_keyboard[1].map((b) => b.text), ['🔄 Actualizar', '🚲 Ver para coger']);

    const one = fixtureData();
    one.stations = one.stations.map((s) => ({ ...s, docks: 1 }));
    const r = findNearby(one.stations, CITY_CENTRE, RETURN).results;
    assert.match(msg.results(RETURN, CITY_CENTRE, r, one, NOW).text, / · 1 hueco \(pocos\)/);
});

test('results: stale data gets an age warning, fresh data does not', () => {
    assert.match(msg.results(RENT, CITY_CENTRE, [], fixtureData({ stale: true }), NOW + 5 * 60_000).text,
        /\n⚠️ Datos de hace 5 min$/);
    assert.doesNotMatch(render(RENT).text, /⚠️/);
    assert.doesNotMatch(msg.results(RENT, CITY_CENTRE, [], fixtureData({ stale: true }), NOW).text, /⚠️/);
});

test('results: none available keeps refresh/switch buttons', () => {
    const { text, reply_markup } = msg.results(RENT, CITY_CENTRE, [], fixtureData(), NOW);
    assert.match(text, /^Ahora mismo no hay estaciones con bicis disponibles cerca\.\n\nDatos:/);
    assert.equal(reply_markup.inline_keyboard.length, 1);
    assert.deepEqual(callbacks(reply_markup).map((c) => c.mode), [RENT, RETURN]);
});

test('chooseMode and dataError carry valid payloads for the same point', () => {
    const choose = msg.chooseMode(CITY_CENTRE);
    assert.deepEqual(callbacks(choose.reply_markup), [
        { type: 'location', mode: RENT, point: CITY_CENTRE },
        { type: 'location', mode: RETURN, point: CITY_CENTRE },
    ]);
    const err = msg.dataError(RETURN, CITY_CENTRE);
    assert.equal(err.text, msg.DATA_ERROR);
    assert.deepEqual(callbacks(err.reply_markup), [{ type: 'location', mode: RETURN, point: CITY_CENTRE }]);
});

test('venue and directions link', () => {
    const station = fixtureData().stations.find((s) => s.id === '40');
    assert.deepEqual(msg.venue(station), {
        latitude: station.lat,
        longitude: station.lon,
        title: 'Barcas, 11 · nº 40',
        address: '🚲 2 bicis · 🅿️ 0 huecos',
    });
    const [[button]] = msg.directionsKeyboard(station).inline_keyboard;
    assert.equal(button.url, `geo:${station.lat},${station.lon}?q=${station.lat},${station.lon}(Barcas%2C%2011)`);

    const withParens = fixtureData().stations.find((s) => s.id === '17');
    const url = msg.directionsKeyboard(withParens).inline_keyboard[0][0].url;
    assert.match(url, /\(X%C3%A1tiva%20-%20Bail%C3%A9n%20%28Estaci%C3%B3n%20del%20Norte%29\)$/);
});

test('help and welcome only mention the location button in private chats', () => {
    assert.match(msg.welcome('Ana', { isPrivate: true }), /^👋 Hola, Ana\.\n.*\n\nPulsa «📍 Enviar mi ubicación»/s);
    assert.doesNotMatch(msg.welcome('Ana', { isPrivate: false }), /Pulsa/);
    assert.match(msg.help({ isPrivate: true }), /Pulsa «📍 Enviar mi ubicación»/);
    assert.doesNotMatch(msg.help({ isPrivate: false }), /Pulsa/);
    assert.match(msg.about(), /JCDecaux\/Valenbisi \(Open Licence\)/);
});
