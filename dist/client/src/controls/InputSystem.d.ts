/** What an action hands its subscribers: the event that started or stopped it. */
export type ActionCallback = (event: KeyboardEvent) => void;
export type InputSystemOptions<Action extends string = never> = {
    /**
     * Every action and the keys it starts bound to, as `KeyboardEvent.code`s. Its keys are the only
     * action names the API accepts, so an action with no default key is still listed: `{ jump: ["Space"], emote: [] }`.
     */
    readonly binds?: Readonly<Record<Action, readonly string[]>>;
};
export declare class InputSystem<const Action extends string = never> {
    /**
     * The physical keys currently held, as `KeyboardEvent.code` — never `key`.
     *
     * `key` is what the layout and the modifiers say the keystroke means, so it is the wrong handle
     * for a binding twice over: WASD lands on the wrong physical keys on AZERTY, and holding a key
     * across a Shift press turns "a" into "A", whose keyup then matches nothing and leaves the key
     * stuck down forever. `code` is the position on the keyboard and never changes mid-press.
     */
    private readonly pressedCodes;
    /** action → its codes, in bind order. */
    private readonly actions;
    /** code → the actions it triggers, so dispatch never scans the bindings. */
    private readonly bindings;
    /** action → how many of its codes are held, so `isActionRunning` is a lookup instead of a scan. */
    private readonly held;
    private readonly listeners;
    /**
     * The handlers as `window` knows them. `removeEventListener` matches on identity, so binding at
     * registration time would hand it a wrapper that nothing can ever name again.
     */
    private readonly handlers;
    /** Where a mouse button has to go down to count: the game's view, so a click on the interface is not an action. */
    private element?;
    /** Whether the last pointer down was a finger: browsers follow a tap with a mouse press of their own, which is no mouse button. */
    private touching;
    private initialized;
    /** What each physical key prints on the player's layout, where the browser says. */
    private layout?;
    private layoutRead?;
    constructor(options?: InputSystemOptions<Action>);
    /**
     * Starts listening. Mouse buttons are bound only where they go down on `element` (the engine passes
     * its view), and are let go of anywhere, so a button released over the interface still stops. A finger is never one.
     */
    init(element?: HTMLElement | Window): void;
    /** Settles once the browser has said what each key prints on the player's own layout, or that it cannot: `keyLabel` follows it from then on. */
    get layoutReady(): Promise<void>;
    /**
     * A key's name as the player knows it, from its physical code: `names[code]` when the game gives one (in the player's
     * language: "Space", "Left click"), else what the key prints on the player's layout (Q for KeyA on AZERTY, once
     * `layoutReady` has settled), else the code without its `Key` or `Digit` prefix, else the code itself.
     */
    keyLabel(code: string, names?: Readonly<Record<string, string>>): string;
    /**
     * Binds physical keys to an action, after the ones it already has. Live: every existing subscriber
     * follows the new keys, because callbacks are held against the action, not its keys.
     *
     * @param codes `KeyboardEvent.code`s — "Space", "KeyW", "ArrowUp" — or "Pointer0" for a mouse button.
     */
    mapActionToKeys(action: Action, ...codes: readonly string[]): this;
    /** Removes those keys from an action, or every key it has when none are given. Its subscribers stay. */
    unmapActionFromKeys(action: Action, ...codes: readonly string[]): this;
    /** Runs `cb` when any key bound to the action goes down. @returns Unsubscribe function. */
    onActionStart(action: Action, cb: ActionCallback): () => void;
    /** Runs `cb` when a held key bound to the action goes up, or the window loses focus with it down. @returns Unsubscribe function. */
    onActionStop(action: Action, cb: ActionCallback): () => void;
    /** Runs `cb` on every key or mouse button press, bound or not, outside text fields. @returns Unsubscribe function. */
    onPressInput(cb: (event: KeyboardEvent) => void): () => void;
    /** Whether any key bound to the action is held. */
    isActionRunning(action: Action): boolean;
    /** Whether a physical key or mouse button is down, by `KeyboardEvent.code` or "Pointer0". */
    isInputPressed(code: string): boolean;
    /** Whether a key event types a character. Uses `key`, not `code`: it asks what was typed, not which key was struck. */
    isPrintableKey(event: KeyboardEvent): boolean;
    private codesOf;
    private subscribe;
    private keyDown;
    private press;
    private release;
    private dispatch;
    /** Releases every held key, firing each action's stop: a key held while the window loses focus never gets its keyup. */
    private releaseAll;
    /**
     * A mouse button as a keyboard event, so one binding table covers both. Routed here rather than
     * dispatched at `window`, where every other keydown listener on the page would see it.
     */
    private syntheticEvent;
    destroy(): void;
}
//# sourceMappingURL=InputSystem.d.ts.map