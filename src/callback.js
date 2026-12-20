import { RENT, RETURN } from './stations.js';

// Button payloads (Telegram allows at most 64 bytes):
//   l:<r|d>:<lat>:<lon>   show stations to rent (r) / return (d) near a point
//   s:<station_id>        show a station's map pin
// Payloads come from the user's client and can be forged, so parsing is strict.

const MAX_BYTES = 64;
const MODE_TO_CODE = { [RENT]: 'r', [RETURN]: 'd' };
const CODE_TO_MODE = { r: RENT, d: RETURN };
const LOCATION_RE = /^l:([rd]):(-?\d{1,3}\.\d{1,5}):(-?\d{1,3}\.\d{1,5})$/;
const STATION_RE = /^s:(\d{1,6})$/;

export function encodeLocation(mode, { lat, lon }) {
    const code = MODE_TO_CODE[mode];
    if (!code) {
        throw new Error(`Unknown mode: ${mode}`);
    }
    return `l:${code}:${lat.toFixed(5)}:${lon.toFixed(5)}`;
}

export function encodeStation(id) {
    return `s:${id}`;
}

/**
 * Returns { type: 'location', mode, point }, { type: 'station', id }, or null if invalid.
 */
export function parseCallback(data) {
    if (typeof data !== 'string' || data.length > MAX_BYTES) {
        return null;
    }
    const loc = LOCATION_RE.exec(data);
    if (loc) {
        const lat = Number(loc[2]);
        const lon = Number(loc[3]);
        if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
            return null;
        }
        return { type: 'location', mode: CODE_TO_MODE[loc[1]], point: { lat, lon } };
    }
    const station = STATION_RE.exec(data);
    if (station) {
        return { type: 'station', id: station[1] };
    }
    return null;
}
