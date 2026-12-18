import { warn } from "../../../shared/utils/logger";
import { deepMerge } from "../../../shared/utils/utils";
import { storage } from "./storage";
function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}
/** What `values` has that `defaults` does not, plus every key already `written`, keeping the shape nested. */
function differences(values, defaults, written) {
    const out = {};
    for (const key in values) {
        const value = values[key];
        const other = defaults[key];
        const before = written?.[key];
        if (isObject(value) && isObject(other)) {
            const nested = differences(value, other, isObject(before) ? before : undefined);
            if (Object.keys(nested).length > 0) {
                out[key] = nested;
            }
        }
        else if (before !== undefined || JSON.stringify(value) !== JSON.stringify(other)) {
            out[key] = value;
        }
    }
    return out;
}
/**
 * A game's settings in `storage`, under one key. Only what differs from the defaults is written, so a default
 * that changes in a later version reaches players who never touched it. A key once written stays written,
 * even set back to its default, so a player who chose that value keeps it.
 */
export class SettingsStorage {
    constructor(key, defaults) {
        this.key = key;
        this.written = {};
        this.defaults = structuredClone(defaults);
    }
    /** The defaults with what storage holds merged over them; the defaults alone when it holds nothing readable. */
    load() {
        const values = structuredClone(this.defaults);
        const saved = storage.getItem(this.key);
        if (saved === null) {
            return values;
        }
        try {
            const parsed = JSON.parse(saved);
            if (isObject(parsed)) {
                deepMerge(values, parsed);
                this.written = parsed;
            }
        }
        catch (err) {
            warn("Settings", `Ignoring unreadable settings stored under "${this.key}"`, err);
        }
        return values;
    }
    /** Writes what `values` changed from the defaults. */
    save(values) {
        this.written = differences(values, this.defaults, this.written);
        storage.setItem(this.key, JSON.stringify(this.written));
    }
    /** Puts `values` back to the defaults, and forgets everything stored. */
    reset(values) {
        deepMerge(values, this.defaults);
        this.written = {};
        storage.removeItem(this.key);
    }
    /** What storage holds at a path like `"audio.volume"`; undefined when that setting was never written. */
    stored(path) {
        let node = this.written;
        for (const key of path.split(".")) {
            if (!isObject(node)) {
                return undefined;
            }
            node = node[key];
        }
        return node;
    }
}
//# sourceMappingURL=settings.js.map