import { warn } from "../../../shared/utils/logger";
import { Timeout } from "../../../shared/utils/timers/timer";
import { Platform } from "./Platform";
import { loadScript } from "./script";
/** NitroPay's banner ads, on the game's own site. Never detected: pass it as `createPlatform`'s `fallback`. */
export class NitroPlatform extends Platform {
    constructor(options) {
        super(options);
        this.name = "nitro";
        this.site = options.site;
        this.bannerTimeout = options.bannerTimeout ?? 5000;
    }
    get nitro() {
        return window.nitroAds;
    }
    async start() {
        var _a;
        const queue = [];
        (_a = window).nitroAds ?? (_a.nitroAds = {
            createAd: (...args) => new Promise((resolve) => queue.push(["createAd", args, resolve])),
            addUserToken: (...args) => queue.push(["addUserToken", args]),
            queue,
        });
        if (!(await loadScript(`https://s.nitropay.com/ads-${this.site}.js`, { "data-cfasync": "false" }))) {
            warn("Platform", "NitroPay script failed to load");
            return false;
        }
        return true;
    }
    /** Shows a banner of this size in the element with this id: true once NitroPay has rendered it. */
    async requestBannerAd(id, width, height) {
        if (!(await this.ready))
            return false;
        const container = document.querySelector(`#${id}`);
        if (!container)
            return false;
        const zoom = container.style.getPropertyValue("zoom");
        container.replaceChildren();
        container.style.setProperty("zoom", "1");
        container.style.setProperty("width", `${width}px`);
        container.style.setProperty("height", `${height}px`);
        container.style.setProperty("display", "none");
        return new Promise((resolve) => {
            const onCreate = (event) => {
                if (event.detail?.id !== id)
                    return;
                if (zoom)
                    container.style.setProperty("zoom", zoom);
                container.style.setProperty("display", "block");
            };
            const onRendered = (event) => {
                if (event.detail?.adUnitCode === id)
                    finish(true);
            };
            const finish = (shown) => {
                timeout.clear();
                document.removeEventListener("nitroAds.createAd", onCreate);
                document.removeEventListener("nitroAds.rendered", onRendered);
                resolve(shown);
            };
            const timeout = new Timeout(() => finish(false), this.bannerTimeout);
            document.addEventListener("nitroAds.createAd", onCreate);
            document.addEventListener("nitroAds.rendered", onRendered);
            this.nitro.createAd(id, { sizes: [[width, height]], report: { enabled: false, icon: false, wording: "Report Ad", position: "bottom-right" } });
        });
    }
    /** Empties the banner in the element with this id; NitroPay has no call to remove them all. */
    async clearBannerAd(id) {
        if (id !== undefined)
            document.querySelector(`#${id}`)?.replaceChildren();
    }
}
//# sourceMappingURL=Nitro.js.map