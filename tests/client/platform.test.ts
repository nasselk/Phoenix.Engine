import { afterEach, describe, expect, test } from "bun:test";

import { CrazyGamesPlatform } from "../../client/src/platform/CrazyGames";
import { createPlatform, detectPlatform } from "../../client/src/platform/detect";
import { MSN_PARAM, MsnPlatform } from "../../client/src/platform/Msn";
import { NitroPlatform } from "../../client/src/platform/Nitro";
import { type AdKind, Platform } from "../../client/src/platform/Platform";
import { PokiPlatform } from "../../client/src/platform/Poki";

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
				document.scripts.push(script as EventTarget & { src: string; attributes: Record<string, string> });
				queueMicrotask(() => {
					if (scripts === "load") onScript();
					script.dispatchEvent(new Event(scripts));
				});
			},
		},
		scripts: [] as (EventTarget & { src: string; attributes: Record<string, string> })[],
		createElement: () =>
			Object.assign(new EventTarget(), {
				attributes: {} as Record<string, string>,
				setAttribute(this: { attributes: Record<string, string> }, name: string, value: string) {
					this.attributes[name] = value;
				},
			}),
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

	test("gameplay asked while an ad covers the game reaches the platform only once the ad is over", async () => {
		page("https://game.example/");
		const platform = new Recorder();

		await platform.init();

		platform.ad = async (started) => {
			started();
			await platform.gameplayStart();
			platform.calls.push("ad");

			return true;
		};

		await platform.requestAd("midgame");

		expect(platform.calls).toEqual(["ad", "gameplayStart"]);

		platform.calls.length = 0;
		platform.ad = async (started) => {
			started();
			await platform.gameplayStop();

			return true;
		};

		await platform.requestAd("midgame");

		expect(platform.calls).toEqual(["gameplayStop"]);
	});

	test("the first word that nobody is signed in is a logout, and later ones only after a login", () => {
		page("https://game.example/");

		class Users extends Platform {
			public say(user?: { name: string }): void {
				this.useUser(user);
			}
		}

		const platform = new Users();
		const events: string[] = [];

		platform.on("login", (user) => events.push(`login ${user.name}`));
		platform.on("logout", () => events.push("logout"));

		platform.say();
		platform.say();
		platform.say({ name: "Ada" });
		platform.say();

		expect(events).toEqual(["logout", "login Ada", "logout"]);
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
		expect(at("https://poki.com/en/g/x")).toBe("poki");
		expect(at("https://abc123.poki-gdn.com/index.html")).toBe("poki");
		expect(at("http://localhost:5173/?poki=true")).toBe("poki");
		expect(at(`https://game.example/?${MSN_PARAM}=e30`)).toBe("msn");
		expect(at("http://localhost:5173/?msn=true")).toBe("msn");
		expect(at("https://game.example/")).toBe("default");
	});
});

describe("createPlatform", () => {
	test("makes the platform asked for, or the one the address names", () => {
		page("https://game.example/?crazygames=true");

		expect(createPlatform()).toBeInstanceOf(CrazyGamesPlatform);
		expect(createPlatform({ platform: "default" })).not.toBeInstanceOf(CrazyGamesPlatform);
	});

	test("makes the fallback only on the game's own site", () => {
		page("https://game.example/?crazygames=true");

		const fallback = () => new NitroPlatform({ site: 1 });

		expect(createPlatform({ fallback })).toBeInstanceOf(CrazyGamesPlatform);
		expect(createPlatform({ platform: "default", fallback })).toBeInstanceOf(NitroPlatform);
		expect(createPlatform({ platform: "default" })).not.toBeInstanceOf(NitroPlatform);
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
			getUserToken: async (options?: { signingKeyType?: string }) => (options?.signingKeyType === "IN_GAME_AUTH" ? "token-1" : "wrong-key"),
			showAuthPrompt: async () => {
				user = { username: "Ada", profilePictureUrl: "https://images.crazygames.com/ada.png" };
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
			setGameContext: (context: Record<string, unknown>) => calls.push(`setGameContext ${JSON.stringify(context)}`),
			clearGameContext: () => calls.push("clearGameContext"),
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

		await platform.setGameContext({ mode: "duel" });
		await platform.clearGameContext();

		expect(fake.calls).toEqual(['setGameContext {"mode":"duel"}', "clearGameContext"]);
	});

	test("a login through its window is one login event, with the player's name, token and picture", async () => {
		const fake = crazyGames();
		const window = page("https://crazygames.com/game/x", { onScript: () => ((window as any).CrazyGames = { SDK: fake.sdk }) });
		const platform = new CrazyGamesPlatform();
		const logins: unknown[] = [];

		platform.on("login", (user) => logins.push(user));

		await platform.init();
		await platform.login();
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(logins).toEqual([{ name: "Ada", token: "token-1", avatar: "https://images.crazygames.com/ada.png" }]);
		expect(platform.offersLogin).toBe(true);

		fake.sdk.user.isUserAccountAvailable = false;

		expect(platform.offersLogin).toBe(false);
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

/** The parts of Poki's SDK the platform uses, recording what it is told. */
function poki({ init = async () => {}, rewarded = true, covers = true } = {}) {
	const calls: string[] = [];
	const sdk = {
		init,
		getLanguage: () => "fr",
		getURLParam: (name: string) => (name === "room" ? "POKI" : ""),
		getUser: async () => null,
		getToken: async () => null,
		gameLoadingFinished: () => calls.push("gameLoadingFinished"),
		gameplayStart: () => calls.push("gameplayStart"),
		gameplayStop: () => calls.push("gameplayStop"),
		commercialBreak: async (onStart: () => void) => {
			if (covers) onStart();
		},
		rewardedBreak: async (onStart: () => void) => {
			onStart();

			return rewarded;
		},
		shareableURL: async (params: Record<string, string>) => `https://poki.com/en/g/x?gdroom=${params.room}`,
	};

	return { sdk, calls };
}

function onPoki(fake: ReturnType<typeof poki>, href = "https://abc.poki-gdn.com/index.html") {
	const window = page(href, { onScript: () => ((window as any).PokiSDK = fake.sdk) });

	return window;
}

describe("PokiPlatform", () => {
	test("passes on Poki's language, invite and chat rule, and reports loading and gameplay", async () => {
		const fake = poki();

		onPoki(fake);

		const platform = new PokiPlatform();
		const settings: unknown[] = [];

		platform.on("settings", (value) => settings.push(value));

		expect(await platform.init()).toBe(true);
		expect(platform.locale).toBe("fr");
		expect(platform.takeInvite()).toBe("POKI");
		expect(settings).toEqual([{ chat: false }]);

		await platform.loadingEnd();
		await platform.gameplayStart();

		expect(fake.calls).toEqual(["gameLoadingFinished", "gameplayStart"]);
	});

	test("says who is logged in to Poki, with their name, token and picture", async () => {
		const fake = poki();

		Object.assign(fake.sdk, { getUser: async () => ({ username: "Ada", avatarUrl: "https://a.poki-cdn.com/ada.png" }), getToken: async () => "token-1" });
		onPoki(fake);

		const platform = new PokiPlatform();
		const logins: unknown[] = [];

		platform.on("login", (user) => logins.push(user));

		await platform.init();
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(logins).toEqual([{ name: "Ada", token: "token-1", avatar: "https://a.poki-cdn.com/ada.png" }]);
		expect(platform.offersLogin).toBe(true);
	});

	test("a rejected init leaves Poki not started, and nothing reaches it", async () => {
		const fake = poki({
			init: async () => {
				throw new Error("ad blocker");
			},
		});

		onPoki(fake);

		const platform = new PokiPlatform();

		expect(await platform.init()).toBe(false);
		expect(platform.offersLogin).toBe(false);

		await platform.loadingEnd();
		await platform.gameplayStart();

		expect(fake.calls).toEqual([]);
	});

	test("gameplay asked before the player's first input reaches Poki at that input, and a stop before it sends nothing", async () => {
		const fake = poki();
		const window = onPoki(fake) as any;
		const inputs = new EventTarget();

		window.addEventListener = (type: string, listener: () => void) => inputs.addEventListener(type, listener);
		window.removeEventListener = (type: string, listener: () => void) => inputs.removeEventListener(type, listener);
		(globalThis.navigator as any).userActivation = { hasBeenActive: false };

		const platform = new PokiPlatform();

		await platform.init();
		await platform.gameplayStart();

		expect(fake.calls).toEqual([]);

		inputs.dispatchEvent(new Event("pointerdown"));
		await Promise.resolve();

		expect(fake.calls).toEqual(["gameplayStart"]);

		await platform.gameplayStop();
		await platform.gameplayStart();
		await platform.gameplayStop();
		inputs.dispatchEvent(new Event("keydown"));
		await Promise.resolve();

		expect(fake.calls).toEqual(["gameplayStart", "gameplayStop"]);
	});

	test("a commercial break counts as shown only when Poki covered the game; a rewarded one when Poki says it was watched", async () => {
		const fake = poki({ covers: false, rewarded: false });

		onPoki(fake);

		const platform = new PokiPlatform();

		await platform.init();

		expect(await platform.requestAd("midgame")).toBe(false);
		expect(await platform.requestAd("rewarded")).toBe(false);

		fake.sdk.rewardedBreak = async (onStart: () => void) => {
			onStart();

			return true;
		};

		expect(await platform.requestAd("rewarded")).toBe(true);
	});

	test("setRoom returns Poki's link to the room, which inviteLink then gives too", async () => {
		onPoki(poki());

		const platform = new PokiPlatform();

		await platform.init();

		expect(await platform.setRoom("ROOM")).toBe("https://poki.com/en/g/x?gdroom=ROOM");
		expect(platform.inviteLink("ROOM")).toBe("https://poki.com/en/g/x?gdroom=ROOM");
	});
});

/** The parts of MSN's SDK the platform uses. */
function msn({ inside = true } = {}) {
	const calls: string[] = [];
	const sdk = {
		isInMicrosoftStart: () => inside,
		getLocale: () => "en-us",
		getSignedInUserAsync: async () => ({ playerDisplayName: "Grace" }),
		notifyContentLoad: () => calls.push("notifyContentLoad"),
		loadAdsAsync: async (rewarded: boolean) => ({ instanceId: rewarded ? "r1" : "i1" }),
		showAdsAsync: async (instanceId: string) => {
			calls.push(`show ${instanceId}`);

			return { showAdsCompletedAsync: Promise.resolve() };
		},
	};

	return { sdk, calls };
}

describe("MsnPlatform", () => {
	test("starts only inside an MSN page", async () => {
		const fake = msn({ inside: false });
		const window = page(`https://game.example/?${MSN_PARAM}=e30`, { onScript: () => ((window as any).$msstart = fake.sdk) });

		expect(await new MsnPlatform().init()).toBe(false);
	});

	test("passes on who is signed in, and shows an ad between adStart and adEnd once MSN says it completed", async () => {
		const fake = msn();
		const window = page(`https://game.example/?${MSN_PARAM}=e30`, { onScript: () => ((window as any).$msstart = fake.sdk) });
		const platform = new MsnPlatform();
		const events: string[] = [];

		platform.on("login", (user) => events.push(`login ${user.name}`));
		platform.on("adStart", (kind) => events.push(`start ${kind}`));
		platform.on("adEnd", (kind, shown) => events.push(`end ${kind} ${shown}`));

		expect(await platform.init()).toBe(true);
		await Promise.resolve();
		await platform.loadingEnd();

		expect(await platform.requestAd("rewarded")).toBe(true);
		expect(events).toEqual(["login Grace", "start rewarded", "end rewarded true"]);
		expect(fake.calls).toEqual(["notifyContentLoad", "show r1"]);
	});

	test("an invite link is the game's own page, without MSN's start-up parameter", () => {
		page(`https://game.example/play?${MSN_PARAM}=e30`);

		expect(new MsnPlatform().inviteLink("ROOM")).toBe("https://game.example/play?room=ROOM");
	});
});

describe("NitroPlatform", () => {
	test("loads the site's NitroPay script, and a banner counts as shown once NitroPay rendered it in its element", async () => {
		const window = page("https://game.example/") as any;
		const events = new EventTarget();
		const container = { style: new Map<string, string>(), replaceChildren() {} };
		const doc = (globalThis as any).document;

		(container.style as any).getPropertyValue = (name: string) => container.style.get(name) ?? "";
		(container.style as any).setProperty = (name: string, value: string) => container.style.set(name, value);
		doc.querySelector = (selector: string) => (selector === "#banner" ? container : null);
		doc.addEventListener = events.addEventListener.bind(events);
		doc.removeEventListener = events.removeEventListener.bind(events);

		const platform = new NitroPlatform({ site: 2206, bannerTimeout: 20 });

		expect(await platform.init()).toBe(true);
		expect(doc.scripts[0].src).toBe("https://s.nitropay.com/ads-2206.js");
		expect(doc.scripts[0].attributes["data-cfasync"]).toBe("false");

		window.nitroAds.createAd = (id: string) => {
			queueMicrotask(() => {
				events.dispatchEvent(Object.assign(new Event("nitroAds.createAd"), { detail: { id } }));
				events.dispatchEvent(Object.assign(new Event("nitroAds.rendered"), { detail: { adUnitCode: id } }));
			});
		};

		expect(await platform.requestBannerAd("banner", 300, 250)).toBe(true);
		expect(container.style.get("display")).toBe("block");
		expect(await platform.requestBannerAd("missing", 300, 250)).toBe(false);

		window.nitroAds.createAd = () => {};

		expect(await platform.requestBannerAd("banner", 300, 250)).toBe(false);
	});
});
