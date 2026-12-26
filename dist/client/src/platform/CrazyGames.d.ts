import { type AdKind, Platform, type PlatformControl } from "./Platform";
/** CrazyGames: its page owns fullscreen, sets mute and chat from the player's CrazyGames settings, and wants names and chat filtered. */
export declare class CrazyGamesPlatform extends Platform {
    readonly name = "crazygames";
    readonly controls: ReadonlySet<PlatformControl>;
    private readonly onAuth;
    private readonly onSettings;
    private readonly onJoinRoom;
    private get sdk();
    /** Not on every site CrazyGames runs the game on. */
    get offersLogin(): boolean;
    protected start(): Promise<boolean>;
    /** CrazyGames' own link, which opens the game on their site; the page's link while their SDK is unavailable. */
    inviteLink(code: string): string;
    setRoom(code?: string, joinable?: boolean): Promise<string | undefined>;
    /** A banner in the element with this id, sized in pixels, or responsive to the element without a size. */
    requestBannerAd(id: string, width?: number, height?: number | undefined): Promise<boolean>;
    clearBannerAd(id?: string): Promise<void>;
    destroy(): void;
    protected loading(started: boolean): void;
    protected gameplay(playing: boolean): void;
    protected cheer(): void;
    protected describe(context: Readonly<Record<string, unknown>> | undefined): void;
    /** CrazyGames' login window; a login there also arrives through the auth listener, and signs in once. */
    protected promptLogin(): Promise<void>;
    protected showAd(kind: AdKind, started: () => void): Promise<boolean>;
    /** Who is signed in to CrazyGames, with the token their servers sign for them. Logging out reloads the page. */
    private readUser;
}
//# sourceMappingURL=CrazyGames.d.ts.map