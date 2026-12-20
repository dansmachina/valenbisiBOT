import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStationSource, normalize } from '../src/gbfs.js';
import { infoFeed, statusFeed, UPDATED_AT } from './helpers/fixtures.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

/** A fake fetch serving the fixture feeds, with switchable failures and a call log. */
function fakeFetch() {
    const fake = {
        calls: [],
        fail: { station_information: false, station_status: false },
        async fetch(url) {
            const name = new URL(url).pathname.split('/').pop().replace('.json', '');
            fake.calls.push(name);
            if (fake.fail[name] === 'network') {
                throw new TypeError('fetch failed');
            }
            if (fake.fail[name]) {
                return json({ error: 'nope' }, 503);
            }
            return json(name === 'station_information' ? infoFeed() : statusFeed());
        },
    };
    return fake;
}

function clock(start = 0) {
    const c = { t: start, now: () => c.t, advance: (ms) => { c.t += ms; } };
    return c;
}

test('normalize: joins both feeds into the flat station shape', () => {
    const stations = normalize(infoFeed(), statusFeed());
    assert.equal(stations.length, 9);
    assert.deepEqual(stations.find((s) => s.id === '17'), {
        id: '17',
        name: '_ESTACION RENFE I',
        address: 'Xátiva - Bailén (Estación del Norte)',
        lat: 39.467436,
        lon: -0.37735,
        capacity: 30,
        installed: true,
        renting: true,
        returning: true,
        bikes: 12,
        docks: 3,
        bikesDisabled: 0,
        docksDisabled: 0,
    });
    assert.equal(stations.find((s) => s.id === '40').bikesDisabled, 1);
    assert.equal(stations.find((s) => s.id === '501').installed, false);
});

test('normalize: drops stations missing from either feed or without coordinates', () => {
    const info = infoFeed();
    const status = statusFeed();
    status.data.stations = status.data.stations.filter((s) => s.station_id !== '15');
    info.data.stations.find((s) => s.station_id === '40').lat = null;
    const ids = normalize(info, status).map((s) => s.id);
    assert.ok(!ids.includes('15'));
    assert.ok(!ids.includes('40'));
    assert.equal(ids.length, 7);
});

test('getStations: returns normalised stations and the feed time', async () => {
    const f = fakeFetch();
    const source = createStationSource({ fetch: f.fetch, now: clock().now });
    const data = await source.getStations();
    assert.equal(data.stations.length, 9);
    assert.deepEqual(data.updatedAt, UPDATED_AT);
    assert.equal(data.stale, false);
});

test('getStations: caches status for 30 s and station info for 1 h', async () => {
    const f = fakeFetch();
    const c = clock();
    const source = createStationSource({ fetch: f.fetch, now: c.now });

    await source.getStations();
    c.advance(29_000);
    await source.getStations();
    assert.deepEqual(f.calls.sort(), ['station_information', 'station_status']);

    c.advance(2_000);
    await source.getStations();
    assert.equal(f.calls.filter((n) => n === 'station_status').length, 2);
    assert.equal(f.calls.filter((n) => n === 'station_information').length, 1);

    c.advance(60 * 60_000);
    await source.getStations();
    assert.equal(f.calls.filter((n) => n === 'station_information').length, 2);
});

test('getStations: concurrent calls share one download', async () => {
    const f = fakeFetch();
    const source = createStationSource({ fetch: f.fetch, now: clock().now });
    await Promise.all([source.getStations(), source.getStations(), source.getStations()]);
    assert.equal(f.calls.length, 2);
});

test('getStations: serves cached data up to 10 min when a refresh fails', async (t) => {
    t.mock.method(console, 'log', () => {});
    const f = fakeFetch();
    const c = clock();
    const source = createStationSource({ fetch: f.fetch, now: c.now });
    await source.getStations();

    f.fail.station_status = 'network';
    c.advance(5 * 60_000);
    const stale = await source.getStations();
    assert.equal(stale.stale, true);
    assert.equal(stale.stations.length, 9);

    c.advance(6 * 60_000); // 11 min since the last good status
    await assert.rejects(source.getStations(), /fetch failed/);

    f.fail.station_status = false;
    const fresh = await source.getStations();
    assert.equal(fresh.stale, false);
});

test('getStations: a failed station-info refresh is not reported as stale', async (t) => {
    t.mock.method(console, 'log', () => {});
    const f = fakeFetch();
    const c = clock();
    const source = createStationSource({ fetch: f.fetch, now: c.now, infoTtlMs: 1000, maxStaleMs: 60 * 60_000 });
    await source.getStations();
    f.fail.station_information = true;
    c.advance(5_000);
    assert.equal((await source.getStations()).stale, false);
});

test('getStations: rejects with no cache on HTTP errors and malformed feeds', async () => {
    const f = fakeFetch();
    f.fail.station_status = true;
    await assert.rejects(createStationSource({ fetch: f.fetch }).getStations(), /HTTP 503/);

    const malformed = async () => json({ data: {} });
    await assert.rejects(createStationSource({ fetch: malformed }).getStations(), /unexpected format/);
});

test('getStations: aborts slow requests after the timeout', async () => {
    const hang = (url, { signal }) => new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason));
    });
    const source = createStationSource({ fetch: hang, timeoutMs: 20 });
    const keepAlive = setTimeout(() => {}, 1000); // AbortSignal.timeout's timer doesn't keep the process alive
    await assert.rejects(source.getStations(), { name: 'TimeoutError' });
    clearTimeout(keepAlive);
});
