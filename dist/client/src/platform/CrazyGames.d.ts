import { type AdKind, Platform, type PlatformControl } from "./Platform";
export declare class CrazyGamesPlatform extends Platform {
    readonly name = "crazygames";
    readonly controls: ReadonlySet<PlatformControl>;
    private readonly onAuth;
    private readonly onSettings;
    private readonly onJoinRoom;
    private get sdk();
    protected start(): Promise<boolean>;
    inviteLink(code: string): string;
    setRoom(code?: string, joinable?: boolean): Promise<string | undefined>;
    requestBannerAd(id: string, width?: number, height?: number | undefined): Promise<boolean>;
    clearBannerAd(id?: string): Promise<void>;
    destroy(): void;
    protected loading(started: boolean): void;
    protected gameplay(playing: boolean): void;
    protected cheer(): void;
    protected describe(context: Readonly<Record<string, unknown>> | undefined): void;
    protected promptLogin(): Promise<void>;
    protected showAd(kind: AdKind, started: () => void): Promise<boolean>;
    private readUser;
}
//# sourceMappingURL=CrazyGames.d.ts.map