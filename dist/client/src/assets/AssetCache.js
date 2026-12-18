/**
 * Shared resources by kind and id, freed when they are let go of: loaded models and textures, and
 * the materials and geometries code builds and reuses. Nothing here loads anything.
 *
 * Each entry has one owner — the cache — so releasing one frees it for everything that shared it.
 * Each kind says how its assets are freed: a loaded kind through its loader's `unload`, the rest
 * through `setDisposer`. A kind that never says is only forgotten.
 */
export class AssetCache {
    constructor() {
        this.kinds = new Map();
        this.disposers = new Map();
        this.setDisposer("material", (material) => material.dispose());
        this.setDisposer("geometry", (geometry) => geometry.dispose());
    }
    /** How one kind is freed when it is released, replaced or cleared. */
    setDisposer(kind, dispose) {
        this.disposers.set(kind, dispose);
        return this;
    }
    get(kind, id) {
        return this.kinds.get(kind)?.get(id);
    }
    has(kind, id) {
        return this.kinds.get(kind)?.has(id) === true;
    }
    values(kind) {
        return (this.kinds.get(kind) ?? new Map()).values();
    }
    keys(kind) {
        return (this.kinds.get(kind) ?? new Map()).keys();
    }
    /** Every asset of one kind, with its id. */
    entries(kind) {
        return (this.kinds.get(kind) ?? new Map()).entries();
    }
    /** Store an asset, freeing whatever was under that id before. */
    set(kind, id, value) {
        const entries = this.table(kind);
        const previous = entries.get(id);
        if (previous !== undefined && previous !== value) {
            this.free(kind, previous);
        }
        entries.set(id, value);
        return value;
    }
    /** The asset under that id, built by `create` the first time it is asked for. */
    getOrCreate(kind, id, create) {
        return this.get(kind, id) ?? this.set(kind, id, create());
    }
    /** Free an asset and forget it. Anything still drawing with it is left with released GPU resources. */
    release(kind, id) {
        const entries = this.kinds.get(kind);
        const value = entries?.get(id);
        if (entries === undefined || value === undefined) {
            return false;
        }
        entries.delete(id);
        this.free(kind, value);
        return true;
    }
    /** Free every asset of one kind, or of every kind. */
    clear(...kinds) {
        for (const [name, entries] of this.kinds) {
            if (kinds.length > 0 && !kinds.includes(name)) {
                continue;
            }
            for (const value of entries.values()) {
                this.free(name, value);
            }
            entries.clear();
        }
    }
    free(kind, value) {
        this.disposers.get(kind)?.(value);
    }
    table(kind) {
        let entries = this.kinds.get(kind);
        if (entries === undefined) {
            entries = new Map();
            this.kinds.set(kind, entries);
        }
        return entries;
    }
}
//# sourceMappingURL=AssetCache.js.map