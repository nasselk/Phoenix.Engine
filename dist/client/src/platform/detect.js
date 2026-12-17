import { CrazyGamesPlatform } from "./CrazyGames";
import { Platform } from "./Platform";
function onDomain(hostname, domain) {
    return hostname === domain || hostname.endsWith(`.${domain}`);
}
export function detectPlatform(location = window.location) {
    const params = new URLSearchParams(location.search);
    if (params.get("crazygames") === "true" || onDomain(location.hostname, "crazygames.com")) {
        return "crazygames";
    }
    return "default";
}
export function createPlatform(options = {}) {
    switch (options.platform ?? detectPlatform()) {
        case "crazygames":
            return new CrazyGamesPlatform(options);
        default:
            return new Platform(options);
    }
}
//# sourceMappingURL=detect.js.map