import { EventEmitter } from "../../../shared/utils/EventEmitter";
import { warn } from "../../../shared/utils/logger";
export class Platform extends EventEmitter {
    constructor(options = {}) {
        super();
        this.name = "default";
        this.controls = new Set();
        this.loaded = false;
        this.settings = {};
        this.adblock = false;
        this.settle = () => { };
        this.started = false;
        this.playing = false;
        this.reported = false;
        this.advertising = false;
        const url = new URL(window.location.href);
        this.roomParam = options.roomParam ?? "room";
        this.locale = navigator.language || "en-US";
        this.instantJoin = url.searchParams.get("instantJoin") === "true";
        this.invite = this.readInvite(url);
        this.ready = new Promise((resolve) => {
            this.settle = resolve;
        });
    }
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
    takeInvite() {
        const code = this.invite;
        this.invite = undefined;
        return code;
    }
    async setRoom(code, _joinable = true) {
        this.showRoom(code);
        return code === undefined ? undefined : this.inviteLink(code);
    }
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
    async gameplayStart() {
        this.playing = true;
        await this.reportGameplay();
    }
    async gameplayStop() {
        this.playing = false;
        await this.reportGameplay();
    }
    async happytime() {
        if (await this.ready)
            this.cheer();
    }
    async setGameContext(context) {
        if (await this.ready)
            this.describe(context);
    }
    async clearGameContext() {
        if (await this.ready)
            this.describe(undefined);
    }
    async login() {
        if (await this.ready)
            await this.promptLogin();
    }
    async requestAd(kind) {
        if (!(await this.ready) || this.advertising)
            return false;
        const wasPlaying = this.playing;
        let started = false;
        let shown = false;
        this.advertising = true;
        if (wasPlaying)
            await this.gameplayStop();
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
        if (wasPlaying)
            await this.gameplayStart();
        return shown;
    }
    destroy() {
        this.removeAllListeners();
    }
    async start() {
        return true;
    }
    loading(_started) { }
    gameplay(_playing) { }
    cheer() { }
    describe(_context) { }
    async promptLogin() { }
    async showAd(_kind, _started) {
        return false;
    }
    useSettings(settings) {
        this.settings = settings;
        this.emit("settings", settings);
    }
    useUser(user) {
        const previous = this.user;
        if (user === undefined) {
            this.user = undefined;
            if (previous !== undefined)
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
    readInvite(url) {
        const code = url.searchParams.get(this.roomParam);
        if (code === null)
            return undefined;
        this.showRoom(undefined);
        return code;
    }
    async reportGameplay() {
        if ((await this.ready) && this.reported !== this.playing) {
            this.reported = this.playing;
            this.gameplay(this.playing);
        }
    }
}
//# sourceMappingURL=Platform.js.map