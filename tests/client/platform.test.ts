import { afterEach, describe, expect, test } from "bun:test";
import { CrazyGamesPlatform } from "../../client/src/platform/CrazyGames";
import { createPlatform, detectPlatform } from "../../client/src/platform/detect";
import { type AdKind, Platform } from "../../client/src/platform/Platform";

const original = { window: (globalThis as any).window, document: (globalThis as any).document, navigator: globalThis.navigator };

afterEach(() => {
	for (const [name, value] of Object.entries(original)) {
		Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
	}
});

/** A page at this address, whose scripts load (or fail to) as soon as they are added, and run `onScript` first. */
function page(href: string, { scripts = "load", onScript = () => {} }: { scripts?: "load" | "error"; onScript?: () => void } = {}) {
	const location = {
		href,
		get search() {
			return new URL(this.href).search;
		},
		get hostname() {
			return new URL(this.href).hostname;
		},
	};
	const window = {
		location,
		history: {
			state: null,
			replaceState: (_state: unknown, _title: string, url: URL) => {
				location.href = String(url);
			},
		},
	};
	const document = {
		title: "",
		head: {
			appendChild: (script: EventTarget) => {
				queueMicrotask(() => {
					if (scripts === "load") onScript();
					script.dispatchEvent(new Event(scripts));
				});
			},
		},
		createElement: () => new EventTarget(),
		querySelector: () => null,
	};

	Object.defineProperty(globalThis, "window", { value: window, configurable: true, writable: true });
	Object.defineProperty(globalThis, "document", { value: document, configurable: true, writable: true });
	Object.defineProperty(globalThis, "navigator", { value: { language: "en-GB" }, configurable: true, writable: true });

	return window;
}

/** A platform that records what it tells its SDK, and shows ads as told. */
class Recorder extends Platform {
	public readonly calls: string[] = [];
	public ad: (started: () => void) => Promise<boolean> = async () => false;
	public starts = true;

	protected override async start(): Promise<boolean> {
		if (!this.starts) throw new Error("no SDK");

		return true;
	}

	protected override gameplay(playing: boolean): void {
		this.calls.push(playing ? "gameplayStart" : "gameplayStop");
	}

	protected override showAd(_kind: AdKind, started: () => void): Promise<boolean> {
		return this.ad(started);
	}
}

describe("Platform", () => {
	test("takes the room it was opened with out of the address bar, and gives it once", async () => {
		const window = page("https://game.example/?room=ABCD");
		const platform = new Platform();

		expect(window.location.href).toBe("https://game.example/");
		expect(await platform.init()).toBe(true);
		expect(platform.takeInvite()).toBe("ABCD");
		expect(platform.takeInvite()).toBeUndefined();
	});

	test("setRoom shows the room in the address bar and returns its invite link; leaving takes it out", async () => {
		const window = page("https://game.example/play?mode=1");
		const platform = new Platform({ roomParam: "code" });

		await platform.init();

		expect(await platform.setRoom("WXYZ")).toBe("https://game.example/play?mode=1&code=WXYZ");
		expect(window.location.href).toBe("https://game.example/play?mode=1&code=WXYZ");
		expect(await platform.setRoom()).toBeUndefined();
		expect(window.location.href).toBe("https://game.example/play?mode=1");
	});

	test("the platform hears each change of gameplay once, in order, including those asked before it was ready", async () => {
		page("https://game.example/");
		const platform = new Recorder();

		const early = [platform.gameplayStart(), platform.gameplayStart(), platform.gameplayStop()];

		await platform.init();
		await Promise.all(early);

		expect(platform.calls).toEqual([]);

		await platform.gameplayStart();
		await platform.gameplayStart();
		await platform.gameplayStop();

		expect(platform.calls).toEqual(["gameplayStart", "gameplayStop"]);
	});

	test("an ad stops gameplay around it, between adStart and adEnd, and says whether it played through", async () => {
		page("https://game.example/");
		const platform = new Recorder();
		const events: string[] = [];

		platform.on("adStart", (kind) => events.push(`start ${kind}`));
		platform.on("adEnd", (kind, shown) => events.push(`end ${kind} ${shown}`));
		platform.ad = async (started) => {
			started();
			events.push("playing");

			return true;
		};

		await platform.init();
		await platform.gameplayStart();

		expect(await platform.requestAd("rewarded")).toBe(true);
		expect(events).toEqual(["start rewarded", "playing", "end rewarded true"]);
		expect(platform.calls).toEqual(["gameplayStart", "gameplayStop", "gameplayStart"]);
	});

	test("an ad that never starts or fails resolves false, with no adStart or adEnd", async () => {
		page("https://game.example/");
		const platform = new Recorder();
		const events: string[] = [];

		platform.on("adStart", () => events.push("start"));
		platform.on("adEnd", () => events.push("end"));

		await platform.init();

		expect(await platform.requestAd("midgame")).toBe(false);

		platform.ad = async () => {
			throw new Error("no fill");
		};

		expect(await platform.requestAd("midgame")).toBe(false);
		expect(events).toEqual([]);
	});

	test("a platform that fails to start is ready as false, and is asked nothing", async () => {
		page("https://game.example/");
		const platform = new Recorder();

		platform.starts = false;
		platform.ad = async () => true;

		expect(await platform.init()).toBe(false);
		expect(platform.loaded).toBe(false);

		await platform.gameplayStart();

		expect(await platform.requestAd("rewarded")).toBe(false);
		expect(platform.calls).toEqual([]);
	});
});

describe("detectPlatform", () => {
	test("finds CrazyGames on its domains or by ?crazygames=true, and nothing on lookalikes", () => {
		const at = (href: string) => detectPlatform(new URL(href));

		expect(at("https://crazygames.com/game/x")).toBe("crazygames");
		expect(at("https://game-files.crazygames.com/x/index.html")).toBe("crazygames");
		expect(at("http://localhost:5173/?crazygames=true")).toBe("crazygames");
		expect(at("https://notcrazygames.com/")).toBe("default");
		expect(at("https://game.example/")).toBe("default");
	});
});

describe("createPlatform", () => {
	test("makes the platform asked for, or the one the address names", () => {
		page("https://game.example/?crazygames=true");

		expect(createPlatform()).toBeInstanceOf(CrazyGamesPlatform);
		expect(createPlatform({ platform: "default" })).not.toBeInstanceOf(CrazyGamesPlatform);
	});
});

/** The parts of CrazyGames' SDK the platform uses, recording what it is told. */
function crazyGames({ user = null as any, settings = {} as Record<string, unknown>, invite = "" } = {}) {
	const listeners = { auth: new Set<(user: any) => void>(), settings: new Set<(s: any) => void>(), join: new Set<(p: any) => void>() };
	const calls: string[] = [];
	const sdk = {
		init: async () => {},
		user: {
			systemInfo: { locale: "fr-FR" },
			isUserAccountAvailable: true,
			getUser: async () => user,
			getUserToken: async () => "token-1",
			showAuthPrompt: async () => {
				user = { username: "Ada" };
				for (const listener of listeners.auth) listener(user);

				return user;
			},
			addAuthListener: (listener: (user: any) => void) => listeners.auth.add(listener),
			removeAuthListener: (listener: (user: any) => void) => listeners.auth.delete(listener),
		},
		game: {
			settings,
			isInstantMultiplayer: false,
			getInviteParam: () => invite,
			inviteLink: (params: Record<string, string>) => `https://crazygames.com/game/x?room=${params.room}`,
			updateRoom: (room: { roomId: string }) => calls.push(`updateRoom ${room.roomId}`),
			leftRoom: () => calls.push("leftRoom"),
			gameplayStart: () => calls.push("gameplayStart"),
			gameplayStop: () => calls.push("gameplayStop"),
			addSettingsChangeListener: (listener: (s: any) => void) => listeners.settings.add(listener),
			removeSettingsChangeListener: (listener: (s: any) => void) => listeners.settings.delete(listener),
			addJoinRoomListener: (listener: (p: any) => void) => listeners.join.add(listener),
			removeJoinRoomListener: (listener: (p: any) => void) => listeners.join.delete(listener),
		},
		ad: { hasAdblock: async () => true },
	};

	return { sdk, listeners, calls };
}

describe("CrazyGamesPlatform", () => {
	test("starts CrazyGames' SDK and passes on its locale, invite, settings and ad blocker", async () => {
		const fake = crazyGames({ settings: { muteAudio: true, disableChat: true }, invite: "ROOM" });
		const window = page("https://crazygames.com/game/x", { onScript: () => ((window as any).CrazyGames = { SDK: fake.sdk }) });
		const platform = new CrazyGamesPlatform();
		const settings: unknown[] = [];
		const adblock: boolean[] = [];

		platform.on("settings", (value) => settings.push(value));
		platform.on("adblock", (value) => adblock.push(value));

		expect(await platform.init()).toBe(true);
		await Promise.resolve();

		expect(platform.locale).toBe("fr-FR");
		expect(platform.takeInvite()).toBe("ROOM");
		expect(settings).toEqual([{ muted: true, chat: false }]);
		expect(adblock).toEqual([true]);
		expect(platform.inviteLink("ROOM")).toBe("https://crazygames.com/game/x?room=ROOM");
	});

	test("a login through its window is one login event, with the player's name and token", async () => {
		const fake = crazyGames();
		const window = page("https://crazygames.com/game/x", { onScript: () => ((window as any).CrazyGames = { SDK: fake.sdk }) });
		const platform = new CrazyGamesPlatform();
		const logins: unknown[] = [];

		platform.on("login", (user) => logins.push(user));

		await platform.init();
		await platform.login();
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(logins).toEqual([{ name: "Ada", token: "token-1" }]);
	});

	test("a room CrazyGames asks to join is an invite event, and the room the player is in is told to it", async () => {
		const fake = crazyGames();
		const window = page("https://crazygames.com/game/x", { onScript: () => ((window as any).CrazyGames = { SDK: fake.sdk }) });
		const platform = new CrazyGamesPlatform();
		const invites: string[] = [];

		platform.on("invite", (code) => invites.push(code));

		await platform.init();

		for (const listener of fake.listeners.join) listener({ room: "JOIN" });

		await platform.setRoom("JOIN");
		await platform.setRoom();

		expect(invites).toEqual(["JOIN"]);
		expect(fake.calls).toEqual(["updateRoom JOIN", "leftRoom"]);
	});

	test("a script that fails to load leaves it ready as false", async () => {
		page("https://crazygames.com/game/x", { scripts: "error" });

		expect(await new CrazyGamesPlatform().init()).toBe(false);
	});

	test("destroy stops listening to CrazyGames", async () => {
		const fake = crazyGames();
		const window = page("https://crazygames.com/game/x", { onScript: () => ((window as any).CrazyGames = { SDK: fake.sdk }) });
		const platform = new CrazyGamesPlatform();

		await platform.init();
		platform.destroy();

		expect([fake.listeners.auth.size, fake.listeners.settings.size, fake.listeners.join.size]).toEqual([0, 0, 0]);
	});
});
