import { CrazyGamesPlatform } from "./CrazyGames";
import { MSN_PARAM, MsnPlatform } from "./Msn";
import { Platform } from "./Platform";
import { PokiPlatform } from "./Poki";
function onDomain(hostname, domain) {
    return hostname === domain || hostname.endsWith(`.${domain}`);
}
/** The platform this page runs on, from its address: its domain (MSN: the parameter it opens games with), or `?crazygames=true`, `?poki=true` or `?msn=true` to try one elsewhere. */
export function detectPlatform(location = window.location) {
    const params = new URLSearchParams(location.search);
    if (params.get("crazygames") === "true" || onDomain(location.hostname, "crazygames.com")) {
        return "crazygames";
    }
    if (params.get("poki") === "true" || onDomain(location.hostname, "poki.com") || onDomain(location.hostname, "poki-gdn.com")) {
        return "poki";
    }
    if (params.get("msn") === "true" || params.has(MSN_PARAM)) {
        return "msn";
    }
    return "default";
}
/** The platform this page runs on (the fallback on the game's own site), made but not started: subscribe to its events, then `init` it. */
export function createPlatform(options = {}) {
    switch (options.platform ?? detectPlatform()) {
        case "crazygames":
            return new CrazyGamesPlatform(options);
        case "poki":
            return new PokiPlatform(options);
        case "msn":
            return new MsnPlatform(options);
        default:
            return options.fallback?.(options) ?? new Platform(options);
    }
}
//# sourceMappingURL=detect.js.map