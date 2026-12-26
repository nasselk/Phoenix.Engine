import { type AdKind, Platform, type PlatformControl } from "./Platform";
/**
 * Poki: its page owns fullscreen, and the game keeps chat off and names filtered there. Gameplay reaches Poki from the
 * player's first input on, and its invite links open the game on poki.com.
 */
export declare class PokiPlatform extends Platform {
    readonly name = "poki";
    readonly controls: ReadonlySet<PlatformControl>;
    /** Each room's link on poki.com, asked of Poki once the player is in it. */
    private readonly links;
    /** Whether Poki was last told gameplay started: it takes each change once. */
    private told;
    private wanted;
    private get sdk();
    get offersLogin(): boolean;
    /** A rejected `init` (an ad blocker, among others) leaves Poki not started: the game goes on without it. */
    protected start(): Promise<boolean>;
    /** Poki's link, which opens the game on poki.com in that room; the page's link until Poki has given one. */
    inviteLink(code: string): string;
    /** Asks Poki for the room's link on poki.com, and returns it. */
    setRoom(code?: string, joinable?: boolean): Promise<string | undefined>;
    protected loading(started: boolean): void;
    /** Gameplay before the player's first input (a quick play on the first visit) reaches Poki at that input. */
    protected gameplay(playing: boolean): void;
    /** Poki's login window, which reloads the page once the player has logged in. */
    protected promptLogin(): Promise<void>;
    protected showAd(kind: AdKind, started: () => void): Promise<boolean>;
    private tell;
    /** Who is logged in to Poki, with the token Poki signs for them. Poki reloads the page on every login, so this runs as it starts. */
    private readUser;
}
//# sourceMappingURL=Poki.d.ts.map