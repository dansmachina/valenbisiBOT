// All user-facing text and keyboards. Plain text only (no parse_mode), so station
// names and user names never need escaping.

import { encodeLocation, encodeStation } from './callback.js';
import { formatDistance, walkingMinutes } from './geo.js';
import { LOW_AVAILABILITY, RENT, RETURN, availability, displayName } from './stations.js';

export const REPO_URL = 'https://github.com/dansmachina/valenbisiBOT';
const ATTRIBUTION = 'Datos: JCDecaux/Valenbisi';

const timeFormat = new Intl.DateTimeFormat('es-ES', {
    timeZone: 'Europe/Madrid',
    hour: '2-digit',
    minute: '2-digit',
});

const MODE_TEXT = {
    [RENT]: {
        title: '🚲 Estaciones con bicis cerca de ti',
        none: 'Ahora mismo no hay estaciones con bicis disponibles cerca.',
        unit: (n) => (n === 1 ? 'bici' : 'bicis'),
        few: '(pocas)',
        switchLabel: '🅿️ Ver para dejar',
    },
    [RETURN]: {
        title: '🅿️ Estaciones con huecos libres cerca de ti',
        none: 'Ahora mismo no hay estaciones con huecos libres cerca.',
        unit: (n) => (n === 1 ? 'hueco' : 'huecos'),
        few: '(pocos)',
        switchLabel: '🚲 Ver para coger',
    },
};

export const COMMANDS = [
    { command: 'ayuda', description: 'Cómo usar el bot' },
    { command: 'acerca_de', description: 'Información sobre el bot' },
];

export const locationKeyboard = {
    keyboard: [[{ text: '📍 Enviar mi ubicación', request_location: true }]],
    resize_keyboard: true,
    is_persistent: true,
};

const HOW_TO = 'Envíame tu ubicación y te diré las estaciones de Valenbisi más cercanas para coger o dejar una bici.';

export function welcome(firstName, { isPrivate }) {
    return `👋 Hola, ${firstName}.\n${HOW_TO}` + (isPrivate ? '\n\nPulsa «📍 Enviar mi ubicación» aquí abajo.' : '');
}

export function help({ isPrivate }) {
    return HOW_TO + '\n\n' +
        (isPrivate ? 'Pulsa «📍 Enviar mi ubicación» o usa 📎 → Ubicación.\n\n' : 'Usa 📎 → Ubicación.\n\n') +
        '/ayuda – Cómo usar el bot\n' +
        '/acerca_de – Información sobre el bot';
}

export function about() {
    return 'Bot no oficial de Valenbisi. No tiene relación con Valenbisi, JCDecaux ni el Ajuntament de València.\n\n' +
        `${ATTRIBUTION} (Open Licence), en tiempo real.\n` +
        `Código abierto: ${REPO_URL}\n` +
        'Creado por @dansmachina';
}

export function chooseMode(point) {
    return {
        text: '📍 ¿Qué quieres hacer?',
        reply_markup: {
            inline_keyboard: [[
                { text: '🚲 Coger bici', callback_data: encodeLocation(RENT, point) },
                { text: '🅿️ Dejar bici', callback_data: encodeLocation(RETURN, point) },
            ]],
        },
    };
}

function actionRow(mode, point) {
    const other = mode === RENT ? RETURN : RENT;
    return [
        { text: '🔄 Actualizar', callback_data: encodeLocation(mode, point) },
        { text: MODE_TEXT[mode].switchLabel, callback_data: encodeLocation(other, point) },
    ];
}

function footer({ updatedAt, stale }, now) {
    let text = `${ATTRIBUTION} · ${timeFormat.format(updatedAt)}`;
    const ageMin = Math.round((now - updatedAt.getTime()) / 60_000);
    if (stale && ageMin >= 1) {
        text += `\n⚠️ Datos de hace ${ageMin} min`;
    }
    return text;
}

function stationLine(index, { station, distance }, mode) {
    const t = MODE_TEXT[mode];
    const n = availability(station, mode);
    const low = n < LOW_AVAILABILITY;
    return `${index}. ${low ? '🟡' : '🟢'} ${displayName(station)} · nº ${station.id}\n` +
        `    ${formatDistance(distance)} · ~${walkingMinutes(distance)} min · ${n} ${t.unit(n)}` +
        (low ? ` ${t.few}` : '');
}

/** The list of nearby stations, or the "none available" text, with action buttons. */
export function results(mode, point, results, data, now = Date.now()) {
    const t = MODE_TEXT[mode];
    if (results.length === 0) {
        return {
            text: `${t.none}\n\n${footer(data, now)}`,
            reply_markup: { inline_keyboard: [actionRow(mode, point)] },
        };
    }
    const lines = results.map((r, i) => stationLine(i + 1, r, mode));
    return {
        text: `${t.title}\n\n${lines.join('\n')}\n\n${footer(data, now)}`,
        reply_markup: {
            inline_keyboard: [
                results.map(({ station }, i) => ({ text: `📍 ${i + 1}`, callback_data: encodeStation(station.id) })),
                actionRow(mode, point),
            ],
        },
    };
}

export function tooFar() {
    return { text: 'Parece que no estás cerca de Valencia. Valenbisi solo funciona en la ciudad de València.' };
}

export const DATA_ERROR = '😕 No he podido obtener los datos de Valenbisi. Inténtalo en unos minutos.';

export function dataError(mode, point) {
    return {
        text: DATA_ERROR,
        reply_markup: { inline_keyboard: [[{ text: '🔄 Reintentar', callback_data: encodeLocation(mode, point) }]] },
    };
}

export const EXPIRED = 'Esta opción ha caducado, envía tu ubicación de nuevo.';

/** Arguments for sendVenue: a map pin with the station name and its availability. */
export function venue(station) {
    return {
        latitude: station.lat,
        longitude: station.lon,
        title: `${displayName(station)} · nº ${station.id}`,
        address: `🚲 ${station.bikes} ${MODE_TEXT[RENT].unit(station.bikes)} · 🅿️ ${station.docks} ${MODE_TEXT[RETURN].unit(station.docks)}`,
    };
}

/** Experimental (design D7): Telegram may reject non-http(s) button URLs. */
export function directionsKeyboard(station) {
    // Parentheses delimit the label in geo: URIs, so they must be encoded too.
    const label = encodeURIComponent(displayName(station)).replace(/[()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    return {
        inline_keyboard: [[{
            text: '🧭 Cómo llegar',
            url: `geo:${station.lat},${station.lon}?q=${station.lat},${station.lon}(${label})`,
        }]],
    };
}
