import { CrazyGamesPlatform } from "./CrazyGames";
import { MSN_PARAM, MsnPlatform } from "./Msn";
import { Platform, type PlatformOptions, type PortalName } from "./Platform";
import { PokiPlatform } from "./Poki";

export interface CreatePlatformOptions extends PlatformOptions {
	/** The platform to use instead of detecting it, like one a build is made for. */
	readonly platform?: PortalName;
	/** The platform on the game's own site, when no portal runs the page: an ad network like `NitroPlatform`, made only then. */
	readonly fallback?: (options: PlatformOptions) => Platform;
}

function onDomain(hostname: string, domain: string): boolean {
	return hostname === domain || hostname.endsWith(`.${domain}`);
}

/** The platform this page runs on, from its address: its domain (MSN: the parameter it opens games with), or `?crazygames=true`, `?poki=true` or `?msn=true` to try one elsewhere. */
export function detectPlatform(location: Pick<Location, "hostname" | "search"> = window.location): PortalName {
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
export function createPlatform(options: CreatePlatformOptions = {}): Platform {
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
