const { Telegraf } = require('telegraf');
const Geolib = require('geolib');

const STATIONS_URL = 'https://api.citybik.es/v2/networks/valenbisi?fields=stations';
const FETCH_TIMEOUT_MS = 10000;

const app = new Telegraf(process.env.TELEGRAM_TOKEN);

async function fetchStations() {
    const res = await fetch(STATIONS_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) {
        throw new Error(`CityBikes API responded with HTTP ${res.status}`);
    }
    const body = await res.json();
    return body.network.stations;
}

function formatStation(title, station) {
    const isOpen = station.extra.renting && station.extra.returning;
    return title + ' ℹ️\n' +
        ' ▶️Ubicación: ' + station.extra.address + '\n' +
        ' ▶️Estado: ' + (isOpen ? '✅' : '❌') + '\n' +
        ' ▶️Huecos: ' + station.empty_slots + '\n' +
        ' ▶️Bicis: ' + station.free_bikes + '\n';
}

async function sendStation(ctx, title, station) {
    await ctx.reply(formatStation(title, station));
    await ctx.replyWithChatAction('find_location');
    await ctx.replyWithLocation(station.latitude, station.longitude);
}

app.command('start', (ctx) => {
    console.log('[INFO] - /start command');
    return ctx.reply('👋 ' + ctx.from.first_name +
        '\nSi quieres conocer tu estación de valenbisi más cercana, envíame tu localización.');
});

app.command('acerca_de', (ctx) => ctx.reply(
    'Bot no oficial de valenbisi\n' +
    'Creado por @dansmachina'
));

app.hears(/^hola$/i, (ctx) => ctx.reply('¡Hola!'));

app.on('location', async (ctx) => {
    console.log('[INFO] - location received');
    await ctx.replyWithChatAction('typing');

    let stations;
    try {
        stations = await fetchStations();
    } catch (err) {
        console.log('[ERROR] - fetching stations - ', err);
        return ctx.reply('Lo siento, no he podido obtener los datos de valenbisi. Inténtalo de nuevo en unos minutos.');
    }

    const { latitude, longitude } = ctx.message.location;
    const sorted = Geolib.orderByDistance({ latitude, longitude }, stations);
    const nearest = sorted[0];

    await sendStation(ctx, 'La estación más cercana', nearest);

    let alternative;
    if (nearest.free_bikes === 0) {
        await ctx.reply('Vaya, parece que no quedan bicis ☹️');
        alternative = sorted.find((s) => s.free_bikes > 0 && s.extra.renting);
    } else if (nearest.empty_slots === 0) {
        await ctx.reply('Vaya, parece que no quedan huecos ☹️');
        alternative = sorted.find((s) => s.empty_slots > 0 && s.extra.returning);
    }

    if (alternative) {
        await sendStation(ctx, 'Aquí tienes otra estación cercana', alternative);
    }
});

app.catch((err) => {
    console.log('[ERROR] - ', err);
});

app.launch();

process.once('SIGINT', () => app.stop('SIGINT'));
process.once('SIGTERM', () => app.stop('SIGTERM'));
