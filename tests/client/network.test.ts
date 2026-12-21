import { afterEach, describe, expect, test } from "bun:test";

import type { Server, ServerWebSocket } from "bun";

import { NetworkSystem } from "../../client/src/networking/NetworkSystem";

let server: Server<undefined> | undefined;
let network: NetworkSystem | undefined;

afterEach(async () => {
	await network?.disconnect();
	network?.destroy();
	network = undefined;

	await server?.stop(true);
	server = undefined;
});

/** A server on a free port that turns down its first `refusals` sockets, then accepts every one. */
function serve(refusals: number = 0) {
	const tries = { refused: 0, accepted: 0, sockets: [] as ServerWebSocket<undefined>[] };

	server = Bun.serve({
		port: 0,
		fetch(request, server) {
			if (tries.refused < refusals) {
				tries.refused++;

				return new Response("busy", { status: 503 });
			}

			tries.accepted++;

			return server.upgrade(request) ? undefined : new Response("upgrade failed", { status: 400 });
		},
		websocket: {
			open: (socket) => void tries.sockets.push(socket),
			message() {},
		},
	});

	return { url: `http://localhost:${server.port}`, tries };
}

function client(): NetworkSystem {
	return (network = new NetworkSystem());
}

describe("NetworkSystem", () => {
	test("connect takes a whole number of attempts, at least 1", async () => {
		const { url } = serve();

		for (const attempts of [0, -1, 1.5, Number.NaN]) {
			await expect(client().connect(url, attempts)).rejects.toThrow(RangeError);
		}
	});

	test("connect retries a socket that fails to open, up to its attempts, without reporting a disconnection", async () => {
		const { url, tries } = serve(2);
		const network = client();
		const events: string[] = [];

		network.on("connection", () => events.push("connection"));
		network.on("disconnection", () => events.push("disconnection"));

		await network.connect(url, 3);

		expect(tries).toMatchObject({ refused: 2, accepted: 1 });
		expect(events).toEqual(["connection"]);
	}, 10_000);

	test("connect gives up after its attempts, then reports the disconnection that starts the automatic reconnection", async () => {
		const { url, tries } = serve(Infinity);
		const network = client();
		const disconnected = new Promise<number>((resolve) => network.on("disconnection", () => resolve(tries.refused)));

		await expect(network.connect(url, 2)).rejects.toThrow("closed before opening");

		expect(await disconnected).toBe(2);
	}, 10_000);

	test("connect tries each server in order, keeping the first that opens, and only reports giving up on the last", async () => {
		const down = serve(Infinity);
		const downServer = server!;
		const up = serve();
		const network = client();
		const events: string[] = [];

		network.on("connection", () => events.push("connection"));
		network.on("disconnection", () => events.push("disconnection"));

		await network.connect([down.url, up.url], 2);

		expect(down.tries.refused).toBe(2);
		expect(network.url).toBe(up.url);
		expect(events).toEqual(["connection"]);

		await downServer.stop(true);
	}, 10_000);

	test("connect needs at least one server", async () => {
		await expect(client().connect([])).rejects.toThrow(RangeError);
	});

	test("a disconnect stops a connect still trying, and the latest of two connects wins", async () => {
		const refusing = serve(Infinity);
		const network = client();
		const trying = network.connect(refusing.url, 5);

		while (refusing.tries.refused < 1) {
			await Bun.sleep(10);
		}

		await network.disconnect();

		await expect(trying).rejects.toThrow("superseded");

		await Bun.sleep(1200);

		expect(refusing.tries.refused).toBe(1);

		await server!.stop(true);

		const { url, tries } = serve();
		const first = network.connect(url);
		const second = network.connect(url);

		await expect(first).rejects.toThrow("superseded");
		await second;

		expect(network.readyState).toBe(1);
		expect(tries.accepted).toBeLessThanOrEqual(2);
	}, 10_000);

	test("a dropped connection reconnects on its own and emits reconnection", async () => {
		const { url, tries } = serve();
		const network = client();
		const retrying = new Promise<boolean>((resolve) => network.on("disconnection", (_code, _reason, _manual, retrying) => resolve(retrying)));
		const reconnected = new Promise<void>((resolve) => network.on("reconnection", resolve));

		await network.connect(url);

		tries.sockets[0]!.close(1012, "restart");

		expect(await retrying).toBe(true);
		await reconnected;

		expect(tries.accepted).toBe(2);
	}, 10_000);

	test("a connection the server closes on purpose stays closed, and says it will not retry", async () => {
		const { url, tries } = serve();
		const network = client();
		const retrying = new Promise<boolean>((resolve) => network.on("disconnection", (_code, _reason, _manual, retrying) => resolve(retrying)));

		await network.connect(url);

		tries.sockets[0]!.close(1008, "kicked");

		expect(await retrying).toBe(false);

		await Bun.sleep(1200);

		expect(tries.accepted).toBe(1);
		expect(network.readyState).toBe(3);
	}, 10_000);
});
