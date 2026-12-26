import { EventEmitter } from "../../../shared/utils/EventEmitter";
/** A game portal the page can be detected on, or `"default"`: the game's own site. */
export type PortalName = "default" | "crazygames" | "poki" | "msn";
/** Every platform: the portals, and the ad networks a game picks for its own site, which are never detected. */
export type PlatformName = PortalName | "nitro";
export type AdKind = "midgame" | "rewarded";
/** Who is signed in on the platform. */
export interface PlatformUser {
    readonly name?: string;
    /** Proof of who they are, for the game's server to check with the platform. */
    readonly token?: string;
    /** The address of their picture there. */
    readonly avatar?: string;
}
/** What the platform decides for the player, as it last said. A field it leaves out is the game's to decide. */
export interface PlatformSettings {
    readonly muted?: boolean;
    readonly chat?: boolean;
}
/** Something a platform takes out of the game's hands: the game hides its own setting for it and follows the platform. */
export type PlatformControl = "fullscreen" | "mute" | "chat" | "profanityFilter";
export type PlatformEvents = {
    login: [user: PlatformUser];
    logout: [];
    settings: [settings: PlatformSettings];
    /** The platform asks the player into this room, while the game runs. */
    invite: [code: string];
    /** An ad covers the game: mute it and stop reading input. */
    adStart: [kind: AdKind];
    /** Follows every `adStart`. `shown` is whether it played through, which earns a rewarded ad's reward. */
    adEnd: [kind: AdKind, shown: boolean];
    adblock: [detected: boolean];
};
export interface PlatformOptions {
    /** The URL parameter an invite link carries its room code in. */
    readonly roomParam?: string;
}
/**
 * The website or app the game runs on: its SDK, behind one API. This base is a page of the game's own, with no SDK: it is
 * ready at once, shows no ads and signs no one in. Every method waits for `ready` and does nothing when the platform failed
 * to start, so a game runs the same without it.
 */
export declare class Platform extends EventEmitter<PlatformEvents> {
    readonly name: PlatformName;
    /** What this platform decides instead of the player. */
    readonly controls: ReadonlySet<PlatformControl>;
    /** Settles once `init` is done: true when the platform started, false when it could not. Never rejects. */
    readonly ready: Promise<boolean>;
    /** Whether the platform started, once `ready` has settled. */
    loaded: boolean;
    locale: string;
    /** Whether the player came to play at once: the game puts them in a room without waiting at its menu. */
    instantJoin: boolean;
    settings: PlatformSettings;
    user?: PlatformUser;
    adblock: boolean;
    /** Banner ads in a page element, for an `AdSlot`; missing where the platform has none. */
    requestBannerAd?(id: string, width: number, height: number): Promise<boolean>;
    clearBannerAd?(id?: string): Promise<void>;
    protected readonly roomParam: string;
    /** The room this page was opened to join, until the game takes it. */
    protected invite?: string;
    private settle;
    private started;
    private playing;
    private reported;
    private advertising;
    /** Whether the platform has said who is signed in yet. */
    private looked;
    constructor(options?: PlatformOptions);
    /** Whether the platform has a login of its own to offer here, once `ready` has settled. */
    get offersLogin(): boolean;
    /** Starts the platform, once, and settles `ready`. Subscribe first: it says what it knows as it starts. */
    init(): Promise<boolean>;
    /** The room this page was opened to join, given once: later calls return undefined. */
    takeInvite(): string | undefined;
    /** The player is in this room, or in none: puts it in the address bar, tells the platform, and returns the link that brings someone else in. */
    setRoom(code?: string, _joinable?: boolean): Promise<string | undefined>;
    /** The link that opens the game straight into this room. */
    inviteLink(code: string): string;
    loadingStart(): Promise<void>;
    loadingEnd(): Promise<void>;
    /** The player is playing. Repeats are ignored: the platform hears each change once, in order. */
    gameplayStart(): Promise<void>;
    /** The player stopped playing: a menu, a pause, a round over. */
    gameplayStop(): Promise<void>;
    /** A high point in the game, which some platforms celebrate. */
    happytime(): Promise<void>;
    /** Tells the platform what the player is doing, for platforms that attach it to their reports (CrazyGames). */
    setGameContext(context: Readonly<Record<string, unknown>>): Promise<void>;
    /** Takes back what `setGameContext` told the platform. */
    clearGameContext(): Promise<void>;
    /** Opens the platform's own login; a login arrives as a `login` event. */
    login(): Promise<void>;
    /**
     * Shows an ad, when the platform has one to show: gameplay stops around it, `adStart` and `adEnd` bracket it, and it
     * resolves true once it played through. Gameplay the game asks for meanwhile reaches the platform once the ad is over.
     * One at a time: asked during another, it resolves false.
     */
    requestAd(kind: AdKind): Promise<boolean>;
    /** Stops listening to the platform and drops every listener. */
    destroy(): void;
    /** Starts the platform's SDK: true once it has. */
    protected start(): Promise<boolean>;
    protected loading(_started: boolean): void;
    protected gameplay(_playing: boolean): void;
    protected cheer(): void;
    protected describe(_context: Readonly<Record<string, unknown>> | undefined): void;
    protected promptLogin(): Promise<void>;
    /** Shows an ad, calling `started` as it covers the game: true once it played through. */
    protected showAd(_kind: AdKind, _started: () => void): Promise<boolean>;
    /** The platform said what it decides for the player. */
    protected useSettings(settings: PlatformSettings): void;
    /**
     * Someone signed in, or no one is: a login or logout event when that changed. The first word that no one is signed in
     * is a logout too, so a game still holding a session from a platform account that logged out meanwhile drops it.
     */
    protected useUser(user: PlatformUser | undefined): void;
    protected useAdblock(detected: boolean): void;
    /** Puts a room's code in the address bar, or takes it out, without reloading the page. */
    protected showRoom(code: string | undefined): void;
    /** The room code in the page's URL, taken out of it until the room is joined: `setRoom` puts it back. */
    protected readInvite(url: URL): string | undefined;
    private reportGameplay;
}
//# sourceMappingURL=Platform.d.ts.map