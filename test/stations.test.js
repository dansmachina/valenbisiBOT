import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RENT, RETURN, displayName, findNearby, isEligible } from '../src/stations.js';
import { CITY_CENTRE, MADRID, fixtureStations } from './helpers/fixtures.js';

const base = {
    id: '1', name: '', address: 'X', lat: 39.47, lon: -0.37, capacity: 20,
    installed: true, renting: true, returning: true, bikes: 5, docks: 5, bikesDisabled: 0, docksDisabled: 0,
};
const station = (overrides) => ({ ...base, ...overrides });

test('isEligible: rent needs an installed, renting station with bikes', () => {
    assert.equal(isEligible(station({}), RENT), true);
    assert.equal(isEligible(station({ bikes: 0 }), RENT), false);
    assert.equal(isEligible(station({ renting: false }), RENT), false);
    assert.equal(isEligible(station({ installed: false }), RENT), false);
    assert.equal(isEligible(station({ docks: 0, returning: false }), RENT), true);
});

test('isEligible: return needs an installed, returning station with free docks', () => {
    assert.equal(isEligible(station({}), RETURN), true);
    assert.equal(isEligible(station({ docks: 0 }), RETURN), false);
    assert.equal(isEligible(station({ returning: false }), RETURN), false);
    assert.equal(isEligible(station({ installed: false }), RETURN), false);
    assert.equal(isEligible(station({ bikes: 0, renting: false }), RETURN), true);
});

const ids = ({ results }) => results.map((r) => r.station.id);

test('findNearby: nearest 3 stations with bikes, nearest first', () => {
    const found = findNearby(fixtureStations(), CITY_CENTRE, RENT);
    assert.equal(found.tooFar, false);
    // 501 is not installed, 15 has no bikes
    assert.deepEqual(ids(found), ['40', '11', '17']);
    const d = found.results.map((r) => r.distance);
    assert.deepEqual(d, [...d].sort((a, b) => a - b));
});

test('findNearby: nearest 3 stations with free docks', () => {
    // 40 has no docks, 11 is not returning, 148 is closed
    assert.deepEqual(ids(findNearby(fixtureStations(), CITY_CENTRE, RETURN)), ['15', '17', '12']);
});

test('findNearby: respects the limit and returns fewer when few qualify', () => {
    assert.equal(findNearby(fixtureStations(), CITY_CENTRE, RENT, 10).results.length, 6);
    const onlyOne = fixtureStations().map((s) => ({ ...s, bikes: s.id === '150' ? 1 : 0 }));
    assert.deepEqual(ids(findNearby(onlyOne, CITY_CENTRE, RENT)), ['150']);
    const none = fixtureStations().map((s) => ({ ...s, bikes: 0 }));
    assert.deepEqual(findNearby(none, CITY_CENTRE, RENT), { tooFar: false, results: [] });
});

test('findNearby: too far when the nearest installed station is over 10 km away', () => {
    assert.deepEqual(findNearby(fixtureStations(), MADRID, RENT), { tooFar: true, results: [] });
    const justInside = { lat: CITY_CENTRE.lat + 0.089, lon: CITY_CENTRE.lon }; // ≈ 9.9 km north
    assert.equal(findNearby(fixtureStations(), justInside, RENT).tooFar, false);
    assert.deepEqual(findNearby([], CITY_CENTRE, RENT), { tooFar: true, results: [] });
});

test('findNearby: uninstalled stations do not count for the distance check', () => {
    const onlyUninstalledNearby = fixtureStations().map((s) => ({ ...s, installed: s.id === '501' }));
    assert.equal(findNearby(onlyUninstalledNearby, CITY_CENTRE, RENT).tooFar, false);
    const allUninstalled = fixtureStations().map((s) => ({ ...s, installed: false }));
    assert.equal(findNearby(allUninstalled, CITY_CENTRE, RENT).tooFar, true);
});

test('displayName: prefers the address, else cleans up the internal name', () => {
    assert.equal(displayName(station({ address: '  Colón, 60 ' })), 'Colón, 60');
    assert.equal(displayName(station({ address: '', name: '026_CALLE_SAN_JOSE_DE_CALASANZ' })), 'CALLE SAN JOSE DE CALASANZ');
    assert.equal(displayName(station({ address: '', name: '_CAMPOAMOR II' })), 'CAMPOAMOR II');
    assert.equal(displayName(station({ address: '', name: '', id: '501' })), 'Estación 501');
});
