import { EventEmitter } from "../../../shared/utils/EventEmitter";
import { warn } from "../../../shared/utils/logger";
/**
 * The website or app the game runs on: its SDK, behind one API. This base is a page of the game's own, with no SDK: it is
 * ready at once, shows no ads and signs no one in. Every method waits for `ready` and does nothing when the platform failed
 * to start, so a game runs the same without it.
 */
export class Platform extends EventEmitter {
    constructor(options = {}) {
        super();
        this.name = "default";
        /** What this platform decides instead of the player. */
        this.controls = new Set();
        /** Whether the platform started, once `ready` has settled. */
        this.loaded = false;
        this.settings = {};
        this.adblock = false;
        this.settle = () => { };
        this.started = false;
        this.playing = false;
        this.reported = false;
        this.advertising = false;
        /** Whether the platform has said who is signed in yet. */
        this.looked = false;
        const url = new URL(window.location.href);
        this.roomParam = options.roomParam ?? "room";
        this.locale = navigator.language || "en-US";
        this.instantJoin = url.searchParams.get("instantJoin") === "true";
        this.invite = this.readInvite(url);
        this.ready = new Promise((resolve) => {
            this.settle = resolve;
        });
    }
    /** Whether the platform has a login of its own to offer here, once `ready` has settled. */
    get offersLogin() {
        return false;
    }
    /** Starts the platform, once, and settles `ready`. Subscribe first: it says what it knows as it starts. */
    async init() {
        if (!this.started) {
            this.started = true;
            let loaded = false;
            try {
                loaded = await this.start();
            }
            catch (error) {
                warn("Platform", `${this.name} failed to start`, error);
            }
            this.loaded = loaded;
            this.settle(loaded);
        }
        return this.ready;
    }
    /** The room this page was opened to join, given once: later calls return undefined. */
    takeInvite() {
        const code = this.invite;
        this.invite = undefined;
        return code;
    }
    /** The player is in this room, or in none: puts it in the address bar, tells the platform, and returns the link that brings someone else in. */
    async setRoom(code, _joinable = true) {
        this.showRoom(code);
        return code === undefined ? undefined : this.inviteLink(code);
    }
    /** The link that opens the game straight into this room. */
    inviteLink(code) {
        const url = new URL(window.location.href);
        url.searchParams.set(this.roomParam, code);
        return url.toString();
    }
    async loadingStart() {
        if (await this.ready)
            this.loading(true);
    }
    async loadingEnd() {
        if (await this.ready)
            this.loading(false);
    }
    /** The player is playing. Repeats are ignored: the platform hears each change once, in order. */
    async gameplayStart() {
        this.playing = true;
        await this.reportGameplay();
    }
    /** The player stopped playing: a menu, a pause, a round over. */
    async gameplayStop() {
        this.playing = false;
        await this.reportGameplay();
    }
    /** A high point in the game, which some platforms celebrate. */
    async happytime() {
        if (await this.ready)
            this.cheer();
    }
    /** Tells the platform what the player is doing, for platforms that attach it to their reports (CrazyGames). */
    async setGameContext(context) {
        if (await this.ready)
            this.describe(context);
    }
    /** Takes back what `setGameContext` told the platform. */
    async clearGameContext() {
        if (await this.ready)
            this.describe(undefined);
    }
    /** Opens the platform's own login; a login arrives as a `login` event. */
    async login() {
        if (await this.ready)
            await this.promptLogin();
    }
    /**
     * Shows an ad, when the platform has one to show: gameplay stops around it, `adStart` and `adEnd` bracket it, and it
     * resolves true once it played through. Gameplay the game asks for meanwhile reaches the platform once the ad is over.
     * One at a time: asked during another, it resolves false.
     */
    async requestAd(kind) {
        if (!(await this.ready) || this.advertising)
            return false;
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
        }
        catch (error) {
            warn("Platform", `${this.name} ${kind} ad failed`, error);
        }
        this.advertising = false;
        if (started)
            this.emit("adEnd", kind, shown);
        await this.reportGameplay();
        return shown;
    }
    /** Stops listening to the platform and drops every listener. */
    destroy() {
        this.removeAllListeners();
    }
    /** Starts the platform's SDK: true once it has. */
    async start() {
        return true;
    }
    loading(_started) { }
    gameplay(_playing) { }
    cheer() { }
    describe(_context) { }
    async promptLogin() { }
    /** Shows an ad, calling `started` as it covers the game: true once it played through. */
    async showAd(_kind, _started) {
        return false;
    }
    /** The platform said what it decides for the player. */
    useSettings(settings) {
        this.settings = settings;
        this.emit("settings", settings);
    }
    /**
     * Someone signed in, or no one is: a login or logout event when that changed. The first word that no one is signed in
     * is a logout too, so a game still holding a session from a platform account that logged out meanwhile drops it.
     */
    useUser(user) {
        const previous = this.user;
        const first = !this.looked;
        this.looked = true;
        if (user === undefined) {
            this.user = undefined;
            if (previous !== undefined || first)
                this.emit("logout");
        }
        else if (previous?.name !== user.name || previous?.token !== user.token) {
            this.user = user;
            this.emit("login", user);
        }
    }
    useAdblock(detected) {
        this.adblock = detected;
        this.emit("adblock", detected);
    }
    /** Puts a room's code in the address bar, or takes it out, without reloading the page. */
    showRoom(code) {
        const url = new URL(window.location.href);
        if (code === undefined) {
            url.searchParams.delete(this.roomParam);
        }
        else {
            url.searchParams.set(this.roomParam, code);
        }
        window.history.replaceState(window.history.state, document.title, url);
    }
    /** The room code in the page's URL, taken out of it until the room is joined: `setRoom` puts it back. */
    readInvite(url) {
        const code = url.searchParams.get(this.roomParam);
        if (code === null)
            return undefined;
        this.showRoom(undefined);
        return code;
    }
    async reportGameplay() {
        if ((await this.ready) && !this.advertising && this.reported !== this.playing) {
            this.reported = this.playing;
            this.gameplay(this.playing);
        }
    }
}
//# sourceMappingURL=Platform.js.map