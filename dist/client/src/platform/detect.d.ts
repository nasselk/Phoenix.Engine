import { Platform, type PlatformOptions, type PortalName } from "./Platform";
export interface CreatePlatformOptions extends PlatformOptions {
    readonly platform?: PortalName;
    readonly fallback?: (options: PlatformOptions) => Platform;
}
export declare function detectPlatform(location?: Pick<Location, "hostname" | "search">): PortalName;
export declare function createPlatform(options?: CreatePlatformOptions): Platform;
//# sourceMappingURL=detect.d.ts.map