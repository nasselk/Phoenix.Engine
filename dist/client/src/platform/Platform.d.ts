import { EventEmitter } from "../../../shared/utils/EventEmitter";
export type PortalName = "default" | "crazygames" | "poki" | "msn";
export type PlatformName = PortalName | "nitro";
export type AdKind = "midgame" | "rewarded";
export interface PlatformUser {
    readonly name?: string;
    readonly token?: string;
}
export interface PlatformSettings {
    readonly muted?: boolean;
    readonly chat?: boolean;
}
export type PlatformControl = "fullscreen" | "mute" | "chat" | "profanityFilter";
export type PlatformEvents = {
    login: [user: PlatformUser];
    logout: [];
    settings: [settings: PlatformSettings];
    invite: [code: string];
    adStart: [kind: AdKind];
    adEnd: [kind: AdKind, shown: boolean];
    adblock: [detected: boolean];
};
export interface PlatformOptions {
    readonly roomParam?: string;
}
export declare class Platform extends EventEmitter<PlatformEvents> {
    readonly name: PlatformName;
    readonly controls: ReadonlySet<PlatformControl>;
    readonly ready: Promise<boolean>;
    loaded: boolean;
    locale: string;
    instantJoin: boolean;
    settings: PlatformSettings;
    user?: PlatformUser;
    adblock: boolean;
    requestBannerAd?(id: string, width: number, height: number): Promise<boolean>;
    clearBannerAd?(id?: string): Promise<void>;
    protected readonly roomParam: string;
    protected invite?: string;
    private settle;
    private started;
    private playing;
    private reported;
    private advertising;
    constructor(options?: PlatformOptions);
    init(): Promise<boolean>;
    takeInvite(): string | undefined;
    setRoom(code?: string, _joinable?: boolean): Promise<string | undefined>;
    inviteLink(code: string): string;
    loadingStart(): Promise<void>;
    loadingEnd(): Promise<void>;
    gameplayStart(): Promise<void>;
    gameplayStop(): Promise<void>;
    happytime(): Promise<void>;
    setGameContext(context: Readonly<Record<string, unknown>>): Promise<void>;
    clearGameContext(): Promise<void>;
    login(): Promise<void>;
    requestAd(kind: AdKind): Promise<boolean>;
    destroy(): void;
    protected start(): Promise<boolean>;
    protected loading(_started: boolean): void;
    protected gameplay(_playing: boolean): void;
    protected cheer(): void;
    protected describe(_context: Readonly<Record<string, unknown>> | undefined): void;
    protected promptLogin(): Promise<void>;
    protected showAd(_kind: AdKind, _started: () => void): Promise<boolean>;
    protected useSettings(settings: PlatformSettings): void;
    protected useUser(user: PlatformUser | undefined): void;
    protected useAdblock(detected: boolean): void;
    protected showRoom(code: string | undefined): void;
    protected readInvite(url: URL): string | undefined;
    private reportGameplay;
}
//# sourceMappingURL=Platform.d.ts.map