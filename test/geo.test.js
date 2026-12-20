import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceMeters, formatDistance, walkingMinutes } from '../src/geo.js';

test('distanceMeters: zero for the same point', () => {
    assert.equal(distanceMeters({ lat: 39.47, lon: -0.37 }, { lat: 39.47, lon: -0.37 }), 0);
});

test('distanceMeters: València to Madrid is about 302 km', () => {
    const d = distanceMeters({ lat: 39.4699, lon: -0.3763 }, { lat: 40.4168, lon: -3.7038 });
    assert.ok(Math.abs(d - 302_000) < 3_000, `got ${d}`);
});

test('distanceMeters: 0.001° of latitude is about 111 m', () => {
    const d = distanceMeters({ lat: 39.47, lon: -0.37 }, { lat: 39.471, lon: -0.37 });
    assert.ok(Math.abs(d - 111.2) < 0.5, `got ${d}`);
});

test('walkingMinutes: rounds up, at least 1 minute', () => {
    assert.equal(walkingMinutes(0), 1);
    assert.equal(walkingMinutes(10), 1);
    assert.equal(walkingMinutes(180), 3); // 180 × 1.3 / 80 = 2.9
    assert.equal(walkingMinutes(1000), 17); // 16.25
});

test('formatDistance: metres rounded to 10, km with a decimal comma', () => {
    assert.equal(formatDistance(4), '0 m');
    assert.equal(formatDistance(184), '180 m');
    assert.equal(formatDistance(994), '990 m');
    assert.equal(formatDistance(996), '1,0 km');
    assert.equal(formatDistance(2207), '2,2 km');
});
