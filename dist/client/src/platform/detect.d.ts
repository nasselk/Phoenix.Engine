import { Platform, type PlatformName, type PlatformOptions } from "./Platform";
export interface CreatePlatformOptions extends PlatformOptions {
    readonly platform?: PlatformName;
}
export declare function detectPlatform(location?: Pick<Location, "hostname" | "search">): PlatformName;
export declare function createPlatform(options?: CreatePlatformOptions): Platform;
//# sourceMappingURL=detect.d.ts.map