import { readFileSync } from 'node:fs';
import { normalize } from '../../src/gbfs.js';

const load = (name) => JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8'));

/** Fresh copies of the trimmed real GBFS feeds (with fixed, hand-set availability). */
export const infoFeed = () => load('station_information');
export const statusFeed = () => load('station_status');

/** Plaza del Ayuntamiento, in the middle of the fixture stations. */
export const CITY_CENTRE = { lat: 39.4699, lon: -0.3763 };
export const MADRID = { lat: 40.4168, lon: -3.7038 };

/** Status feed generation time in the fixtures: 2026-12-20 21:02 Europe/Madrid. */
export const UPDATED_AT = new Date(1797796920 * 1000);

export function fixtureStations() {
    return normalize(infoFeed(), statusFeed());
}

export function fixtureData(overrides = {}) {
    return { stations: fixtureStations(), updatedAt: UPDATED_AT, stale: false, ...overrides };
}
