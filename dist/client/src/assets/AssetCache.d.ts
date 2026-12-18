import type { Howl } from "howler";
import type { BufferGeometry, Material, Object3D, Texture } from "three";
/**
 * What each kind of asset is. An interface, so a module can add a kind of its own and have it typed
 * everywhere the cache and the manager take a kind.
 */
export interface AssetKinds {
    model: Object3D;
    texture: Texture;
    material: Material;
    geometry: BufferGeometry;
    sound: Howl;
}
export type AssetKind = Extract<keyof AssetKinds, string>;
/**
 * Shared resources by kind and id, freed when they are let go of: loaded models and textures, and
 * the materials and geometries code builds and reuses. Nothing here loads anything.
 *
 * Each entry has one owner — the cache — so releasing one frees it for everything that shared it.
 * Each kind says how its assets are freed: a loaded kind through its loader's `unload`, the rest
 * through `setDisposer`. A kind that never says is only forgotten.
 */
export declare class AssetCache {
    private readonly kinds;
    private readonly disposers;
    constructor();
    /** How one kind is freed when it is released, replaced or cleared. */
    setDisposer<K extends AssetKind>(kind: K, dispose: (value: AssetKinds[K]) => void): this;
    get<K extends AssetKind>(kind: K, id: string): AssetKinds[K] | undefined;
    has(kind: AssetKind, id: string): boolean;
    values<K extends AssetKind>(kind: K): IterableIterator<AssetKinds[K]>;
    keys<K extends AssetKind>(kind: K): IterableIterator<string>;
    /** Every asset of one kind, with its id. */
    entries<K extends AssetKind>(kind: K): IterableIterator<[id: string, value: AssetKinds[K]]>;
    /** Store an asset, freeing whatever was under that id before. */
    set<K extends AssetKind>(kind: K, id: string, value: AssetKinds[K]): AssetKinds[K];
    /** The asset under that id, built by `create` the first time it is asked for. */
    getOrCreate<K extends AssetKind>(kind: K, id: string, create: () => AssetKinds[K]): AssetKinds[K];
    /** Free an asset and forget it. Anything still drawing with it is left with released GPU resources. */
    release(kind: AssetKind, id: string): boolean;
    /** Free every asset of one kind, or of every kind. */
    clear(...kinds: AssetKind[]): void;
    private free;
    private table;
}
//# sourceMappingURL=AssetCache.d.ts.map