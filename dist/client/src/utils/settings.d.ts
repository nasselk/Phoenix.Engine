import type { JsonValue } from "../../../shared/utils/types";
/**
 * A game's settings in `storage`, under one key. Only what differs from the defaults is written, so a default
 * that changes in a later version reaches players who never touched it. A key once written stays written,
 * even set back to its default, so a player who chose that value keeps it.
 */
export declare class SettingsStorage<T extends object> {
    readonly key: string;
    /** A copy of the defaults it was given. */
    readonly defaults: T;
    private written;
    constructor(key: string, defaults: T);
    /** The defaults with what storage holds merged over them; the defaults alone when it holds nothing readable. */
    load(): T;
    /** Writes what `values` changed from the defaults. */
    save(values: T): void;
    /** Puts `values` back to the defaults, and forgets everything stored. */
    reset(values: T): void;
    /** What storage holds at a path like `"audio.volume"`; undefined when that setting was never written. */
    stored(path: string): JsonValue | undefined;
}
//# sourceMappingURL=settings.d.ts.map