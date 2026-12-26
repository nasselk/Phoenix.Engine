import { type AdKind, Platform } from "./Platform";
/** The URL parameter MSN opens its games with, which its SDK reads to know it runs on MSN. */
export declare const MSN_PARAM = "msstart_sdk_init";
/** MSN Play: its SDK reports gameplay on its own, from the player's clicks. It has no room invites. */
export declare class MsnPlatform extends Platform {
    readonly name = "msn";
    private get sdk();
    protected start(): Promise<boolean>;
    get offersLogin(): boolean;
    /** The game's own page, without MSN's start-up parameter: MSN has no links into a room. */
    inviteLink(code: string): string;
    protected loading(started: boolean): void;
    protected promptLogin(): Promise<void>;
    protected showAd(kind: AdKind, started: () => void): Promise<boolean>;
    /** Who is signed in to MSN. A guest makes MSN reject, and nothing changes. */
    private readUser;
}
//# sourceMappingURL=Msn.d.ts.map