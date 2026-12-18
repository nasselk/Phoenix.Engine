import { LoadingManager, Material, Object3D, Texture } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { EventEmitter } from "../../../shared/utils/EventEmitter";
import { AssetCache } from "./AssetCache";
import { ModelLoader } from "./loaders/model";
import { SoundLoader } from "./loaders/sound";
import { TextureLoader } from "./loaders/texture";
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
export class AssetManager extends EventEmitter {
    constructor(options = {}, cache = new AssetCache()) {
        super();
        this.loaders = new Map();
        this.pending = new Map();
        this.requested = 0;
        this.settled = 0;
        this.requestedAnisotropy = 1;
        this.supportedAnisotropy = 1;
        this.cache = cache;
        this.manager = new LoadingManager();
        this.base = options.path === undefined ? undefined : new URL(options.path, document.baseURI).href;
        this.models = new ModelLoader(this.manager, {
            ...options,
            draco: options.draco === undefined ? undefined : this.resolve(options.draco),
            ktx2: options.ktx2 === undefined ? undefined : this.resolve(options.ktx2),
        });
        this.register("model", this.models);
        this.register("texture", new TextureLoader(this.manager, options));
        this.register("sound", new SoundLoader());
    }
    /**
     * Hand over the renderer once it exists. KTX2 textures can only be decoded into a format the
     * GPU supports, so with `ktx2` set, models wait for this before loading. The engine calls it.
     */
    init(renderer) {
        this.models.init(renderer);
        this.supportedAnisotropy = Math.max(1, "capabilities" in renderer ? renderer.capabilities.getMaxAnisotropy() : renderer.getMaxAnisotropy());
        this.applyAnisotropyToCache();
    }
    /** The most anisotropic filtering the GPU allows: 1 until `init`, and on a GPU without it. */
    get maxAnisotropy() {
        return this.supportedAnisotropy;
    }
    /**
     * Anisotropic filtering on every texture: those cached, those in cached models and materials, and
     * those loaded or drawn by the texture builder from now on. Capped at `maxAnisotropy`; set before
     * `init`, it takes effect once the GPU's limit is known.
     */
    get anisotropy() {
        return Math.min(this.requestedAnisotropy, this.supportedAnisotropy);
    }
    set anisotropy(value) {
        this.requestedAnisotropy = Math.max(1, value);
        this.applyAnisotropyToCache();
    }
    /** Give a texture, or every texture of a material or model, the current `anisotropy`. For textures built outside the manager. */
    applyAnisotropy(asset) {
        const anisotropy = this.anisotropy;
        if (asset instanceof Texture) {
            setAnisotropy(asset, anisotropy);
        }
        else if (asset instanceof Material) {
            setMaterialAnisotropy(asset, anisotropy);
        }
        else {
            asset.traverse((child) => {
                if ("material" in child && child.material !== undefined) {
                    for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
                        if (material instanceof Material) {
                            setMaterialAnisotropy(material, anisotropy);
                        }
                    }
                }
            });
        }
    }
    /** Add a glTF extension, for every model loaded from now on. */
    extendGLTF(plugin) {
        this.models.extend(plugin);
        return this;
    }
    /** Teach the manager a kind of asset: how to load one, and how to free one. */
    register(kind, loader) {
        this.loaders.set(kind, loader);
        if (loader.unload !== undefined) {
            this.cache.setDisposer(kind, (asset) => loader.unload?.(asset));
        }
        return this;
    }
    /** Load an asset under an id, or get it from the cache if that id is already there. */
    load(kind, id, source) {
        const cached = this.cache.get(kind, id);
        if (cached !== undefined) {
            return Promise.resolve(cached);
        }
        const key = `${kind}:${id}`;
        const pending = this.pending.get(key);
        if (pending !== undefined) {
            return pending;
        }
        const loader = this.loaders.get(kind);
        if (loader === undefined) {
            return Promise.reject(new Error(`No loader is registered for "${kind}" assets`));
        }
        const promise = loader.load(this.resolveSource(source)).then((value) => {
            // Gone from `pending` only if it was cleared or destroyed meanwhile: nobody is left to own it.
            if (!this.pending.delete(key)) {
                loader.unload?.(value);
                return value;
            }
            if (value instanceof Texture || value instanceof Material || value instanceof Object3D) {
                this.applyAnisotropy(value);
            }
            this.cache.set(kind, id, value);
            this.emit("load", kind, id);
            this.settle();
            return value;
        }, (error) => {
            if (this.pending.delete(key)) {
                this.emit("error", kind, id, error);
                this.settle();
            }
            throw error;
        });
        this.pending.set(key, promise);
        this.requested++;
        this.emit("progress", this.settled, this.requested);
        return promise;
    }
    /** Load everything in a manifest; resolves once all of it has loaded. */
    async loadAll(manifest) {
        const loads = [];
        for (const kind of Object.keys(manifest)) {
            for (const [id, source] of Object.entries(manifest[kind] ?? {})) {
                loads.push(this.load(kind, id, source));
            }
        }
        await Promise.all(loads);
    }
    /** The shared, cached asset. To put a model in the scene, use `instance` instead. */
    get(kind, id) {
        return this.cache.get(kind, id);
    }
    has(kind, id) {
        return this.cache.has(kind, id);
    }
    /**
     * A copy of a loaded model to add to the scene. An object can only have one parent, so the cached
     * model is never added itself. Copies share its geometries and materials, and skinned meshes get
     * their own skeleton.
     */
    instance(id) {
        const model = this.cache.get("model", id);
        return model === undefined ? undefined : clone(model);
    }
    /** Free an asset and forget it. Copies of a released model lose their GPU resources with it. */
    release(kind, id) {
        return this.cache.release(kind, id);
    }
    clear(...kinds) {
        this.cache.clear(...kinds);
        for (const key of this.pending.keys()) {
            const [kind] = key.split(":");
            if (kinds.length > 0 && !kinds.includes(kind)) {
                continue;
            }
            this.pending.delete(key);
        }
    }
    destroy() {
        this.models.destroy();
        this.pending.clear();
        this.requested = 0;
        this.settled = 0;
        this.cache.clear();
        this.removeAllListeners();
    }
    resolve(url) {
        return this.base === undefined ? url : new URL(url, this.base).href;
    }
    /** A URL, or the URLs in a source's `src`, resolved against `path`. Anything else is left as it is. */
    resolveSource(source) {
        if (this.base === undefined) {
            return source;
        }
        if (typeof source === "string") {
            return this.resolve(source);
        }
        if (typeof source === "object" && source !== null && "src" in source) {
            const { src } = source;
            return { ...source, src: typeof src === "string" ? this.resolve(src) : src.map((url) => this.resolve(url)) };
        }
        return source;
    }
    applyAnisotropyToCache() {
        for (const kind of ["texture", "material", "model"]) {
            for (const asset of this.cache.values(kind)) {
                this.applyAnisotropy(asset);
            }
        }
    }
    settle() {
        this.settled++;
        this.emit("progress", this.settled, this.requested);
        if (this.pending.size === 0) {
            this.requested = 0;
            this.settled = 0;
            this.emit("complete");
        }
    }
}
function setMaterialAnisotropy(material, anisotropy) {
    for (const property of Object.values(material)) {
        if (property instanceof Texture) {
            setAnisotropy(property, anisotropy);
        }
    }
}
function setAnisotropy(texture, anisotropy) {
    if (texture.anisotropy === anisotropy || texture.isRenderTargetTexture) {
        return;
    }
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
}
//# sourceMappingURL=AssetManager.js.map