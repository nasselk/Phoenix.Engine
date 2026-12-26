import { EventEmitter } from "../../../shared/utils/EventEmitter";
import { warn } from "../../../shared/utils/logger";

/** A game portal the page can be detected on, or `"default"`: the game's own site. */
export type PortalName = "default" | "crazygames" | "poki" | "msn";

/** Every platform: the portals, and the ad networks a game picks for its own site, which are never detected. */
export type PlatformName = PortalName | "nitro";

export type AdKind = "midgame" | "rewarded";

/** Who is signed in on the platform. */
export interface PlatformUser {
	readonly name?: string;
	/** Proof of who they are, for the game's server to check with the platform. */
	readonly token?: string;
	/** The address of their picture there. */
	readonly avatar?: string;
}

/** What the platform decides for the player, as it last said. A field it leaves out is the game's to decide. */
export interface PlatformSettings {
	readonly muted?: boolean;
	readonly chat?: boolean;
}

/** Something a platform takes out of the game's hands: the game hides its own setting for it and follows the platform. */
export type PlatformControl = "fullscreen" | "mute" | "chat" | "profanityFilter";

export type PlatformEvents = {
	login: [user: PlatformUser];
	logout: [];
	settings: [settings: PlatformSettings];
	/** The platform asks the player into this room, while the game runs. */
	invite: [code: string];
	/** An ad covers the game: mute it and stop reading input. */
	adStart: [kind: AdKind];
	/** Follows every `adStart`. `shown` is whether it played through, which earns a rewarded ad's reward. */
	adEnd: [kind: AdKind, shown: boolean];
	adblock: [detected: boolean];
};

export interface PlatformOptions {
	/** The URL parameter an invite link carries its room code in. */
	readonly roomParam?: string;
}

/**
 * The website or app the game runs on: its SDK, behind one API. This base is a page of the game's own, with no SDK: it is
 * ready at once, shows no ads and signs no one in. Every method waits for `ready` and does nothing when the platform failed
 * to start, so a game runs the same without it.
 */
export class Platform extends EventEmitter<PlatformEvents> {
	public readonly name: PlatformName = "default";
	/** What this platform decides instead of the player. */
	public readonly controls: ReadonlySet<PlatformControl> = new Set();
	/** Settles once `init` is done: true when the platform started, false when it could not. Never rejects. */
	public readonly ready: Promise<boolean>;
	/** Whether the platform started, once `ready` has settled. */
	public loaded = false;
	public locale: string;
	/** Whether the player came to play at once: the game puts them in a room without waiting at its menu. */
	public instantJoin: boolean;
	public settings: PlatformSettings = {};
	public user?: PlatformUser;
	public adblock = false;
	/** Banner ads in a page element, for an `AdSlot`; missing where the platform has none. */
	public requestBannerAd?(id: string, width: number, height: number): Promise<boolean>;
	public clearBannerAd?(id?: string): Promise<void>;

	protected readonly roomParam: string;
	/** The room this page was opened to join, until the game takes it. */
	protected invite?: string;

	private settle: (loaded: boolean) => void = () => {};
	private started = false;
	private playing = false;
	private reported = false;
	private advertising = false;
	/** Whether the platform has said who is signed in yet. */
	private looked = false;

	public constructor(options: PlatformOptions = {}) {
		super();

		const url = new URL(window.location.href);

		this.roomParam = options.roomParam ?? "room";
		this.locale = navigator.language || "en-US";
		this.instantJoin = url.searchParams.get("instantJoin") === "true";
		this.invite = this.readInvite(url);
		this.ready = new Promise<boolean>((resolve) => {
			this.settle = resolve;
		});
	}

	/** Whether the platform has a login of its own to offer here, once `ready` has settled. */
	public get offersLogin(): boolean {
		return false;
	}

	/** Starts the platform, once, and settles `ready`. Subscribe first: it says what it knows as it starts. */
	public async init(): Promise<boolean> {
		if (!this.started) {
			this.started = true;

			let loaded = false;

			try {
				loaded = await this.start();
			} catch (error) {
				warn("Platform", `${this.name} failed to start`, error);
			}

			this.loaded = loaded;
			this.settle(loaded);
		}

		return this.ready;
	}

	/** The room this page was opened to join, given once: later calls return undefined. */
	public takeInvite(): string | undefined {
		const code = this.invite;

		this.invite = undefined;

		return code;
	}

	/** The player is in this room, or in none: puts it in the address bar, tells the platform, and returns the link that brings someone else in. */
	public async setRoom(code?: string, _joinable: boolean = true): Promise<string | undefined> {
		this.showRoom(code);

		return code === undefined ? undefined : this.inviteLink(code);
	}

	/** The link that opens the game straight into this room. */
	public inviteLink(code: string): string {
		const url = new URL(window.location.href);

		url.searchParams.set(this.roomParam, code);

		return url.toString();
	}

	public async loadingStart(): Promise<void> {
		if (await this.ready) this.loading(true);
	}

	public async loadingEnd(): Promise<void> {
		if (await this.ready) this.loading(false);
	}

	/** The player is playing. Repeats are ignored: the platform hears each change once, in order. */
	public async gameplayStart(): Promise<void> {
		this.playing = true;

		await this.reportGameplay();
	}

	/** The player stopped playing: a menu, a pause, a round over. */
	public async gameplayStop(): Promise<void> {
		this.playing = false;

		await this.reportGameplay();
	}

	/** A high point in the game, which some platforms celebrate. */
	public async happytime(): Promise<void> {
		if (await this.ready) this.cheer();
	}

	/** Tells the platform what the player is doing, for platforms that attach it to their reports (CrazyGames). */
	public async setGameContext(context: Readonly<Record<string, unknown>>): Promise<void> {
		if (await this.ready) this.describe(context);
	}

	/** Takes back what `setGameContext` told the platform. */
	public async clearGameContext(): Promise<void> {
		if (await this.ready) this.describe(undefined);
	}

	/** Opens the platform's own login; a login arrives as a `login` event. */
	public async login(): Promise<void> {
		if (await this.ready) await this.promptLogin();
	}

	/**
	 * Shows an ad, when the platform has one to show: gameplay stops around it, `adStart` and `adEnd` bracket it, and it
	 * resolves true once it played through. Gameplay the game asks for meanwhile reaches the platform once the ad is over.
	 * One at a time: asked during another, it resolves false.
	 */
	public async requestAd(kind: AdKind): Promise<boolean> {
		if (!(await this.ready) || this.advertising) return false;

		let started = false;
		let shown = false;

		this.advertising = true;

		if (this.reported) {
			this.reported = false;
			this.gameplay(false);
		}

		try {
			shown = await this.showAd(kind, () => {
				if (!started) {
					started = true;
					this.emit("adStart", kind);
				}
			});
		} catch (error) {
			warn("Platform", `${this.name} ${kind} ad failed`, error);
		}

		this.advertising = false;

		if (started) this.emit("adEnd", kind, shown);

		await this.reportGameplay();

		return shown;
	}

	/** Stops listening to the platform and drops every listener. */
	public destroy(): void {
		this.removeAllListeners();
	}

	/** Starts the platform's SDK: true once it has. */
	protected async start(): Promise<boolean> {
		return true;
	}

	protected loading(_started: boolean): void {}

	protected gameplay(_playing: boolean): void {}

	protected cheer(): void {}

	protected describe(_context: Readonly<Record<string, unknown>> | undefined): void {}

	protected async promptLogin(): Promise<void> {}

	/** Shows an ad, calling `started` as it covers the game: true once it played through. */
	protected async showAd(_kind: AdKind, _started: () => void): Promise<boolean> {
		return false;
	}

	/** The platform said what it decides for the player. */
	protected useSettings(settings: PlatformSettings): void {
		this.settings = settings;
		this.emit("settings", settings);
	}

	/**
	 * Someone signed in, or no one is: a login or logout event when that changed. The first word that no one is signed in
	 * is a logout too, so a game still holding a session from a platform account that logged out meanwhile drops it.
	 */
	protected useUser(user: PlatformUser | undefined): void {
		const previous = this.user;
		const first = !this.looked;

		this.looked = true;

		if (user === undefined) {
			this.user = undefined;

			if (previous !== undefined || first) this.emit("logout");
		} else if (previous?.name !== user.name || previous?.token !== user.token) {
			this.user = user;
			this.emit("login", user);
		}
	}

	protected useAdblock(detected: boolean): void {
		this.adblock = detected;
		this.emit("adblock", detected);
	}

	/** Puts a room's code in the address bar, or takes it out, without reloading the page. */
	protected showRoom(code: string | undefined): void {
		const url = new URL(window.location.href);

		if (code === undefined) {
			url.searchParams.delete(this.roomParam);
		} else {
			url.searchParams.set(this.roomParam, code);
		}

		window.history.replaceState(window.history.state, document.title, url);
	}

	/** The room code in the page's URL, taken out of it until the room is joined: `setRoom` puts it back. */
	protected readInvite(url: URL): string | undefined {
		const code = url.searchParams.get(this.roomParam);

		if (code === null) return undefined;

		this.showRoom(undefined);

		return code;
	}

	private async reportGameplay(): Promise<void> {
		if ((await this.ready) && !this.advertising && this.reported !== this.playing) {
			this.reported = this.playing;
			this.gameplay(this.playing);
		}
	}
}
