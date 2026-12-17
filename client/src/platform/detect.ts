import { CrazyGamesPlatform } from "./CrazyGames";
import { Platform, type PlatformName, type PlatformOptions } from "./Platform";

export interface CreatePlatformOptions extends PlatformOptions {
	/** The platform to use instead of detecting it, like one a build is made for. */
	readonly platform?: PlatformName;
}

function onDomain(hostname: string, domain: string): boolean {
	return hostname === domain || hostname.endsWith(`.${domain}`);
}

/** The platform this page runs on, from its address: its domain, or `?crazygames=true` to try one elsewhere. */
export function detectPlatform(location: Pick<Location, "hostname" | "search"> = window.location): PlatformName {
	const params = new URLSearchParams(location.search);

	if (params.get("crazygames") === "true" || onDomain(location.hostname, "crazygames.com")) {
		return "crazygames";
	}

	return "default";
}

/** The platform this page runs on, made but not started: subscribe to its events, then `init` it. */
export function createPlatform(options: CreatePlatformOptions = {}): Platform {
	switch (options.platform ?? detectPlatform()) {
		case "crazygames":
			return new CrazyGamesPlatform(options);
		default:
			return new Platform(options);
	}
}
