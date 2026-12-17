import { warn } from "../../../shared/utils/logger";
import { Platform } from "./Platform";
import { loadScript } from "./script";
const SDK_URL = "https://game-cdn.poki.com/scripts/v2/poki-sdk.js";
function firstInput() {
    if (navigator.userActivation?.hasBeenActive !== false) {
        return Promise.resolve();
    }
    return new Promise((resolve) => {
        const events = ["pointerdown", "keydown", "touchstart"];
        const done = () => {
            for (const event of events)
                window.removeEventListener(event, done, { capture: true });
            resolve();
        };
        for (const event of events)
            window.addEventListener(event, done, { capture: true });
    });
}
export class PokiPlatform extends Platform {
    constructor() {
        super(...arguments);
        this.name = "poki";
        this.controls = new Set(["fullscreen", "chat", "profanityFilter"]);
        this.links = new Map();
        this.told = false;
        this.wanted = false;
    }
    get sdk() {
        return window.PokiSDK;
    }
    async start() {
        if (!(await loadScript(SDK_URL))) {
            warn("Platform", "Poki SDK failed to load");
            return false;
        }
        const sdk = this.sdk;
        try {
            await sdk.init();
        }
        catch (error) {
            warn("Platform", "Poki SDK started with something wrong, likely an ad blocker", error);
        }
        this.locale = sdk.getLanguage?.() || this.locale;
        this.invite ?? (this.invite = sdk.getURLParam(this.roomParam) || undefined);
        this.useSettings({ chat: false });
        void this.readUser();
        return true;
    }
    inviteLink(code) {
        return this.links.get(code) ?? super.inviteLink(code);
    }
    async setRoom(code, joinable = true) {
        const link = await super.setRoom(code, joinable);
        if (code === undefined || !(await this.ready))
            return link;
        try {
            const shared = await this.sdk.shareableURL({ [this.roomParam]: code });
            this.links.set(code, shared);
            return shared;
        }
        catch (error) {
            warn("Platform", "Poki gave no shareable link", error);
            return link;
        }
    }
    loading(started) {
        if (!started)
            this.sdk.gameLoadingFinished();
    }
    gameplay(playing) {
        this.wanted = playing;
        if (!playing) {
            this.tell();
            return;
        }
        void firstInput().then(() => this.tell());
    }
    async promptLogin() {
        try {
            await this.sdk.login();
        }
        catch (error) {
            warn("Platform", "Poki login did not succeed", error);
        }
        await this.readUser();
    }
    async showAd(kind, started) {
        let covered = false;
        const onStart = () => {
            covered = true;
            started();
        };
        if (kind === "rewarded") {
            return (await this.sdk.rewardedBreak(onStart)) === true;
        }
        await this.sdk.commercialBreak(onStart);
        return covered;
    }
    tell() {
        if (this.told === this.wanted)
            return;
        this.told = this.wanted;
        if (this.told) {
            this.sdk.gameplayStart();
        }
        else {
            this.sdk.gameplayStop();
        }
    }
    async readUser() {
        let user;
        try {
            user = await this.sdk.getUser();
        }
        catch {
            return;
        }
        if (!user) {
            this.useUser(undefined);
            return;
        }
        let token;
        try {
            token = (await this.sdk.getToken()) || undefined;
        }
        catch (error) {
            warn("Platform", "Poki gave no user token", error);
        }
        this.useUser({ name: user.username || undefined, token });
    }
}
//# sourceMappingURL=Poki.js.map