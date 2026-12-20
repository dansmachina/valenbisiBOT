const EARTH_RADIUS_M = 6371008.8;
const DETOUR_FACTOR = 1.3; // streets are not straight lines
const WALKING_M_PER_MIN = 80; // ≈ 4.8 km/h

const toRad = (deg) => (deg * Math.PI) / 180;

/** Great-circle (haversine) distance in metres between two {lat, lon} points. */
export function distanceMeters(a, b) {
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/** Rough walking time in whole minutes (at least 1). */
export function walkingMinutes(meters) {
    return Math.max(1, Math.ceil((meters * DETOUR_FACTOR) / WALKING_M_PER_MIN));
}

/** "180 m" below 1 km (rounded to 10 m), otherwise "1,2 km" (Spanish decimal comma). */
export function formatDistance(meters) {
    const rounded = Math.round(meters / 10) * 10;
    if (rounded < 1000) {
        return `${rounded} m`;
    }
    return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}
