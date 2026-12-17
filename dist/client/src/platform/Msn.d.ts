import { type AdKind, Platform } from "./Platform";
export declare const MSN_PARAM = "msstart_sdk_init";
export declare class MsnPlatform extends Platform {
    readonly name = "msn";
    private get sdk();
    protected start(): Promise<boolean>;
    inviteLink(code: string): string;
    protected loading(started: boolean): void;
    protected promptLogin(): Promise<void>;
    protected showAd(kind: AdKind, started: () => void): Promise<boolean>;
    private readUser;
}
//# sourceMappingURL=Msn.d.ts.map