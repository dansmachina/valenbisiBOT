import { distanceMeters } from './geo.js';

export const RENT = 'rent';
export const RETURN = 'return';
export const MODES = [RENT, RETURN];

/** If the nearest station in service is further than this, the user isn't in València. */
export const MAX_DISTANCE_M = 10_000;
export const RESULT_LIMIT = 3;
/** Below this many bikes/docks a station is shown as "few". */
export const LOW_AVAILABILITY = 5;

/** Bikes (rent) or free docks (return) available at a station. */
export function availability(station, mode) {
    return mode === RENT ? station.bikes : station.docks;
}

export function isEligible(station, mode) {
    if (!station.installed) {
        return false;
    }
    if (mode === RENT) {
        return station.renting && station.bikes > 0;
    }
    return station.returning && station.docks > 0;
}

/**
 * Finds the nearest stations where the user can rent or return a bike.
 * Returns { tooFar, results: [{ station, distance }] }, nearest first.
 */
export function findNearby(stations, point, mode, limit = RESULT_LIMIT) {
    const byDistance = stations
        .filter((s) => s.installed)
        .map((station) => ({ station, distance: distanceMeters(point, station) }))
        .sort((a, b) => a.distance - b.distance);

    if (byDistance.length === 0 || byDistance[0].distance > MAX_DISTANCE_M) {
        return { tooFar: true, results: [] };
    }
    return {
        tooFar: false,
        results: byDistance.filter(({ station }) => isEligible(station, mode)).slice(0, limit),
    };
}

/** Human-friendly station name: the address, or a cleaned-up internal name. */
export function displayName(station) {
    const address = station.address.trim();
    if (address) {
        return address;
    }
    const cleaned = station.name
        .replace(/^\d*_/, '')
        .replace(/_+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return cleaned || `Estación ${station.id}`;
}
