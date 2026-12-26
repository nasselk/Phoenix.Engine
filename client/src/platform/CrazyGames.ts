import { warn } from "../../../shared/utils/logger";
import { type AdKind, Platform, type PlatformControl, type PlatformSettings } from "./Platform";
import { loadScript } from "./script";

const SDK_URL = "https://sdk.crazygames.com/crazygames-sdk-v3.js";

function settingsOf(stored: Record<string, unknown> | undefined): PlatformSettings {
	return { muted: stored?.muteAudio === true, chat: stored?.disableChat !== true };
}

/** CrazyGames: its page owns fullscreen, sets mute and chat from the player's CrazyGames settings, and wants names and chat filtered. */
export class CrazyGamesPlatform extends Platform {
	public override readonly name = "crazygames";
	public override readonly controls: ReadonlySet<PlatformControl> = new Set<PlatformControl>(["fullscreen", "mute", "chat", "profanityFilter"]);

	private readonly onAuth = (user?: any): void => {
		void this.readUser(user);
	};
	private readonly onSettings = (stored: Record<string, unknown>): void => {
		this.useSettings(settingsOf(stored));
	};
	private readonly onJoinRoom = (params: Record<string, string> | undefined): void => {
		const code = params?.[this.roomParam];

		if (code) this.emit("invite", code);
	};

	private get sdk(): any {
		return (window as any).CrazyGames?.SDK;
	}

	/** Not on every site CrazyGames runs the game on. */
	public override get offersLogin(): boolean {
		return this.loaded && this.sdk.user.isUserAccountAvailable === true;
	}

	protected override async start(): Promise<boolean> {
		if (!(await loadScript(SDK_URL))) {
			warn("Platform", "CrazyGames SDK failed to load");

			return false;
		}

		const sdk = this.sdk;

		await sdk.init();

		this.locale = sdk.user.systemInfo?.locale || this.locale;
		this.instantJoin ||= sdk.game.isInstantMultiplayer === true;
		this.invite ??= sdk.game.getInviteParam(this.roomParam) || undefined;
		this.useSettings(settingsOf(sdk.game.settings));

		sdk.user.addAuthListener(this.onAuth);
		sdk.game.addSettingsChangeListener(this.onSettings);
		sdk.game.addJoinRoomListener(this.onJoinRoom);

		if (sdk.user.isUserAccountAvailable) {
			void this.readUser();
		}

		Promise.resolve(sdk.ad.hasAdblock()).then(
			(detected: unknown) => this.useAdblock(detected === true),
			() => {},
		);

		return true;
	}

	/** CrazyGames' own link, which opens the game on their site; the page's link while their SDK is unavailable. */
	public override inviteLink(code: string): string {
		return this.loaded ? this.sdk.game.inviteLink({ [this.roomParam]: code }) : super.inviteLink(code);
	}

	public override async setRoom(code?: string, joinable: boolean = true): Promise<string | undefined> {
		const loaded = await this.ready;
		const link = await super.setRoom(code, joinable);

		if (loaded) {
			if (code === undefined) {
				this.sdk.game.leftRoom();
			} else {
				this.sdk.game.updateRoom({ roomId: code, isJoinable: joinable, inviteParams: { [this.roomParam]: code } });
			}
		}

		return link;
	}

	/** A banner in the element with this id, sized in pixels, or responsive to the element without a size. */
	public override async requestBannerAd(id: string, width?: number, height: number | undefined = width): Promise<boolean> {
		if (!(await this.ready)) return false;

		try {
			if (width !== undefined && height !== undefined) {
				const container = document.querySelector<HTMLElement>(`#${id}`);

				container?.replaceChildren();
				container?.style.setProperty("width", `${width}px`);
				container?.style.setProperty("height", `${height}px`);

				await this.sdk.banner.requestBanner({ id, width, height });
			} else {
				await this.sdk.banner.requestResponsiveBanner(id);
			}
		} catch (error) {
			warn("Platform", "CrazyGames banner request failed", error);

			return false;
		}

		return true;
	}

	public override async clearBannerAd(id?: string): Promise<void> {
		if (!(await this.ready)) return;

		if (id === undefined) {
			this.sdk.banner.clearAllBanners();
		} else {
			this.sdk.banner.clearBanner(id);
		}
	}

	public override destroy(): void {
		const sdk = this.sdk;

		sdk?.user?.removeAuthListener?.(this.onAuth);
		sdk?.game?.removeSettingsChangeListener?.(this.onSettings);
		sdk?.game?.removeJoinRoomListener?.(this.onJoinRoom);

		super.destroy();
	}

	protected override loading(started: boolean): void {
		if (started) {
			this.sdk.game.loadingStart();
		} else {
			this.sdk.game.loadingStop();
		}
	}

	protected override gameplay(playing: boolean): void {
		if (playing) {
			this.sdk.game.gameplayStart();
		} else {
			this.sdk.game.gameplayStop();
		}
	}

	protected override cheer(): void {
		this.sdk.game.happytime();
	}

	protected override describe(context: Readonly<Record<string, unknown>> | undefined): void {
		if (context === undefined) {
			this.sdk.game.clearGameContext();
		} else {
			this.sdk.game.setGameContext(context);
		}
	}

	/** CrazyGames' login window; a login there also arrives through the auth listener, and signs in once. */
	protected override async promptLogin(): Promise<void> {
		let user: any;

		try {
			user = await this.sdk.user.showAuthPrompt();
		} catch (error) {
			warn("Platform", "CrazyGames login did not succeed", error);
		}

		await this.readUser(user);
	}

	protected override showAd(kind: AdKind, started: () => void): Promise<boolean> {
		return new Promise((resolve) => {
			this.sdk.ad.requestAd(kind, {
				adStarted: started,
				adFinished: () => resolve(true),
				adError: (error: unknown) => {
					warn("Platform", `CrazyGames ${kind} ad error`, error);

					resolve(false);
				},
			});
		});
	}

	/** Who is signed in to CrazyGames, with the token their servers sign for them. Logging out reloads the page. */
	private async readUser(user?: any): Promise<void> {
		try {
			user ??= await this.sdk.user.getUser();
		} catch (error) {
			warn("Platform", "CrazyGames could not say who is playing", error);

			return;
		}

		if (!user) {
			this.useUser(undefined);

			return;
		}

		let token: string | undefined;

		try {
			token = await this.sdk.user.getUserToken({ signingKeyType: "IN_GAME_AUTH" });
		} catch (error) {
			warn("Platform", "CrazyGames gave no user token", error);
		}

		this.useUser({ name: user.username || undefined, token, avatar: user.profilePictureUrl || undefined });
	}
}
