import { Platform, type PlatformOptions, type PortalName } from "./Platform";
export interface CreatePlatformOptions extends PlatformOptions {
    /** The platform to use instead of detecting it, like one a build is made for. */
    readonly platform?: PortalName;
    /** The platform on the game's own site, when no portal runs the page: an ad network like `NitroPlatform`, made only then. */
    readonly fallback?: (options: PlatformOptions) => Platform;
}
/** The platform this page runs on, from its address: its domain (MSN: the parameter it opens games with), or `?crazygames=true`, `?poki=true` or `?msn=true` to try one elsewhere. */
export declare function detectPlatform(location?: Pick<Location, "hostname" | "search">): PortalName;
/** The platform this page runs on (the fallback on the game's own site), made but not started: subscribe to its events, then `init` it. */
export declare function createPlatform(options?: CreatePlatformOptions): Platform;
//# sourceMappingURL=detect.d.ts.map