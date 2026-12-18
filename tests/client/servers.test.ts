import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import { closestServer, findRoomServer, getCountryCode, listServers, pingServer, rankServers, rankServersByLatency, type Server } from "../../client/src/networking/servers";

const paris: Server = { id: "eu", name: "Paris", url: "https://eu.example", countryCode: "FR" };
const virginia: Server = { id: "us", name: "Virginia", url: "https://us.example", countryCode: "US" };
const tokyo: Server = { id: "asia", name: "Tokyo", url: "https://asia.example", countryCode: "JP" };

afterEach(() => mock.restore());

describe("listServers", () => {
	test("flattens every mode and region into one list", () => {
		expect(listServers({ duel: { eu: [paris], us: [virginia] }, team: { asia: [tokyo] } })).toEqual([paris, virginia, tokyo]);
	});
});

describe("rankServers", () => {
	test("puts the player's country first, then the others by distance, then servers with no country", () => {
		const lyon: Server = { id: "eu2", name: "Lyon", url: "https://eu2.example", countryCode: "FR" };
		const unplaced: Server = { id: "x", name: "Unplaced", url: "https://x.example" };

		expect(rankServers([unplaced, tokyo, virginia, paris, lyon], "FR")).toEqual([paris, lyon, virginia, tokyo, unplaced]);
		expect(rankServers([tokyo, virginia, paris], "DE")).toEqual([paris, virginia, tokyo]);
	});

	test("keeps the servers' own order when the player's country is unknown", () => {
		const servers = [virginia, paris, tokyo];

		expect(rankServers(servers)).toEqual(servers);
		expect(rankServers(servers)).not.toBe(servers);
	});
});

describe("closestServer", () => {
	test("picks the server whose country is nearest the player's, skipping servers with no country", () => {
		const unplaced: Server = { id: "x", name: "Unplaced", url: "https://x.example" };

		expect(closestServer([virginia, unplaced, paris, tokyo], "DE")).toBe(paris);
		expect(closestServer([paris, virginia, tokyo], "CA")).toBe(virginia);
		expect(closestServer([paris, virginia, tokyo], "KR")).toBe(tokyo);
	});

	test("picks the first server when the player's country is unknown", () => {
		expect(closestServer([virginia, paris])).toBe(virginia);
		expect(closestServer([])).toBeUndefined();
	});
});

describe("pingServer", () => {
	test("times the server's /ping, and is Infinity when it does not answer", async () => {
		const fetch = spyOn(globalThis, "fetch").mockImplementation(async () => Response.json("pong"));

		expect(await pingServer(paris)).toBeLessThan(Infinity);
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(String(fetch.mock.calls[0]![0])).toBe("https://eu.example/ping");

		fetch.mockRejectedValue(new Error("offline"));

		expect(await pingServer(paris)).toBe(Infinity);
	});
});

describe("rankServersByLatency", () => {
	const east: Server = { id: "us1", name: "East", url: "https://us1.example", countryCode: "US" };
	const west: Server = { id: "us2", name: "West", url: "https://us2.example", countryCode: "US" };
	const down: Server = { id: "us3", name: "Down", url: "https://us3.example", countryCode: "US" };
	const delays: Record<string, number> = { "https://us1.example": 60, "https://us2.example": 10 };

	const serve = () =>
		spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			const delay = Object.entries(delays).find(([origin]) => url.startsWith(origin))?.[1];

			if (delay === undefined) {
				throw new Error("down");
			}

			await Bun.sleep(delay);

			return Response.json("pong");
		});

	test("puts the fastest of the nearest country's servers first, those that did not answer after them, the rest in place", async () => {
		const fetch = serve();

		expect(await rankServersByLatency([paris, down, east, west, tokyo], "US")).toEqual([west, east, down, paris, tokyo]);
		expect(await rankServersByLatency([paris, east, west], "CA")).toEqual([west, east, paris]);
		expect(fetch.mock.calls.some(([input]) => String(input).startsWith(paris.url))).toBe(false);
	});

	test("pings nothing when the country is unknown or the nearest country has one server", async () => {
		const fetch = serve();

		expect(await rankServersByLatency([east, west])).toEqual([east, west]);
		expect(await rankServersByLatency([paris, east, west], "FR")).toEqual([paris, east, west]);
		expect(fetch).not.toHaveBeenCalled();
	});
});

describe("getCountryCode", () => {
	test("reads the country from Cloudflare's trace, and is undefined when it cannot", async () => {
		const fetch = spyOn(globalThis, "fetch").mockResolvedValue(new Response("ip=1.2.3.4\nloc=FR\ntls=TLSv1.3\n"));

		expect(await getCountryCode(true)).toBe("FR");
		expect(String(fetch.mock.calls[0]![0])).toBe("/cdn-cgi/trace");

		fetch.mockResolvedValue(new Response("loc=XX\n"));

		expect(await getCountryCode()).toBeUndefined();
		expect(String(fetch.mock.calls[1]![0])).toBe("https://www.cloudflare.com/cdn-cgi/trace");

		fetch.mockRejectedValue(new Error("offline"));

		expect(await getCountryCode()).toBeUndefined();
	});
});

describe("findRoomServer", () => {
	test("answers with the server that has the room, and undefined when none has it", async () => {
		spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);

			return url.startsWith(virginia.url) && url.includes("/rooms/ABCD") ? Response.json({ players: 2, maxPlayers: 8, public: false }) : new Response("Not found", { status: 404 });
		});

		expect(await findRoomServer([paris, virginia, tokyo], "ABCD")).toBe(virginia);
		expect(await findRoomServer([paris, virginia, tokyo], "ZZZZ")).toBeUndefined();
	});
});
