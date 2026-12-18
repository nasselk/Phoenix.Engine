import { type LoadingManager, type Object3D, type WebGLRenderer } from "three";
import { type GLTFLoaderPlugin, type GLTFParser } from "three/addons/loaders/GLTFLoader.js";
import type { WebGPURenderer } from "three/webgpu";
import type { AssetLoader } from "../AssetManager";
import { type RequestOptions } from "./request";
export type ModelLoaderOptions = RequestOptions & {
    /** Folder with three's Draco decoder files, already resolved. */
    readonly draco?: string;
    /** Folder with three's Basis transcoder files, already resolved. */
    readonly ktx2?: string;
    readonly meshopt?: boolean;
};
/** glTF and GLB models, with whichever of the Draco, KTX2 and meshopt decoders the options ask for. */
export declare class ModelLoader implements AssetLoader<Object3D> {
    private readonly manager;
    private readonly gltf;
    private draco?;
    private ktx2?;
    /** Settles once every decoder the options ask for is loaded and attached; models wait on it. */
    private readonly decoders;
    private provideRenderer;
    private readonly renderer;
    private destroyed;
    constructor(manager: LoadingManager, options?: ModelLoaderOptions);
    /** KTX2 textures can only be decoded into a format the GPU supports, so with `ktx2` set, models wait for this. */
    init(renderer: WebGLRenderer | WebGPURenderer): void;
    extend(plugin: (parser: GLTFParser) => GLTFLoaderPlugin): void;
    load(url: string): Promise<Object3D>;
    /**
     * Three frees no GPU memory on its own, so the model is walked: its geometries, its materials
     * and the textures those materials hold are all freed.
     */
    unload(model: Object3D): void;
    destroy(): void;
    /**
     * The decoders are imported only when asked for, so a game that uses none of them bundles none of
     * their code or workers.
     */
    private attachDecoders;
}
//# sourceMappingURL=model.d.ts.map