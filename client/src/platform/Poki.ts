import { warn } from "../../../shared/utils/logger";
import { type AdKind, Platform, type PlatformControl } from "./Platform";
import { loadScript } from "./script";

const SDK_URL = "https://game-cdn.poki.com/scripts/v2/poki-sdk.js";

/** Settles at once when the page has had a key press or a click, else at its first. */
function firstInput(): Promise<void> {
	if ((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive !== false) {
		return Promise.resolve();
	}

	return new Promise((resolve) => {
		const events = ["pointerdown", "keydown", "touchstart"] as const;
		const done = (): void => {
			for (const event of events) window.removeEventListener(event, done, { capture: true });

			resolve();
		};

		for (const event of events) window.addEventListener(event, done, { capture: true });
	});
}

/**
 * Poki: its page owns fullscreen, and the game keeps chat off and names filtered there. Gameplay reaches Poki from the
 * player's first input on, and its invite links open the game on poki.com.
 */
export class PokiPlatform extends Platform {
	public override readonly name = "poki";
	public override readonly controls: ReadonlySet<PlatformControl> = new Set<PlatformControl>(["fullscreen", "chat", "profanityFilter"]);

	/** Each room's link on poki.com, asked of Poki once the player is in it. */
	private readonly links = new Map<string, string>();
	/** Whether Poki was last told gameplay started: it takes each change once. */
	private told = false;
	private wanted = false;

	private get sdk(): any {
		return (window as any).PokiSDK;
	}

	public override get offersLogin(): boolean {
		return this.loaded;
	}

	/** A rejected `init` (an ad blocker, among others) leaves Poki not started: the game goes on without it. */
	protected override async start(): Promise<boolean> {
		if (!(await loadScript(SDK_URL))) {
			warn("Platform", "Poki SDK failed to load");

			return false;
		}

		const sdk = this.sdk;

		try {
			await sdk.init();
		} catch (error) {
			warn("Platform", "Poki SDK did not start", error);

			return false;
		}

		this.locale = sdk.getLanguage?.() || this.locale;
		this.invite ??= sdk.getURLParam(this.roomParam) || undefined;
		this.useSettings({ chat: false });

		void this.readUser();

		return true;
	}

	/** Poki's link, which opens the game on poki.com in that room; the page's link until Poki has given one. */
	public override inviteLink(code: string): string {
		return this.links.get(code) ?? super.inviteLink(code);
	}

	/** Asks Poki for the room's link on poki.com, and returns it. */
	public override async setRoom(code?: string, joinable: boolean = true): Promise<string | undefined> {
		const link = await super.setRoom(code, joinable);

		if (code === undefined || !(await this.ready)) return link;

		try {
			const shared: string = await this.sdk.shareableURL({ [this.roomParam]: code });

			this.links.set(code, shared);

			return shared;
		} catch (error) {
			warn("Platform", "Poki gave no shareable link", error);

			return link;
		}
	}

	protected override loading(started: boolean): void {
		if (!started) this.sdk.gameLoadingFinished();
	}

	/** Gameplay before the player's first input (a quick play on the first visit) reaches Poki at that input. */
	protected override gameplay(playing: boolean): void {
		this.wanted = playing;

		if (!playing) {
			this.tell();
			return;
		}

		void firstInput().then(() => this.tell());
	}

	/** Poki's login window, which reloads the page once the player has logged in. */
	protected override async promptLogin(): Promise<void> {
		try {
			await this.sdk.login();
		} catch (error) {
			warn("Platform", "Poki login did not succeed", error);
		}

		await this.readUser();
	}

	protected override async showAd(kind: AdKind, started: () => void): Promise<boolean> {
		let covered = false;
		const onStart = (): void => {
			covered = true;
			started();
		};

		if (kind === "rewarded") {
			return (await this.sdk.rewardedBreak(onStart)) === true;
		}

		await this.sdk.commercialBreak(onStart);

		return covered;
	}

	private tell(): void {
		if (this.told === this.wanted) return;

		this.told = this.wanted;

		if (this.told) {
			this.sdk.gameplayStart();
		} else {
			this.sdk.gameplayStop();
		}
	}

	/** Who is logged in to Poki, with the token Poki signs for them. Poki reloads the page on every login, so this runs as it starts. */
	private async readUser(): Promise<void> {
		let user: any;

		try {
			user = await this.sdk.getUser();
		} catch {
			return;
		}

		if (!user) {
			this.useUser(undefined);

			return;
		}

		let token: string | undefined;

		try {
			token = (await this.sdk.getToken()) || undefined;
		} catch (error) {
			warn("Platform", "Poki gave no user token", error);
		}

		this.useUser({ name: user.username || undefined, token, avatar: user.avatarUrl || undefined });
	}
}
