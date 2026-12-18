import { Platform, type PlatformOptions } from "./Platform";
export interface NitroOptions extends PlatformOptions {
    /** The site's id in NitroPay, the number in its script's name (`ads-<site>.js`). */
    readonly site: number | string;
    /** How long a banner may take to show before it counts as unfilled, in milliseconds. 5000 by default. */
    readonly bannerTimeout?: number;
}
/** NitroPay's banner ads, on the game's own site. Never detected: pass it as `createPlatform`'s `fallback`. */
export declare class NitroPlatform extends Platform {
    readonly name = "nitro";
    private readonly site;
    private readonly bannerTimeout;
    constructor(options: NitroOptions);
    private get nitro();
    protected start(): Promise<boolean>;
    /** Shows a banner of this size in the element with this id: true once NitroPay has rendered it. */
    requestBannerAd(id: string, width: number, height: number): Promise<boolean>;
    /** Empties the banner in the element with this id; NitroPay has no call to remove them all. */
    clearBannerAd(id?: string): Promise<void>;
}
//# sourceMappingURL=Nitro.d.ts.map