import { get, type RoomOccupancy } from "../../../shared";
import countries from "./countries.json";

/** A country by its ISO 3166-1 alpha-2 code, as Cloudflare reports it. */
export type CountryCode = keyof typeof countries;

export type Server = {
	id: string;
	name: string;
	url: string;
	countryCode?: CountryCode;
};

/** Every server, by game mode and then region, as in shared/servers.json. */
export type Servers = {
	[mode: string]: {
		[region: string]: Server[];
	};
};

/** Every server of every mode and region, in one list. */
export function listServers(servers: Servers): Server[] {
	return Object.values(servers).flatMap((regions) => Object.values(regions).flat());
}

/**
 * The player's country, from Cloudflare's trace: the page's own when it is served by Cloudflare,
 * cloudflare.com's otherwise. Undefined when it cannot be told.
 */
export async function getCountryCode(cloudflareHosted: boolean = false): Promise<CountryCode | undefined> {
	try {
		const response = await fetch(`${cloudflareHosted ? "" : "https://www.cloudflare.com"}/cdn-cgi/trace`);
		const code = /^loc=(\w+)$/m.exec(await response.text())?.[1];

		return code !== undefined && code in countries ? (code as CountryCode) : undefined;
	} catch {
		return undefined;
	}
}

/** Great-circle distance between two points, in kilometres. */
function distance([lat1, lon1]: readonly number[], [lat2, lon2]: readonly number[]): number {
	const radians = Math.PI / 180;
	const a = 0.5 - Math.cos((lat2! - lat1!) * radians) / 2 + (Math.cos(lat1! * radians) * Math.cos(lat2! * radians) * (1 - Math.cos((lon2! - lon1!) * radians))) / 2;

	return 12742 * Math.asin(Math.sqrt(a));
}

/**
 * Every server, nearest the player's country first: those in that country, then the others by distance, then those
 * with no country. Servers as near as each other keep their order. In their own order when the player's country is unknown.
 */
export function rankServers(servers: readonly Server[], country?: CountryCode): Server[] {
	if (country === undefined) {
		return [...servers];
	}

	const away = (server: Server) => (server.countryCode === undefined ? Infinity : distance(countries[country], countries[server.countryCode]));

	return servers
		.map((server) => ({ server, away: away(server) }))
		.sort((a, b) => a.away - b.away)
		.map(({ server }) => server);
}

/**
 * How long a server takes to answer its `GET /ping`, in milliseconds: the fastest of `tries` asks one after another, so
 * the first one opens the connection and the next ones time the round trip alone. Infinity when it never answers in `timeout`.
 */
export async function pingServer(server: Server, tries: number = 2, timeout: number = 2000): Promise<number> {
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
		} catch {
			break;
		}
	}

	return fastest;
}

/**
 * `rankServers`, then the servers at its head that share one country, the nearest to the player, are pinged at once
 * (`pingServer`) and put fastest first, those that did not answer after them: two servers in one country, one on each
 * coast, each get the players nearest it. The rest keep their place. Pings only when the player's country is known and
 * the nearest country has two servers or more.
 */
export async function rankServersByLatency(servers: readonly Server[], country?: CountryCode): Promise<Server[]> {
	const ranked = rankServers(servers, country);

	const nearestCountry = ranked[0]?.countryCode;

	if (country === undefined || nearestCountry === undefined) {
		return ranked;
	}

	let local = 0;

	while (local < ranked.length && ranked[local]!.countryCode === nearestCountry) {
		local++;
	}

	if (local < 2) {
		return ranked;
	}

	const nearest = ranked.slice(0, local);
	const latencies = await Promise.all(nearest.map((server) => pingServer(server)));
	const order = nearest.map((server, index) => ({ server, latency: latencies[index]! })).sort((a, b) => a.latency - b.latency);

	return [...order.map(({ server }) => server), ...ranked.slice(local)];
}

/** The server whose country is nearest the player's; the first one when either is unknown. */
export function closestServer(servers: readonly Server[], country?: CountryCode): Server | undefined {
	return rankServers(servers, country)[0];
}

/**
 * The server with a room under that invite code, asking every server at once: the first to say it has
 * it is the answer, without waiting for the rest. Undefined once every server said it has not.
 */
export async function findRoomServer(servers: readonly Server[], code: string): Promise<Server | undefined> {
	const asks = servers.map(async (server) => {
		const answer = await get<RoomOccupancy>(server.url, `/rooms/${encodeURIComponent(code)}`, { timeout: 3000, tries: 1 });

		if (!answer.success) {
			throw new Error(`${server.name} has no room ${code}`);
		}

		return server;
	});

	try {
		return await Promise.any(asks);
	} catch {
		return undefined;
	}
}
