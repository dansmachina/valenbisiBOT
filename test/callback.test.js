import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeLocation, encodeStation, parseCallback } from '../src/callback.js';
import { RENT, RETURN } from '../src/stations.js';

test('location payload round-trips with 5 decimals', () => {
    const data = encodeLocation(RENT, { lat: 39.469907512, lon: -0.376288 });
    assert.equal(data, 'l:r:39.46991:-0.37629');
    assert.deepEqual(parseCallback(data), { type: 'location', mode: RENT, point: { lat: 39.46991, lon: -0.37629 } });
    assert.equal(parseCallback(encodeLocation(RETURN, { lat: 0, lon: 0 })).mode, RETURN);
});

test('location payload fits Telegram’s 64-byte limit at the extremes', () => {
    const data = encodeLocation(RETURN, { lat: -89.999999, lon: -179.999999 });
    assert.ok(Buffer.byteLength(data) <= 64);
    assert.notEqual(parseCallback(data), null);
});

test('station payload round-trips', () => {
    assert.equal(encodeStation('63'), 's:63');
    assert.deepEqual(parseCallback('s:63'), { type: 'station', id: '63' });
});

test('encodeLocation rejects unknown modes', () => {
    assert.throws(() => encodeLocation('fly', { lat: 0, lon: 0 }), /Unknown mode/);
});

test('parseCallback rejects anything malformed or forged', () => {
    const bad = [
        undefined, null, 42, '', 'x', 'l:', 's:', 's:abc', 's:1234567', 's:1;drop', 's:-1',
        'l:x:39.46991:-0.37629', // unknown mode
        'l:r:39.46991', // missing lon
        'l:r:39:-0.37629', // no decimals
        'l:r:39.469911:-0.37629', // too many decimals
        'l:r:NaN:-0.37629', 'l:r:Infinity:1.0', 'l:r:1e3:1.0',
        'l:r:91.00000:0.00000', 'l:r:0.00000:180.00001', 'l:r:-90.00001:0.00000',
        'l:r:39.46991:-0.37629:extra', ' l:r:39.46991:-0.37629',
        `s:${'1'.repeat(70)}`,
    ];
    for (const data of bad) {
        assert.equal(parseCallback(data), null, `should reject ${JSON.stringify(data)}`);
    }
});
