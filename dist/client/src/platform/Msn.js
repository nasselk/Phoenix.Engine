import { warn } from "../../../shared/utils/logger";
import { Platform } from "./Platform";
import { loadScript } from "./script";
const SDK_URL = "https://assets.msn.com/staticsb/statics/latest/msstart-games-sdk/msstart-v1.0.0-rc.21.min.js";
/** The URL parameter MSN opens its games with, which its SDK reads to know it runs on MSN. */
export const MSN_PARAM = "msstart_sdk_init";
/** MSN Play: its SDK reports gameplay on its own, from the player's clicks. It has no room invites. */
export class MsnPlatform extends Platform {
    constructor() {
        super(...arguments);
        this.name = "msn";
    }
    get sdk() {
        return window.$msstart;
    }
    async start() {
        if (!(await loadScript(SDK_URL))) {
            warn("Platform", "MSN SDK failed to load");
            return false;
        }
        if (!this.sdk?.isInMicrosoftStart()) {
            warn("Platform", "MSN SDK loaded outside an MSN page");
            return false;
        }
        this.locale = this.sdk.getLocale() || this.locale;
        void this.readUser(this.sdk.getSignedInUserAsync());
        return true;
    }
    get offersLogin() {
        return this.loaded;
    }
    /** The game's own page, without MSN's start-up parameter: MSN has no links into a room. */
    inviteLink(code) {
        const url = new URL(super.inviteLink(code));
        url.searchParams.delete(MSN_PARAM);
        return url.toString();
    }
    loading(started) {
        if (!started)
            this.sdk.notifyContentLoad();
    }
    async promptLogin() {
        await this.readUser(this.sdk.signInAsync());
    }
    async showAd(kind, started) {
        const loaded = await this.sdk.loadAdsAsync(kind === "rewarded");
        const shown = await this.sdk.showAdsAsync(loaded.instanceId);
        started();
        await shown.showAdsCompletedAsync;
        return true;
    }
    /** Who is signed in to MSN. A guest makes MSN reject, and nothing changes. */
    async readUser(request) {
        let user;
        try {
            user = await request;
        }
        catch {
            return;
        }
        this.useUser(user ? { name: user.playerDisplayName || undefined } : undefined);
    }
}
//# sourceMappingURL=Msn.js.map