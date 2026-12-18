import { get } from "../../../shared";
import countries from "./countries.json";
export function listServers(servers) {
    return Object.values(servers).flatMap((regions) => Object.values(regions).flat());
}
export async function getCountryCode(cloudflareHosted = false) {
    try {
        const response = await fetch(`${cloudflareHosted ? "" : "https://www.cloudflare.com"}/cdn-cgi/trace`);
        const code = /^loc=(\w+)$/m.exec(await response.text())?.[1];
        return code !== undefined && code in countries ? code : undefined;
    }
    catch {
        return undefined;
    }
}
function distance([lat1, lon1], [lat2, lon2]) {
    const radians = Math.PI / 180;
    const a = 0.5 - Math.cos((lat2 - lat1) * radians) / 2 + (Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * (1 - Math.cos((lon2 - lon1) * radians))) / 2;
    return 12742 * Math.asin(Math.sqrt(a));
}
export function rankServers(servers, country) {
    if (country === undefined) {
        return [...servers];
    }
    const away = (server) => (server.countryCode === undefined ? Infinity : distance(countries[country], countries[server.countryCode]));
    return servers
        .map((server) => ({ server, away: away(server) }))
        .sort((a, b) => a.away - b.away)
        .map(({ server }) => server);
}
export async function pingServer(server, tries = 2, timeout = 2000) {
    let fastest = Infinity;
    for (let i = 0; i < tries; i++) {
        const start = performance.now();
        try {
            const response = await fetch(`${server.url.replace(/\/+$/, "")}/ping`, { cache: "no-store", signal: AbortSignal.timeout(timeout) });
            if (!response.ok) {
                break;
            }
            await response.arrayBuffer();
            fastest = Math.min(fastest, performance.now() - start);
        }
        catch {
            break;
        }
    }
    return fastest;
}
export async function rankServersByLatency(servers, country) {
    const ranked = rankServers(servers, country);
    const nearestCountry = ranked[0]?.countryCode;
    if (country === undefined || nearestCountry === undefined) {
        return ranked;
    }
    let local = 0;
    while (local < ranked.length && ranked[local].countryCode === nearestCountry) {
        local++;
    }
    if (local < 2) {
        return ranked;
    }
    const nearest = ranked.slice(0, local);
    const latencies = await Promise.all(nearest.map((server) => pingServer(server)));
    const order = nearest.map((server, index) => ({ server, latency: latencies[index] })).sort((a, b) => a.latency - b.latency);
    return [...order.map(({ server }) => server), ...ranked.slice(local)];
}
export function closestServer(servers, country) {
    return rankServers(servers, country)[0];
}
export async function findRoomServer(servers, code) {
    const asks = servers.map(async (server) => {
        const answer = await get(server.url, `/rooms/${encodeURIComponent(code)}`, { timeout: 3000, tries: 1 });
        if (!answer.success) {
            throw new Error(`${server.name} has no room ${code}`);
        }
        return server;
    });
    try {
        return await Promise.any(asks);
    }
    catch {
        return undefined;
    }
}
//# sourceMappingURL=servers.js.map