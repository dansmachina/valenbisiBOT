export const GBFS_BASE_URL = 'https://api.cyclocity.fr/contracts/valence/gbfs/v2';

const MINUTE = 60_000;

/**
 * Creates a cached source of Valenbisi stations from the official GBFS feed.
 *
 * getStations() resolves to { stations, updatedAt, stale }:
 *   - stations:  normalised stations (see normalize())
 *   - updatedAt: Date the status feed was generated
 *   - stale:     true if the status refresh failed and older cached data is being served
 * It rejects only when there is no usable data at all.
 */
export function createStationSource({
    fetch = globalThis.fetch,
    now = Date.now,
    baseUrl = GBFS_BASE_URL,
    infoTtlMs = 60 * MINUTE,
    statusTtlMs = 0.5 * MINUTE,
    maxStaleMs = 10 * MINUTE,
    timeoutMs = 8000,
} = {}) {
    const feeds = {
        info: { name: 'station_information', ttl: infoTtlMs, cached: null, inFlight: null },
        status: { name: 'station_status', ttl: statusTtlMs, cached: null, inFlight: null },
    };

    async function download(feed) {
        const res = await fetch(`${baseUrl}/${feed.name}.json`, { signal: AbortSignal.timeout(timeoutMs) });
        if (!res.ok) {
            throw new Error(`GBFS ${feed.name}: HTTP ${res.status}`);
        }
        const body = await res.json();
        if (!Array.isArray(body?.data?.stations) || typeof body.last_updated !== 'number') {
            throw new Error(`GBFS ${feed.name}: unexpected format`);
        }
        return body;
    }

    /** Returns { body, stale } for a feed, refreshing it when expired. */
    async function load(feed) {
        const t = now();
        if (feed.cached && t - feed.cached.fetchedAt < feed.ttl) {
            return { body: feed.cached.body, stale: false };
        }
        // Share one download between concurrent requests.
        feed.inFlight ??= download(feed).finally(() => { feed.inFlight = null; });
        try {
            const body = await feed.inFlight;
            feed.cached = { body, fetchedAt: now() };
            return { body, stale: false };
        } catch (err) {
            if (feed.cached && t - feed.cached.fetchedAt <= maxStaleMs) {
                console.log(`[WARN] - ${err.message}; serving cached data`);
                return { body: feed.cached.body, stale: true };
            }
            throw err;
        }
    }

    async function getStations() {
        const [info, status] = await Promise.all([load(feeds.info), load(feeds.status)]);
        return {
            stations: normalize(info.body, status.body),
            updatedAt: new Date(status.body.last_updated * 1000),
            // An old station list is harmless; old availability numbers are what users should know about.
            stale: status.stale,
        };
    }

    return { getStations };
}

/** Joins station_information and station_status into one flat shape per station. */
export function normalize(infoBody, statusBody) {
    const statusById = new Map(statusBody.data.stations.map((s) => [String(s.station_id), s]));
    const stations = [];
    for (const info of infoBody.data.stations) {
        const id = String(info.station_id);
        const status = statusById.get(id);
        if (!status || !Number.isFinite(info.lat) || !Number.isFinite(info.lon)) {
            continue;
        }
        stations.push({
            id,
            name: info.name ?? '',
            address: info.address ?? '',
            lat: info.lat,
            lon: info.lon,
            capacity: info.capacity ?? 0,
            installed: status.is_installed === true,
            renting: status.is_renting === true,
            returning: status.is_returning === true,
            bikes: status.num_bikes_available ?? 0,
            docks: status.num_docks_available ?? 0,
            bikesDisabled: status.num_bikes_disabled ?? 0,
            docksDisabled: status.num_docks_disabled ?? 0,
        });
    }
    return stations;
}
