import { LoadingManager, Material, Object3D, Texture, type WebGLRenderer } from "three";
import type { GLTFLoaderPlugin, GLTFParser } from "three/addons/loaders/GLTFLoader.js";
import type { WebGPURenderer } from "three/webgpu";
import { EventEmitter } from "../../../shared/utils/EventEmitter";
import { AssetCache, type AssetKind, type AssetKinds } from "./AssetCache";
import { type SoundSource } from "./loaders/sound";
/**
 * What each kind is loaded from, when that is more than a URL. Like AssetKinds, a module adds to
 * it: a sound can be several files and a sprite map. A kind not listed loads from a URL.
 */
export interface AssetSources {
    model: string;
    texture: string;
    sound: SoundSource;
}
export type AssetSource<K extends AssetKind> = K extends keyof AssetSources ? AssetSources[K] : string;
/** How one kind of asset is loaded, and freed. */
export interface AssetLoader<T, S = string> {
    /** Fetch and parse one asset from its source, with relative URLs already resolved against `path`. */
    load(source: S): Promise<T>;
    /** Free one. Left out, a released asset of this kind is only forgotten. */
    unload?(asset: T): void;
}
export type AssetManagerOptions = {
    /** What relative URLs are resolved against, like "/assets/" or a CDN. Absolute and data: URLs are left as they are. */
    readonly path?: string;
    /** Folder with three's Draco decoder files (examples/jsm/libs/draco), for Draco-compressed meshes. */
    readonly draco?: string;
    /** Folder with three's Basis transcoder files (examples/jsm/libs/basis), for KTX2 textures in models. */
    readonly ktx2?: string;
    /** Decode meshopt-compressed meshes. */
    readonly meshopt?: boolean;
    readonly crossOrigin?: string;
    /** Sent with every request, like an authorization token for a private CDN. */
    readonly headers?: Readonly<Record<string, string>>;
};
/** Assets to load, by kind, then by the id each is stored under. */
export type AssetManifest = {
    readonly [K in AssetKind]?: Readonly<Record<string, AssetSource<K>>>;
};
type AssetManagerEvents = {
    /** Assets finished so far, loaded or failed, out of every asset asked for since the last `complete`. */
    progress: [loaded: number, total: number];
    /** Everything asked for has finished, and whatever loaded is in the cache. */
    complete: [];
    load: [kind: AssetKind, id: string];
    error: [kind: AssetKind, id: string, error: unknown];
};
/**
 * Loads models, textures, sounds and any kind registered on it, and keeps each in `cache` under an id.
 * How each kind is read and freed is its loader's business, in ./loaders; this is what they share.
 *
 * A file is fetched once however often it is asked for: a loaded id resolves from the cache, and a
 * second request while the first is in flight joins it.
 *
 * `progress` and `complete` count assets, and only once each is in the cache. Three's LoadingManager
 * counts files instead, and calls a file done when it is downloaded, before it is parsed.
 */
export declare class AssetManager extends EventEmitter<AssetManagerEvents> {
    readonly cache: AssetCache;
    /** Shared by three's loaders: rewrite URLs with `setURLModifier`, or follow individual files. */
    readonly manager: LoadingManager;
    private readonly models;
    private readonly base?;
    private readonly loaders;
    private readonly pending;
    private requested;
    private settled;
    private requestedAnisotropy;
    private supportedAnisotropy;
    constructor(options?: AssetManagerOptions, cache?: AssetCache);
    /**
     * Hand over the renderer once it exists. KTX2 textures can only be decoded into a format the
     * GPU supports, so with `ktx2` set, models wait for this before loading. The engine calls it.
     */
    init(renderer: WebGLRenderer | WebGPURenderer): void;
    /** The most anisotropic filtering the GPU allows: 1 until `init`, and on a GPU without it. */
    get maxAnisotropy(): number;
    /**
     * Anisotropic filtering on every texture: those cached, those in cached models and materials, and
     * those loaded or drawn by the texture builder from now on. Capped at `maxAnisotropy`; set before
     * `init`, it takes effect once the GPU's limit is known.
     */
    get anisotropy(): number;
    set anisotropy(value: number);
    /** Give a texture, or every texture of a material or model, the current `anisotropy`. For textures built outside the manager. */
    applyAnisotropy(asset: Texture | Material | Object3D): void;
    /** Add a glTF extension, for every model loaded from now on. */
    extendGLTF(plugin: (parser: GLTFParser) => GLTFLoaderPlugin): this;
    /** Teach the manager a kind of asset: how to load one, and how to free one. */
    register<K extends AssetKind>(kind: K, loader: AssetLoader<AssetKinds[K], AssetSource<K>>): this;
    /** Load an asset under an id, or get it from the cache if that id is already there. */
    load<K extends AssetKind>(kind: K, id: string, source: AssetSource<K>): Promise<AssetKinds[K]>;
    /** Load everything in a manifest; resolves once all of it has loaded. */
    loadAll(manifest: AssetManifest): Promise<void>;
    /** The shared, cached asset. To put a model in the scene, use `instance` instead. */
    get<K extends AssetKind>(kind: K, id: string): AssetKinds[K] | undefined;
    has(kind: AssetKind, id: string): boolean;
    /**
     * A copy of a loaded model to add to the scene. An object can only have one parent, so the cached
     * model is never added itself. Copies share its geometries and materials, and skinned meshes get
     * their own skeleton.
     */
    instance(id: string): Object3D | undefined;
    /** Free an asset and forget it. Copies of a released model lose their GPU resources with it. */
    release(kind: AssetKind, id: string): boolean;
    clear(...kinds: AssetKind[]): void;
    destroy(): void;
    private resolve;
    /** A URL, or the URLs in a source's `src`, resolved against `path`. Anything else is left as it is. */
    private resolveSource;
    private applyAnisotropyToCache;
    private settle;
}
export {};
//# sourceMappingURL=AssetManager.d.ts.map