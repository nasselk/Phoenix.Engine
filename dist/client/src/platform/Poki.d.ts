import { type AdKind, Platform, type PlatformControl } from "./Platform";
export declare class PokiPlatform extends Platform {
    readonly name = "poki";
    readonly controls: ReadonlySet<PlatformControl>;
    private readonly links;
    private told;
    private wanted;
    private get sdk();
    protected start(): Promise<boolean>;
    inviteLink(code: string): string;
    setRoom(code?: string, joinable?: boolean): Promise<string | undefined>;
    protected loading(started: boolean): void;
    protected gameplay(playing: boolean): void;
    protected promptLogin(): Promise<void>;
    protected showAd(kind: AdKind, started: () => void): Promise<boolean>;
    private tell;
    private readUser;
}
//# sourceMappingURL=Poki.d.ts.map