import { Platform, type PlatformOptions } from "./Platform";
export interface NitroOptions extends PlatformOptions {
    readonly site: number | string;
    readonly bannerTimeout?: number;
}
export declare class NitroPlatform extends Platform {
    readonly name = "nitro";
    private readonly site;
    private readonly bannerTimeout;
    constructor(options: NitroOptions);
    private get nitro();
    protected start(): Promise<boolean>;
    requestBannerAd(id: string, width: number, height: number): Promise<boolean>;
    clearBannerAd(id?: string): Promise<void>;
}
//# sourceMappingURL=Nitro.d.ts.map