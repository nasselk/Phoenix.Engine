import { warn } from "../../../shared/utils/logger";
import { Platform } from "./Platform";
import { loadScript } from "./script";
const SDK_URL = "https://sdk.crazygames.com/crazygames-sdk-v3.js";
function settingsOf(stored) {
    return { muted: stored?.muteAudio === true, chat: stored?.disableChat !== true };
}
/** CrazyGames: its page owns fullscreen, sets mute and chat from the player's CrazyGames settings, and wants names and chat filtered. */
export class CrazyGamesPlatform extends Platform {
    constructor() {
        super(...arguments);
        this.name = "crazygames";
        this.controls = new Set(["fullscreen", "mute", "chat", "profanityFilter"]);
        this.onAuth = (user) => {
            void this.readUser(user);
        };
        this.onSettings = (stored) => {
            this.useSettings(settingsOf(stored));
        };
        this.onJoinRoom = (params) => {
            const code = params?.[this.roomParam];
            if (code)
                this.emit("invite", code);
        };
    }
    get sdk() {
        return window.CrazyGames?.SDK;
    }
    /** Not on every site CrazyGames runs the game on. */
    get offersLogin() {
        return this.loaded && this.sdk.user.isUserAccountAvailable === true;
    }
    async start() {
        if (!(await loadScript(SDK_URL))) {
            warn("Platform", "CrazyGames SDK failed to load");
            return false;
        }
        const sdk = this.sdk;
        await sdk.init();
        this.locale = sdk.user.systemInfo?.locale || this.locale;
        this.instantJoin || (this.instantJoin = sdk.game.isInstantMultiplayer === true);
        this.invite ?? (this.invite = sdk.game.getInviteParam(this.roomParam) || undefined);
        this.useSettings(settingsOf(sdk.game.settings));
        sdk.user.addAuthListener(this.onAuth);
        sdk.game.addSettingsChangeListener(this.onSettings);
        sdk.game.addJoinRoomListener(this.onJoinRoom);
        if (sdk.user.isUserAccountAvailable) {
            void this.readUser();
        }
        Promise.resolve(sdk.ad.hasAdblock()).then((detected) => this.useAdblock(detected === true), () => { });
        return true;
    }
    /** CrazyGames' own link, which opens the game on their site; the page's link while their SDK is unavailable. */
    inviteLink(code) {
        return this.loaded ? this.sdk.game.inviteLink({ [this.roomParam]: code }) : super.inviteLink(code);
    }
    async setRoom(code, joinable = true) {
        const loaded = await this.ready;
        const link = await super.setRoom(code, joinable);
        if (loaded) {
            if (code === undefined) {
                this.sdk.game.leftRoom();
            }
            else {
                this.sdk.game.updateRoom({ roomId: code, isJoinable: joinable, inviteParams: { [this.roomParam]: code } });
            }
        }
        return link;
    }
    /** A banner in the element with this id, sized in pixels, or responsive to the element without a size. */
    async requestBannerAd(id, width, height = width) {
        if (!(await this.ready))
            return false;
        try {
            if (width !== undefined && height !== undefined) {
                const container = document.querySelector(`#${id}`);
                container?.replaceChildren();
                container?.style.setProperty("width", `${width}px`);
                container?.style.setProperty("height", `${height}px`);
                await this.sdk.banner.requestBanner({ id, width, height });
            }
            else {
                await this.sdk.banner.requestResponsiveBanner(id);
            }
        }
        catch (error) {
            warn("Platform", "CrazyGames banner request failed", error);
            return false;
        }
        return true;
    }
    async clearBannerAd(id) {
        if (!(await this.ready))
            return;
        if (id === undefined) {
            this.sdk.banner.clearAllBanners();
        }
        else {
            this.sdk.banner.clearBanner(id);
        }
    }
    destroy() {
        const sdk = this.sdk;
        sdk?.user?.removeAuthListener?.(this.onAuth);
        sdk?.game?.removeSettingsChangeListener?.(this.onSettings);
        sdk?.game?.removeJoinRoomListener?.(this.onJoinRoom);
        super.destroy();
    }
    loading(started) {
        if (started) {
            this.sdk.game.loadingStart();
        }
        else {
            this.sdk.game.loadingStop();
        }
    }
    gameplay(playing) {
        if (playing) {
            this.sdk.game.gameplayStart();
        }
        else {
            this.sdk.game.gameplayStop();
        }
    }
    cheer() {
        this.sdk.game.happytime();
    }
    describe(context) {
        if (context === undefined) {
            this.sdk.game.clearGameContext();
        }
        else {
            this.sdk.game.setGameContext(context);
        }
    }
    /** CrazyGames' login window; a login there also arrives through the auth listener, and signs in once. */
    async promptLogin() {
        let user;
        try {
            user = await this.sdk.user.showAuthPrompt();
        }
        catch (error) {
            warn("Platform", "CrazyGames login did not succeed", error);
        }
        await this.readUser(user);
    }
    showAd(kind, started) {
        return new Promise((resolve) => {
            this.sdk.ad.requestAd(kind, {
                adStarted: started,
                adFinished: () => resolve(true),
                adError: (error) => {
                    warn("Platform", `CrazyGames ${kind} ad error`, error);
                    resolve(false);
                },
            });
        });
    }
    /** Who is signed in to CrazyGames, with the token their servers sign for them. Logging out reloads the page. */
    async readUser(user) {
        try {
            user ?? (user = await this.sdk.user.getUser());
        }
        catch (error) {
            warn("Platform", "CrazyGames could not say who is playing", error);
            return;
        }
        if (!user) {
            this.useUser(undefined);
            return;
        }
        let token;
        try {
            token = await this.sdk.user.getUserToken({ signingKeyType: "IN_GAME_AUTH" });
        }
        catch (error) {
            warn("Platform", "CrazyGames gave no user token", error);
        }
        this.useUser({ name: user.username || undefined, token, avatar: user.profilePictureUrl || undefined });
    }
}
//# sourceMappingURL=CrazyGames.js.map